part of '../main.dart';

class _Editor extends StatefulWidget {
  const _Editor(this.home, this.initial, this.localId, this.revision);
  final _RecorderPageState home;
  final Map<String, dynamic>? initial;
  final String? localId, revision;
  @override
  State<_Editor> createState() => _EditorState();
}

class _EditorState extends State<_Editor> {
  _RecorderPageState get h => widget.home;
  final fields = <String, TextEditingController>{};
  TextEditingController get sheet => fields['sheet']!;
  int? level;
  bool dirty = false, busy = false;
  String? error;
  @override
  void initState() {
    super.initState();
    final data = widget.initial;
    dirty = data != null && widget.localId == null && widget.revision == null;
    level = data?['difficulty'];
    for (final k in [
      'title',
      'bpm',
      'sheet',
      'subtitle',
      'author',
      'author_url',
      'notes',
      'tags',
    ]) {
      fields[k] = TextEditingController(
        text: k == 'tags'
            ? (data?['tags'] as List?)?.join(', ')
            : data?[k]?.toString() ?? (k == 'bpm' ? '100' : ''),
      );
    }
  }

  @override
  void dispose() {
    for (final field in fields.values) {
      field.dispose();
    }
    h.audio.stop();
    super.dispose();
  }

  void changed() => setState(() {
    h.audio.stop();
    dirty = true;
    error = null;
  });
  void insert(String key) {
    FocusManager.instance.primaryFocus?.unfocus();
    final text = sheet.text, sel = sheet.selection;
    var start = sel.isValid ? sel.start : text.length;
    final end = sel.isValid ? sel.end : start;
    final before = text.substring(0, start);
    final inside = before.lastIndexOf('[') > before.lastIndexOf(']');
    var next = key;
    if (key == '⌫') {
      if (start == end && start > 0) start--;
      next = '';
    } else if (key == '[ ]') {
      next = inside ? ']' : '[';
    }
    if (next.isNotEmpty &&
        next != '\n' &&
        !inside &&
        before.isNotEmpty &&
        !RegExp(r'\s$').hasMatch(before)) {
      next = ' $next';
    }
    final cursor = start + next.length;
    if (next.isNotEmpty &&
        !inside &&
        key != '[ ]' &&
        end < text.length &&
        !RegExp(r'\s').hasMatch(text[end])) {
      next += ' ';
    }
    sheet.value = TextEditingValue(
      text: text.replaceRange(start, end, next),
      selection: TextSelection.collapsed(offset: cursor),
    );
    changed();
  }

  String value(String k) => fields[k]!.text.trim();
  Map<String, dynamic> record() => parseImport(
    jsonEncode({
      'title': value('title'),
      'sheet': value('sheet'),
      'bpm': int.tryParse(value('bpm')),
      if (level != null) 'difficulty': level,
      for (final k in ['subtitle', 'author', 'author_url', 'notes'])
        if (value(k).isNotEmpty) k: value(k),
      if (value('tags').isNotEmpty)
        'tags': value('tags')
            .split(RegExp('[,，]'))
            .map((s) => s.trim())
            .toList(),
    }),
    DateTime.now(),
  );

  Future<void> finish(String action) async {
    FocusScope.of(context).unfocus();
    final t = h.t;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final data = record();
      final payload = Song(data).payload;
      if (action == 'copy') {
        await Clipboard.setData(ClipboardData(text: jsonEncode(payload)));
        if (mounted) h.notice(t('已复制 JSON', 'JSON copied', 'JSON をコピーしました'));
        return;
      }
      if (action == 'submit') {
        if (!await h.login() || !mounted) return;
        final token = await h.verification();
        if (token == null || !mounted) return;
        final id = widget.revision;
        payload['author'] ??= h.api.username;
        await h.api.request(
          id == null ? 'POST' : 'PUT',
          id == null ? 'my/songs' : 'my/songs/$id',
          {'song': payload, if (token.isNotEmpty) 'turnstile_token': token},
        );
        if (mounted) h.notice(t('投稿成功，等待审核', 'Submitted for review', '投稿しました'));
      } else {
        final id = widget.localId;
        if (id != null) data['id'] = id;
        await h.changeImports([
          for (final item in h.catalog.imports)
            if (item['id'] != id) item,
          data,
        ]);
      }
      if (mounted) Navigator.pop(context, true);
    } on FormatException catch (e) {
      if (mounted) {
        setState(
          () => error =
              '${t('请检查谱面', 'Check the score', '楽譜を確認してください')} · ${e.message}',
        );
      }
    } catch (e) {
      if (mounted) setState(() => error = h.apiError(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> leave() async {
    final t = h.t;
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t('放弃未保存的修改？', 'Discard changes?', '変更を破棄しますか？')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(t('继续编辑', 'Keep editing', '編集に戻る')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(t('放弃', 'Discard', '破棄')),
          ),
        ],
      ),
    );
    if (yes == true && mounted) Navigator.pop(context);
  }

