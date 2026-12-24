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
  final codes = <TextEditingController>[];
  final fields = <String, TextEditingController>{};
  TextEditingController get sheet => fields['sheet']!;
  bool get tiles => instrument == Instrument.musicTiles;
  bool get letters => !tiles && (h.player['sheetLetters'] as bool);
  late Instrument instrument = Instrument.parse(widget.initial?['instrument']);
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
    for (final code in data?['blueprint_codes'] as List? ?? ['']) {
      codes.add(TextEditingController(text: code));
    }
    sheet.text = displaySheet(sheet.text, letters);
  }

  @override
  void dispose() {
    for (final field in [...fields.values, ...codes]) {
      field.dispose();
    }
    h.audio.stop();
    super.dispose();
  }

  void changed() => setState(() {
    if (!tiles || h.audio.position.value >= 0) h.audio.stop();
    dirty = true;
    error = null;
  });
  void insert(String key) {
    if (!isDesktopPlatform) FocusManager.instance.primaryFocus?.unfocus();
    final text = sheet.text, sel = sheet.selection;
    var start = sel.isValid ? sel.start : text.length;
    var end = sel.isValid ? sel.end : start;
    final before = text.substring(0, start);
    final inPair =
        tiles &&
        text.startsWith(')', end) &&
        RegExp(r"\((?:1'|[1-7])?$").hasMatch(before);
    final inside = inPair || before.lastIndexOf('[') > before.lastIndexOf(']');
    var next = key;
    if (key == '⌫') {
      if (start == end && start > 0) {
        final pair = RegExp(r"\((1'|[1-7])(1'|[1-7])\)$").firstMatch(before);
        if (inPair && before.endsWith('(')) {
          start--;
          end++;
        } else if (pair != null) {
          end--;
          start = end - pair[2]!.length;
        } else {
          start -= before.endsWith("1'") ? 2 : 1;
        }
      }
      next = '';
    } else if (key == '( )') {
      final selected = text
          .substring(start, end)
          .replaceAll(RegExp(r'\s+'), '');
      next = '($selected)';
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
    var cursor = start + next.length;
    if (key == '( )' && next.endsWith('()')) cursor--;
    if (inPair && !before.endsWith('(') && tileSymbols.contains(key)) cursor++;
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
      'instrument': instrument.id,
      'sheet': displaySheet(value('sheet'), false),
      if (tiles)
        'blueprint_codes': [
          for (final code in codes)
            if (code.text.trim().isNotEmpty) code.text.trim(),
        ],
      'bpm': int.tryParse(value('bpm')),
      if (level != null) 'difficulty': level,
      for (final k in ['subtitle', 'author', 'author_url', 'notes'])
        if (value(k).isNotEmpty) k: value(k),
      if (value('tags').isNotEmpty)
        'tags': value('tags') == (widget.initial?['tags'] as List?)?.join(', ')
            ? widget.initial!['tags']
            : value('tags').split(RegExp('[,，]')).map((s) => s.trim()).toList(),
    }),
    DateTime.now(),
  );

  String inputError(String field) {
    final t = h.t;
    return switch (field) {
      'author_url' => value('author').isEmpty
          ? t('填写作者主页时，请同时填写作者名字。', 'Add the author’s name with their link.', '作者のリンクには作者名も入力してください。')
          : t('请填写以 https:// 或 http:// 开头的完整作者主页链接。', 'Enter a full author URL starting with https:// or http://.', '作者のURLは https:// または http:// から入力してください。'),
      'blueprint_codes' => t('蓝图码不能包含空格，多个蓝图码请分开添加。', 'Add each blueprint code separately without spaces.', '設計図コードは空白を入れず、1件ずつ追加してください。'),
      'tags' => t('标签之间用逗号分隔，请删掉多余的逗号。', 'Remove extra commas between tags.', 'タグの余分なカンマを削除してください。'),
      'title / sheet / bpm' || 'title / bpm' => value('title').isEmpty
          ? t('请填写曲名。', 'Enter a title.', '曲名を入力してください。')
          : t('速度请填写正整数。', 'Enter a positive whole number for BPM.', '速度は正の整数で入力してください。'),
      'sheet' => t('请至少写一个音符。', 'Enter at least one note.', '音符を1つ以上入力してください。'),
      _ => t('请检查谱面中的「$field」。', 'Check “$field” in the score.', '楽譜の「$field」を確認してください。'),
    };
  }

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
        if (id == null || !tiles) payload['author'] ??= h.api.username;
        final result = await h.api.request(
          id == null ? 'POST' : 'PUT',
          id == null ? 'my/songs' : 'my/songs/$id',
          {'song': payload, if (token.isNotEmpty) 'turnstile_token': token},
        );
        if (result['song'] case final Map<String, dynamic> song) {
          await h.catalog.setPublished(song['id'], song);
          await h.publish();
          if (mounted) h.notice(t('修改成功', 'Changes saved', '変更を保存しました'));
        } else if (mounted) {
          h.notice(t('投稿成功，等待审核', 'Submitted for review', '投稿しました'));
        }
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
        setState(() => error = inputError(e.message));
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
        fillColor: cream,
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

  Future<void> listen(Song song) async {
    FocusScope.of(context).unfocus();
    await h.audio.stop();
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: SizedBox(
          height: math.min(540.0, MediaQuery.sizeOf(ctx).height * .72),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
            child: tiles ? _TilePlayer(h, song) : _Preview(h, song),
          ),
        ),
      ),
    );
    await h.audio.stop();
  }

  @override
  Widget build(BuildContext context) {
    final t = h.t;
    Song? preview;
    String? problem;
    final tempo = int.tryParse(value('bpm'));
    if (value('sheet').isNotEmpty && tempo != null && tempo > 0) {
      try {
        preview = Song({
          'id': 'draft',
          'published_at': '',
          'title': value('title').isEmpty ? '♪' : value('title'),
          'author': value('author'),
          'instrument': instrument.id,
          'bpm': tempo,
          'sheet': value('sheet'),
        });
      } on FormatException catch (e) {
        problem = inputError(e.message);
      }
    }
    String? tempoError;
    if (tiles) {
      final limit = preview == null ? null : tileBpmLimit(preview);
      final bpm = tempo;
      final max = limit == null ? 400 : math.min(limit.bpm, 400);
      if (limit != null && max < 20) {
        tempoError = t(
          '第 ${limit.bar} 小节附近即使 20 BPM 也摆不下，请把音符分到多拍。',
          'Bar ${limit.bar} is too dense even at 20 BPM. Spread the notes over more beats.',
          '第${limit.bar}小節付近は20 BPMでも置けません。音符を複数の拍に分けてください。',
        );
      } else if (limit != null && max < 400 && bpm != null && bpm > max) {
        tempoError = t(
          '第 ${limit.bar} 小节附近音符太密，请降到 $max BPM 以内或拉开音符间隔。',
          'Near bar ${limit.bar}, lower the tempo to $max BPM or less, or space the notes farther apart.',
          '第${limit.bar}小節付近の音符が密集しています。$max BPM以下にするか、間隔を広げてください。',
        );
      } else if (bpm == null || bpm < 20 || bpm > max) {
        tempoError = t('投稿速度请填写 20–$max 之间的整数（BPM）。',
          'Enter a whole number from 20 to $max BPM to submit.',
          '投稿するには速度を20〜$max BPMの整数で入力してください。');
      }
    }
    final symbols = [
      ('-', t('延长', 'Hold', '延長')),
      ('0', t('休止', 'Rest', '休符')),
      ('[ ]', t('一拍多音', 'Split', '分割')),
      if (tiles) ('( )', t('双音', 'Pair', '同時')),
      ('|', t('小节线', 'Bar', '小節線')),
      ('\n', t('换行', 'Line', '改行')),
      ('⌫', t('删除', 'Delete', '削除')),
    ];
    return PopScope(
      canPop: !dirty && !busy,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !busy) leave();
      },
      child: Backdrop(
        child: Scaffold(
          backgroundColor: Colors.transparent,
          appBar: AppBar(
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
                    _InstrumentPicker(h, instrument, (next) {
                      if (instrument == next) return;
                      instrument = next;
                      sheet.text = displaySheet(sheet.text, letters);
                      changed();
                    }),
                    const SizedBox(height: 12),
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
                        child: Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            if (!tiles)
                              TextFieldTapRegion(
                                child: _notationSwitch(h, (next) {
                                  if (!mounted) return;
                                  setState(() {
                                    sheet.value = sheet.value.copyWith(
                                      text: displaySheet(sheet.text, next),
                                    );
                                  });
                                }),
                              ),
                            if (sheet.text.trim().isEmpty)
                              TextButton.icon(
                                icon: const Icon(
                                  Icons.auto_awesome_rounded,
                                  size: 15,
                                ),
                                style: TextButton.styleFrom(
                                  foregroundColor: orange,
                                  backgroundColor: cream,
                                  side: const BorderSide(
                                    color: Color(0xffe8dad5),
                                  ),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 4,
                                  ),
                                  minimumSize: const Size(0, 30),
                                  tapTargetSize:
                                      MaterialTapTargetSize.shrinkWrap,
                                ),
                                onPressed: () {
                                  sheet.text = displaySheet(
                                    tiles
                                        ? "(15) [1234] 5 [71'] | 6 5 (31') - | 4 6 5 2 | [(35)(24)] 2 1 -"
                                        : instrument == Instrument.guitar
                                        ? 'A - J - | K - D - |\nF - A - | F - J - |'
                                        : '1 1 5 5 | 6 6 5 - |\n4 4 3 3 | 2 2 1 - |',
                                    letters,
                                  );
                                  changed();
                                },
                                label: Text(t('填入示例', 'Example', '例を入れる')),
                              ),
                            TextButton.icon(
                              icon: const Icon(
                                Icons.play_circle_fill_rounded,
                                size: 20,
                              ),
                              style: TextButton.styleFrom(
                                foregroundColor: orange,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 4,
                                ),
                              ),
                              onPressed: preview == null
                                  ? null
                                  : () => listen(preview!),
                              label: Text(t('试听', 'Listen', '試聴')),
                            ),
                          ],
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(12, 4, 12, 10),
                        child: TextField(
                          controller: sheet,
                          inputFormatters: [
                            TextInputFormatter.withFunction(
                              (_, value) => value.composing.isCollapsed
                                  ? value.copyWith(
                                      text: displaySheet(value.text, letters),
                                    )
                                  : value,
                            ),
                          ],
                          onChanged: (_) => changed(),
                          minLines: isDesktopPlatform ? 4 : 3,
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
                              horizontal: 14,
                              vertical: 12,
                            ),
                            filled: true,
                            fillColor: cream,
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(14),
                              borderSide: const BorderSide(
                                color: Color(0xffe8dad5),
                              ),
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(14),
                              borderSide: const BorderSide(
                                color: Color(0xffe8dad5),
                              ),
                            ),
                            focusedBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(14),
                              borderSide: const BorderSide(
                                color: orange,
                                width: 1.5,
                              ),
                            ),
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
                      Container(
                        color: const Color(0xfffbf3ef),
                        padding: const EdgeInsets.fromLTRB(8, 8, 8, 8),
                        child: Row(
                          spacing: 6,
                          children: [
                            for (final (key, caption) in symbols)
                              Expanded(
                                child: Material(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(12),
                                  clipBehavior: Clip.antiAlias,
                                  child: InkWell(
                                    onTap: () => insert(key),
                                    child: SizedBox(
                                      height: 50,
                                      child: Column(
                                        mainAxisAlignment:
                                            MainAxisAlignment.center,
                                        children: [
                                          switch (key) {
                                            '⌫' => const Icon(
                                              Icons.backspace_outlined,
                                              size: 18,
                                            ),
                                            '\n' => const Icon(
                                              Icons.keyboard_return_rounded,
                                              size: 19,
                                            ),
                                            _ => FittedBox(
                                              fit: BoxFit.scaleDown,
                                              child: Text(
                                                key,
                                                style: const TextStyle(
                                                  fontSize: 17,
                                                  height: 1.1,
                                                  fontWeight: FontWeight.w900,
                                                ),
                                              ),
                                            ),
                                          },
                                          FittedBox(
                                            fit: BoxFit.scaleDown,
                                            child: Text(
                                              caption,
                                              style: const TextStyle(
                                                fontSize: 10,
                                                color: softInk,
                                                fontWeight: FontWeight.w700,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(10, 14, 10, 16),
                        child: ValueListenableBuilder(
                          valueListenable: h.audio.ready,
                          builder: (_, bool? ready, child) => Opacity(
                            opacity: ready == true ? 1 : .45,
                            child: tiles
                                ? _TileKeys(
                                    onTap: (i) async {
                                      insert(tileSymbols[i]);
                                      if (ready == true) {
                                        try {
                                          await _tapTiles(h.audio, [i], 680);
                                        } on PlatformException {
                                          if (mounted) {
                                            h.notice(
                                              t('演奏中', 'Playing', '演奏中'),
                                            );
                                          }
                                        }
                                      }
                                    },
                                  )
                                : Row(
                                    spacing: 6,
                                    children: [
                                      for (var i = 0; i < 7; i++)
                                        Expanded(
                                          child: RoundKey(
                                            index: i,
                                            instrument: instrument,
                                            letters: letters,
                                            onTap: ready == true
                                                ? () async {
                                                    insert(
                                                      letters
                                                          ? noteLetters[i]
                                                          : noteDigits[i],
                                                    );
                                                    try {
                                                      final length =
                                                          instrument ==
                                                              Instrument.guitar
                                                          ? 2800
                                                          : 350;
                                                      await h.audio.play(
                                                        [
                                                          [i, 0, length],
                                                        ],
                                                        length,
                                                        instrument: instrument,
                                                      );
                                                    } on PlatformException {
                                                      if (mounted) {
                                                        h.notice(
                                                          t(
                                                            '演奏中',
                                                            'Playing',
                                                            '演奏中',
                                                          ),
                                                        );
                                                      }
                                                    }
                                                  }
                                                : null,
                                          ),
                                        ),
                                    ],
                                  ),
                          ),
                        ),
                      ),
                      if (problem != null)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
                          child: Text(
                            problem,
                            style: const TextStyle(color: orange),
                          ),
                        ),
                    ]),
                    const SizedBox(height: 12),
                    sectionTitle(t('作品信息', 'Score details', '楽曲情報'), lilac),
                    panel([
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 12, 12, 4),
                        child: Row(
                          children: [
                            Text(
                              t('难度', 'Level', 'レベル'),
                              style: const TextStyle(
                                color: softInk,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(width: 8),
                            // 与网站一致：点第 n 颗星设为 n 星，再点同一颗取消。
                            for (var i = 1; i <= 3; i++)
                              IconButton(
                                tooltip: '★' * i,
                                visualDensity: VisualDensity.compact,
                                onPressed: () {
                                  level = level == i ? null : i;
                                  changed();
                                },
                                icon: Icon(
                                  Icons.star_rounded,
                                  size: 30,
                                  color: level != null && i <= level!
                                      ? sunny
                                      : const Color(0xfff3e3d6),
                                ),
                              ),
                          ],
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(12, 0, 12, 0),
                        child: Column(
                          children: [
                            field(
                              'subtitle',
                              t('副标题 / 出处', 'Subtitle / origin', 'サブタイトル・出典'),
                            ),
                            field('author', t('作者', 'Author', '作者')),
                            field(
                              'author_url',
                              t('作者主页', 'Author URL', '作者 URL'),
                            ),
                            field(
                              'tags',
                              t(
                                '标签，逗号分隔',
                                'Tags, comma separated',
                                'タグ（カンマ区切り）',
                              ),
                            ),
                            if (tiles) ...[
                              for (final (i, code) in codes.indexed)
                                Padding(
                                  key: ObjectKey(code),
                                  padding: const EdgeInsets.only(bottom: 6),
                                  child: TextField(
                                    controller: code,
                                    onChanged: (_) => changed(),
                                    autocorrect: false,
                                    decoration: InputDecoration(
                                      fillColor: cream,
                                      labelText: t('蓝图码 ${i+1}（选填）', 'Blueprint ${i+1} (optional)', '設計図コード ${i+1}（任意）'),
                                      suffixIcon: codes.length > 1 ? IconButton(
                                        tooltip: t('删除蓝图码', 'Remove code', 'コードを削除'),
                                        icon: const Icon(Icons.close_rounded),
                                        onPressed: () {
                                          codes.removeAt(i).dispose();
                                          changed();
                                        },
                                      ) : null,
                                    ),
                                  ),
                                ),
                              Align(
                                alignment: Alignment.centerLeft,
                                child: TextButton.icon(
                                  icon: const Icon(Icons.add_rounded),
                                  label: Text(t('添加蓝图码', 'Add code', 'コードを追加')),
                                  onPressed: () {
                                    codes.add(TextEditingController());
                                    changed();
                                  },
                                ),
                              ),
                            ],
                            field('notes', t('说明', 'Notes', '説明')),
                          ],
                        ),
                      ),
                    ]),
                  ],
                ),
              ),
            ),
          ),
          bottomNavigationBar: DecoratedBox(
            decoration: const BoxDecoration(
              color: Color(0xf5fffaf6),
              border: Border(top: BorderSide(color: Color(0x1862496c))),
            ),
            child: SafeArea(
              child: Align(
                alignment: Alignment.bottomCenter,
                heightFactor: 1,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 720),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                      if (error != null || tempoError != null)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Text(
                            error ?? tempoError!,
                            style: const TextStyle(
                              color: orange,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      Row(
                        children: [
                          Expanded(
                            child: Chunky(
                              icon: Icons.save_alt_rounded,
                              label: t('保存到本机', 'Save locally', '端末に保存'),
                              onPressed: busy ? null : () => finish('save'),
                            ),
                          ),
                          const SizedBox(width: 6),
                          TextButton.icon(
                            icon: const Icon(
                              Icons.cloud_upload_outlined,
                              size: 18,
                            ),
                            onPressed: busy || tempoError != null ? null : () => finish('submit'),
                            label: Text(
                              tiles && widget.revision != null
                                  ? t('保存修改', 'Save changes', '変更を保存')
                                  : t('提交审核', 'Submit', '投稿'),
                            ),
                          ),
                        ],
                      ),
                      TextButton(
                        style: TextButton.styleFrom(
                          foregroundColor: ink.withValues(alpha: 0.72),
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          minimumSize: Size.zero,
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        ),
                        onPressed: () => h.visit('$site/usage'),
                        child: Text.rich(
                          TextSpan(
                            text: t(
                              '公开投稿可能被其他平台署名引用。 ',
                              'Others may share your score with credit. ',
                              '他のサイトにクレジット付きで掲載されることがあります。 ',
                            ),
                            children: [
                              TextSpan(
                                text: t('曲谱使用说明', 'Guide', '利用ガイド'),
                                style: const TextStyle(
                                  decoration: TextDecoration.underline,
                                ),
                              ),
                            ],
                          ),
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 12, height: 1.2),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            ),
          ),
        ),
      ),
    );
  }
}