  Widget field(String k, String title) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: TextField(
      controller: fields[k],
      onChanged: (_) => changed(),
      keyboardType: k == 'bpm' ? TextInputType.number : null,
      autocorrect: false,
      style: TextStyle(
        fontWeight: k == 'title' ? FontWeight.w800 : FontWeight.w500,
      ),
      decoration: InputDecoration(
        labelText: title,
        fillColor: const Color(0xfffbf6f5),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 13,
          vertical: 14,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide.none,
        ),
      ),
    ),
  );

  Future<void> listen(Song song, bool letters) async {
    FocusScope.of(context).unfocus();
    await h.audio.stop();
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: const Color(0xfffff8f4),
      builder: (ctx) => SafeArea(
        child: SizedBox(
          height: math.min(540.0, MediaQuery.sizeOf(ctx).height * .72),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
            child: _Preview(h, song, letters: letters),
          ),
        ),
      ),
    );
    await h.audio.stop();
  }

  @override
  Widget build(BuildContext context) {
    final t = h.t;
    final letters = h.player['letters'] == true;
    Song? preview;
    String? problem;
    if (value('sheet').isNotEmpty) {
      try {
        preview = Song({
          'id': 'draft',
          'published_at': '',
          'title': '♪',
          'bpm': int.parse(value('bpm')),
          'sheet': value('sheet'),
        });
      } on FormatException catch (e) {
        problem = e.message;
      }
    }
    return PopScope(
      canPop: !dirty && !busy,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !busy) leave();
      },
      child: Scaffold(
        backgroundColor: const Color(0xfffff8f4),
        appBar: AppBar(
          backgroundColor: Colors.transparent,
          title: Text(
            widget.revision == null
                ? t('写谱', 'Editor', '楽譜作成')
                : t('修订谱面', 'Revise', '修正'),
          ),
          actions: [
            IconButton(
              onPressed: busy ? null : () => finish('copy'),
              tooltip: t('复制 JSON', 'Copy JSON', 'JSON コピー'),
              icon: const Icon(Icons.copy),
            ),
            IconButton(
              onPressed: h.instrumentGuide,
              icon: const Icon(Icons.help_outline),
            ),
          ],
        ),
        body: SafeArea(
          bottom: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 720),
              child: ListView(
                keyboardDismissBehavior:
                    ScrollViewKeyboardDismissBehavior.onDrag,
                padding: const EdgeInsets.fromLTRB(14, 6, 14, 16),
                children: [
                  panel([
                    Padding(
                      padding: const EdgeInsets.fromLTRB(12, 14, 12, 0),
                      child: Row(
                        children: [
                          Expanded(
                            child: field('title', t('曲名', 'Title', '曲名')),
                          ),
                          const SizedBox(width: 10),
                          SizedBox(width: 86, child: field('bpm', 'BPM')),
                        ],
                      ),
                    ),
                    const Divider(
                      height: 1,
                      indent: 14,
                      endIndent: 14,
                      color: Color(0xfff0e6ea),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(14, 2, 6, 0),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              t('谱面', 'Score', '楽譜'),
                              style: const TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          TextButton(
                            style: TextButton.styleFrom(
                              padding: EdgeInsets.zero,
                              minimumSize: const Size(48, 42),
                            ),
                            onPressed: () async {
                              await h.action('letters', !letters);
                              if (mounted) setState(() {});
                            },
                            child: Text(letters ? '123' : 'ABC'),
                          ),
                          TextButton.icon(
                            icon: const Icon(
                              Icons.play_circle_fill_rounded,
                              size: 20,
                            ),
                            style: TextButton.styleFrom(
                              foregroundColor: orange,
                            ),
                            onPressed: preview == null
                                ? null
                                : () => listen(preview!, letters),
                            label: Text(t('试听', 'Listen', '試聴')),
                          ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 15),
                      child: TextField(
                        controller: sheet,
                        onChanged: (_) => changed(),
                        minLines: 4,
                        maxLines: 9,
                        autocorrect: false,
                        keyboardType: TextInputType.multiline,
                        style: const TextStyle(
                          fontSize: 18,
                          letterSpacing: 1.1,
                          height: 1.65,
                          fontWeight: FontWeight.w600,
                        ),
                        decoration: InputDecoration(
                          isDense: true,
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 6,
                          ),
                          filled: false,
                          border: InputBorder.none,
                          hintStyle: const TextStyle(
                            color: Color(0xffac9aaa),
                            fontSize: 15,
                            letterSpacing: 0,
                          ),
                          hintText: t(
                            '点下方琴键，或在这里输入曲谱',
                            'Tap a key below or type a score',
                            '下の鍵盤をタップ、または楽譜を入力',
                          ),
                        ),
                      ),
                    ),
                    if (problem != null)
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 6,
                        ),
                        child: Text(
                          problem,
                          style: const TextStyle(color: orange),
                        ),
                      ),
                    Container(
                      color: const Color(0xfff5eef4),
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: Row(
                        children: [
                          for (final key in ['-', '0', '[ ]', '|', '\n', '⌫'])
                            Expanded(
                              child: TextButton(
                                style: TextButton.styleFrom(
                                  padding: EdgeInsets.zero,
                                  minimumSize: const Size(0, 46),
                                  textStyle: Theme.of(context)
                                      .textTheme
                                      .labelLarge!
                                      .copyWith(
                                        fontSize: 18,
                                        fontWeight: FontWeight.w700,
                                      ),
                                ),
                                onPressed: () => insert(key),
                                child: switch (key) {
                                  '⌫' => const Icon(
                                    Icons.backspace_outlined,
                                    size: 19,
                                  ),
                                  '\n' => const Icon(
                                    Icons.keyboard_return_rounded,
                                    size: 20,
                                  ),
                                  _ => Text(key),
                                },
                              ),
                            ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(8, 10, 8, 12),
                      child: ValueListenableBuilder(
                        valueListenable: h.audio.ready,
                        builder: (_, bool? ready, child) => Row(
                          children: [
                            for (var i = 0; i < 7; i++)
                              Expanded(
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 2,
                                  ),
                                  child: FilledButton(
                                    style: FilledButton.styleFrom(
                                      padding: EdgeInsets.zero,
                                      backgroundColor: ink,
                                      minimumSize: const Size(0, 60),
                                      textStyle: Theme.of(context)
                                          .textTheme
                                          .labelLarge!
                                          .copyWith(
                                            fontSize: 18,
                                            fontWeight: FontWeight.w800,
                                          ),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(12),
                                      ),
                                    ),
                                    onPressed: ready == true
                                        ? () async {
                                            insert(
                                              letters
                                                  ? noteLetters[i]
                                                  : '${i + 1}',
                                            );
                                            try {
                                              await h.audio.play([
                                                [i, 0, 350],
                                              ], 350);
                                            } on PlatformException {
                                              if (mounted) {
                                                h.notice(
                                                  t('演奏中', 'Playing', '演奏中'),
                                                );
                                              }
                                            }
                                          }
                                        : null,
                                    child: Text(
                                      letters ? noteLetters[i] : '${i + 1}',
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ]),
                  const SizedBox(height: 12),
                  panel([
                    ExpansionTile(
                      shape: const Border(),
                      collapsedShape: const Border(),
                      leading: const Icon(Icons.notes_rounded, color: softInk),
                      title: Text(
                        t('作品信息', 'Score details', '楽曲情報'),
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      childrenPadding: const EdgeInsets.symmetric(
                        horizontal: 12,
                      ),
                      children: [
                        Wrap(
                          spacing: 6,
                          children: [
                            for (var i = 1; i <= 3; i++)
                              ChoiceChip(
                                label: Text(h.levels[i]),
                                selected: level == i,
                                onSelected: (on) {
                                  level = on ? i : null;
                                  changed();
                                },
                              ),
                          ],
                        ),
                        field(
                          'subtitle',
                          t('副标题 / 出处', 'Subtitle / origin', 'サブタイトル・出典'),
                        ),
                        field('author', t('作者', 'Author', '作者')),
                        field('author_url', t('作者主页', 'Author URL', '作者 URL')),
                        field(
                          'tags',
                          t('标签，逗号分隔', 'Tags, comma separated', 'タグ（カンマ区切り）'),
                        ),
                        field('notes', t('说明', 'Notes', '説明')),
                      ],
                    ),
                  ]),
                ],
              ),
            ),
          ),
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (error != null)
                  Text(error!, style: const TextStyle(color: orange)),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton(
                        style: ButtonStyle(
                          padding: WidgetStatePropertyAll(
                            EdgeInsets.symmetric(horizontal: 8),
                          ),
                        ),
                        onPressed: busy ? null : () => finish('save'),
                        child: Text(t('保存到本机', 'Save locally', '端末に保存')),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton(
                        style: ButtonStyle(
                          padding: WidgetStatePropertyAll(
                            EdgeInsets.symmetric(horizontal: 8),
                          ),
                        ),
                        onPressed: busy ? null : () => finish('submit'),
                        child: Text(t('提交审核', 'Submit', '投稿')),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
