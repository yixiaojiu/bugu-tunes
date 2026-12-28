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
  final tempoKey = GlobalKey();
  final codes = <TextEditingController>[];
  late final Map<String, double> links;
  final fields = <String, TextEditingController>{};
  TextEditingController get sheet => fields['sheet']!;
  bool get tiles => instrument == Instrument.musicTiles;
  bool get letters => !tiles && (h.player['sheetLetters'] as bool);
  late Instrument instrument = Instrument.parse(widget.initial?['instrument']);
  int? level;
  bool dirty = false, busy = false, more = false, help = false;
  String? error;
  @override
  void initState() {
    super.initState();
    final data = widget.initial;
    links = data == null ? {} : ensembleLinks(data);
    more = links.isNotEmpty;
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
    for (final code in data?['blueprint_codes'] as List? ?? []) {
      codes.add(TextEditingController(text: code));
    }
    if (codes.isEmpty) codes.add(TextEditingController());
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
  bool inGroup(String before) =>
      before.lastIndexOf('[') > before.lastIndexOf(']');

  void insert(String key) {
    final text = sheet.text, selection = sheet.selection;
    final start = selection.isValid ? selection.start : text.length;
    final end = selection.isValid ? selection.end : start;
    var before = text.substring(0, start), after = text.substring(end);
    final inside = inGroup(before);
    final closing = after.indexOf(']');
    if (inside &&
        closing != -1 &&
        (key == '|' || key == '\n' || (key == '[ ]' && start == end))) {
      before += after.substring(0, closing + 1);
      after = after.substring(closing + 1);
    }
    var cursor = before.length;
    if (key == '⌫') {
      if (start == end && start > 0) {
        final pair = RegExp(r"\((1'|[1-7])(1'|[1-7])\)$").firstMatch(before);
        if ((before.endsWith('(') && after.startsWith(')')) ||
            (before.endsWith('[') && after.startsWith(']'))) {
          cursor--;
          after = after.substring(1);
        } else if (pair != null) {
          cursor -= 1 + pair[2]!.length;
          after = ')$after';
        } else {
          cursor -= before.endsWith("1'") ? 2 : 1;
        }
        before = before.substring(0, cursor);
      }
    } else if (key == '\n') {
      before = before.replaceFirst(RegExp(r'[ \t]+$'), '');
      after = after.replaceFirst(RegExp(r'^[ \t]+'), '');
      if (before.isNotEmpty &&
          !before.endsWith('\n') &&
          !before.endsWith('|')) {
        before += ' |';
      }
      before += '\n';
      cursor = before.length;
    } else if (key == '[ ]' && start == end && inside) {
      if (closing == -1) before += ']';
      if (after == after.trimLeft()) after = ' $after';
      cursor = before.length + 1;
    } else if (tiles &&
        tileSymbols.contains(key) &&
        after.startsWith(')') &&
        RegExp(r"\((?:1'|[1-7])?$").hasMatch(before)) {
      cursor += key.length + (before.endsWith('(') ? 0 : 1);
      before += key;
    } else {
      final separate = !inside || key == '|' || key == '[ ]';
      if (separate && before.isNotEmpty && before.trimRight() == before) {
        before += ' ';
      }
      if (key == '[ ]' || key == '( )') {
        final selected = text
            .substring(start, end)
            .replaceAll(RegExp(r'\s+'), '');
        before += key == '[ ]' ? '[$selected]' : '($selected)';
        cursor = before.length - (selected.isEmpty ? 1 : 0);
      } else {
        before += key;
        cursor = before.length;
      }
      if (separate &&
          after.trimLeft() == after &&
          (after.isNotEmpty || key == '|')) {
        after = ' $after';
        if (key == '|') cursor++;
      }
    }
    sheet.value = TextEditingValue(
      text: before + after,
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
      if (!tiles && links.isNotEmpty)
        'ensemble': [
          for (final link in links.entries)
            {
              'song_id': link.key,
              if (link.value != 0) 'offset_beats': link.value,
            },
        ],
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
            : value('tags')
                  .split(RegExp(r'[,，、\s]+'))
                  .where((s) => s.isNotEmpty)
                  .toSet()
                  .toList(),
    }),
    DateTime.now(),
  );

  String inputError(String field) {
    final t = h.t;
    return switch (field) {
      'author_url' =>
        value('author').isEmpty
            ? t(
                '填写作者主页时，请同时填写作者名字。',
                '填寫作者首頁時，請同時填寫作者名字。',
                'Add the author’s name with their link.',
                '作者のリンクには作者名も入力してください。',
              )
            : t(
                '请填写以 https:// 或 http:// 开头的完整作者主页链接。',
                '請填寫以 https:// 或 http:// 開頭的完整作者首頁連結。',
                'Enter a full author URL starting with https:// or http://.',
                '作者のURLは https:// または http:// から入力してください。',
              ),
      'blueprint_codes' => t(
        '蓝图码不能包含空格，多个蓝图码请分开添加。',
        '藍圖碼不能包含空格，多個藍圖碼請分開新增。',
        'Add each blueprint code separately without spaces.',
        '設計図コードは空白を入れず、1件ずつ追加してください。',
      ),
      'tags' => t(
        '标签之间用逗号分隔，请删掉多余的逗号。',
        '標籤之間用逗號分隔，請刪掉多餘的逗號。',
        'Remove extra commas between tags.',
        'タグの余分なカンマを削除してください。',
      ),
      'title / sheet / bpm' || 'title / bpm' =>
        value('title').isEmpty
            ? t('请填写曲名。', '請填寫曲名。', 'Enter a title.', '曲名を入力してください。')
            : t(
                '速度请填写正整数。',
                '速度請填寫正整數。',
                'Enter a positive whole number for BPM.',
                '速度は正の整数で入力してください。',
              ),
      'sheet' => t('请至少写一个音符。', '請至少寫一個音符。', 'Enter at least one note.', '音符を1つ以上入力してください。'),
      _ => t(
        '请检查谱面中的「$field」。',
        '請檢查譜面中的「$field」。',
        'Check “$field” in the score.',
        '楽譜の「$field」を確認してください。',
      ),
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
      if (action == 'copy') {
        await Clipboard.setData(
          ClipboardData(text: buildSongExportJson(Song(data))),
        );
        if (mounted) h.notice(t('已复制 JSON', '已複製 JSON', 'JSON copied', 'JSON をコピーしました'));
        return;
      }
      if (action == 'submit') {
        if (!await h.login() || !mounted) return;
        final token = await h.verification();
        if (token == null || !mounted) return;
        final id = widget.revision;
        final payload = Song(data).payload;
        if (id == null) payload['author'] ??= h.api.username;
        if (id != null &&
            !tiles &&
            links.isEmpty &&
            widget.initial?['ensemble'] != null) {
          payload['ensemble'] = [];
        }
        final result = await h.api.request(
          id == null ? 'POST' : 'PUT',
          id == null ? 'my/songs' : 'my/songs/$id',
          {'song': payload, if (token.isNotEmpty) 'turnstile_token': token},
        );
        if (result['song'] case final Map<String, dynamic> song) {
          await h.catalog.setPublished(song['id'], song);
          await h.publish();
          if (mounted) h.notice(t('修改成功', '修改成功', 'Changes saved', '変更を保存しました'));
        } else if (mounted) {
          h.notice(t('投稿成功，等待审核', '投稿成功，等待審核', 'Submitted for review', '投稿しました'));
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
      if (mounted) {
        Navigator.pop(context, (
          savedId: action == 'submit' ? null : data['id'] as String,
        ));
      }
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

  Future<void> addEnsembleLinks() async {
    FocusScope.of(context).unfocus();
    await h.audio.stop();
    if (!mounted) return;
    final base = (
      id: widget.revision ?? widget.localId,
      title: value('title'),
      bpm: int.tryParse(value('bpm')),
      instrument: instrument,
      links: links,
    );
    await _pickEnsembleSong(
      context,
      h,
      base: base,
      excluded: links.keys.toSet(),
      onAdd: (song) {
        links[song.id] = ensembleOffset(base, song);
        changed();
      },
    );
  }

  Widget ensembleField() {
    final t = h.t;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 8,
      children: [
        Wrap(
          spacing: 12,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              t('合奏谱面（选填）', '合奏譜面（選填）', 'Ensemble (optional)', '合奏の楽譜（任意）'),
              style: _fieldLabel,
            ),
            if (links.length == maxEnsembleLinks)
              Text(
                t(
                  '已关联 $maxEnsembleLinks 份',
                  '已關聯 $maxEnsembleLinks 份',
                  '$maxEnsembleLinks linked',
                  '$maxEnsembleLinks 件を追加済み',
                ),
                style: _fieldLabel,
              )
            else
              _pageLink(
                t('添加合奏谱面', '新增合奏譜面', 'Add scores', '合奏の楽譜を追加'),
                addEnsembleLinks,
                icon: Icons.add_rounded,
                compact: true,
              ),
          ],
        ),
        for (final link in links.entries)
          Builder(
            builder: (context) {
              final song = h.songs
                  .where((song) => song.id == link.key)
                  .firstOrNull;
              final title = song?.title ?? link.key;
              return _softPanel(
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 8,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: song != null
                              ? _ensembleSummary(h, song)
                              : Text(
                                  '${t("曲谱不可用", "曲譜不可用", "Score unavailable", "楽譜は利用できません")} · $title',
                                ),
                        ),
                        IconButton(
                          tooltip: t(
                            '移除《$title》',
                            '移除《$title》',
                            'Remove $title',
                            '$titleを外す',
                          ),
                          onPressed: () {
                            links.remove(link.key);
                            changed();
                          },
                          icon: const Icon(Icons.close_rounded, color: softInk),
                        ),
                      ],
                    ),
                    _offsetControls(h, link.value, (offset) {
                      links[link.key] = offset;
                      changed();
                    }),
                  ],
                ),
                padding: const EdgeInsets.all(12),
              );
            },
          ),
      ],
    );
  }

  Future<void> leave() async {
    final t = h.t;
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t('放弃未保存的修改？', '放棄未儲存的修改？', 'Discard changes?', '変更を破棄しますか？')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(t('继续编辑', '繼續編輯', 'Keep editing', '編集に戻る')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(t('放弃', '放棄', 'Discard', '破棄')),
          ),
        ],
      ),
    );
    if (yes == true && mounted) Navigator.pop(context);
  }

  void example() {
    sheet.text = displaySheet(
      tiles
          ? "(15) [1234] 5 [71'] | 6 5 (31') - | 4 6 5 2 | [(35)(24)] 2 1 -"
          : instrument == Instrument.guitar
          ? 'A - J - | K - D - |\nF - A - | F - J - |'
          : '1 1 5 5 | 6 6 5 - |\n4 4 3 3 | 2 2 1 - |',
      letters,
    );
    changed();
  }

  Widget field(String k, String label, String hint) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(label, style: _fieldLabel),
      const SizedBox(height: 6),
      TextField(
        key: ValueKey('editor-$k'),
        controller: fields[k],
        onChanged: (_) => changed(),
        keyboardType: k == 'author_url'
            ? TextInputType.url
            : k == 'notes'
            ? TextInputType.multiline
            : TextInputType.text,
        minLines: k == 'notes' ? 2 : 1,
        maxLines: k == 'notes' ? 5 : 1,
        autocorrect: false,
        style: const TextStyle(
          fontSize: 14,
          height: 20 / 14,
          fontWeight: FontWeight.w700,
        ),
        decoration: _textInput(hint: hint),
      ),
    ],
  );

  Widget basicInfo(String? tempoError) {
    final t = h.t;
    return _softPanel(
      padding: const EdgeInsets.all(16),
      Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 14,
        children: [
          Text(t('基本信息', '基本資訊', 'Basic info', '基本情報'), style: _subheading),
          _InstrumentPicker(h, instrument, (next) {
            if (instrument == next) return;
            instrument = next;
            sheet.value = sheet.value.copyWith(
              text: displaySheet(sheet.text, letters),
            );
            changed();
          }),
          field(
            'title',
            t('曲名 *', '曲名 *', 'Title *', '曲名 *'),
            t('例如：小星星', '例如：小星星', 'e.g. Twinkle, Twinkle, Little Star', '例：きらきら星'),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 6,
            children: [
              Text(
                t('速度（BPM）*', '速度（BPM）*', 'Tempo (BPM) *', 'テンポ（BPM）*'),
                style: _fieldLabel,
              ),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  SizedBox(
                    key: tempoKey,
                    width: 82,
                    child: TextField(
                      key: const ValueKey('editor-bpm'),
                      controller: fields['bpm'],
                      onChanged: (_) => changed(),
                      keyboardType: TextInputType.number,
                      style: const TextStyle(
                        fontSize: 14,
                        height: 20 / 14,
                        fontWeight: FontWeight.w700,
                      ),
                      decoration: _textInput(invalid: tempoError != null),
                    ),
                  ),
                  Wrap(
                    spacing: 4,
                    children: [
                      for (final bpm in ['80', '100', '120', '140'])
                        Material(
                          color: value('bpm') == bpm ? peach : cream,
                          shape: const StadiumBorder(),
                          child: InkWell(
                            customBorder: const StadiumBorder(),
                            onTap: () {
                              fields['bpm']!.text = bpm;
                              changed();
                            },
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 8,
                              ),
                              child: Text(
                                bpm,
                                style: TextStyle(
                                  fontSize: 12,
                                  height: 16 / 12,
                                  color: value('bpm') == bpm ? ink : softInk,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ),
              if (tempoError != null)
                Text(
                  tempoError,
                  style: const TextStyle(
                    color: danger,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                  ),
                ),
            ],
          ),
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 12,
            children: [
              Text(
                t('难度（可选）', '難度（可選）', 'Difficulty (optional)', '難易度（任意）'),
                style: _fieldLabel,
              ),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (var i = 1; i <= 3; i++)
                    IconButton(
                      tooltip: '★' * i,
                      visualDensity: VisualDensity.compact,
                      onPressed: () {
                        level = level == i ? null : i;
                        changed();
                      },
                      padding: EdgeInsets.zero,
                      icon: CustomPaint(
                        size: const Size.square(24),
                        painter: _ScoreStars((level ?? 0) >= i ? 1 : 0),
                      ),
                    ),
                ],
              ),
            ],
          ),
          Material(
            color: cream,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => setState(() => more = !more),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      vertical: 12,
                      horizontal: 8,
                    ),
                    child: Row(
                      children: [
                        Icon(
                          more ? Icons.arrow_drop_down : Icons.arrow_right,
                          size: 16,
                          color: softInk,
                        ),
                        Expanded(
                          child: Text(
                            tiles
                                ? t(
                                    '更多信息（出处、整理者、主页链接、标签，均可选）',
                                    '更多資訊（出處、整理者、首頁連結、標籤，均可選）',
                                    'More info (source, arranger, links, tags)',
                                    '詳細（出典、編曲者、リンク、タグ、すべて任意）',
                                  )
                                : t(
                                    '更多信息（合奏谱面、出处、整理者、标签等）',
                                    '更多資訊（合奏譜面、出處、整理者、標籤等）',
                                    'More info (ensemble, source, arranger, tags)',
                                    '詳細（合奏の楽譜、出典、編曲者、タグなど）',
                                  ),
                            style: _fieldLabel,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (more)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(12, 4, 12, 12),
                    child: Column(
                      spacing: 12,
                      children: [
                        if (!tiles) ensembleField(),
                        field(
                          'subtitle',
                          t('副标题 / 出处', '副標題 / 出處', 'Subtitle / source', 'サブタイトル・出典'),
                          t(
                            '例如：法国民谣 / 《某动漫》插曲',
                            '例如：法國民謠 / 《某動漫》插曲',
                            'e.g. French folk song',
                            '例：フランス民謡',
                          ),
                        ),
                        field(
                          'author',
                          t('整理者昵称', '整理者暱稱', 'Arranger', '編曲者の名前'),
                          t('投稿收录后会展示你的署名', '投稿收錄後會展示你的署名', 'Shown as your credit', '掲載時の表示名'),
                        ),
                        field(
                          'author_url',
                          t(
                            '个人主页链接（需先填昵称）',
                            '個人首頁連結（需先填暱稱）',
                            'Profile URL (name required)',
                            'プロフィール URL（名前が必要）',
                          ),
                          'https://…',
                        ),
                        field(
                          'tags',
                          t(
                            '标签（用逗号或空格分隔）',
                            '標籤（用逗號或空格分隔）',
                            'Tags (comma or space separated)',
                            'タグ（カンマまたは空白区切り）',
                          ),
                          t('例如：民谣, 治愈', '例如：民謠, 治癒', 'e.g. Folk, Relaxing', '例：民謡, 癒し'),
                        ),
                        field(
                          'notes',
                          t(
                            '改编说明 / 备注（可选）',
                            '改編說明 / 備註（可選）',
                            'Arrangement notes (optional)',
                            'アレンジメモ（任意）',
                          ),
                          t(
                            '例如：参考的简谱出处、移调或演奏提醒',
                            '例如：參考的簡譜出處、移調或演奏提醒',
                            'Sources, transposition or tips',
                            '参考にした楽譜・移調・演奏のヒント',
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          if (tiles)
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 8,
              children: [
                Text(
                  t('蓝图码（选填）', '藍圖碼（選填）', 'Blueprint codes (optional)', '設計図コード（任意）'),
                  style: _fieldLabel,
                ),
                for (final (i, code) in codes.indexed)
                  KeyedSubtree(
                    key: ObjectKey(code),
                    child: TextField(
                      key: ValueKey('blueprint-$i'),
                      controller: code,
                      autocorrect: false,
                      onChanged: (_) => changed(),
                      decoration: _textInput(
                        hint: t(
                          '蓝图码 ${i + 1}',
                          '藍圖碼 ${i + 1}',
                          'Blueprint ${i + 1}',
                          '設計図コード ${i + 1}',
                        ),
                        suffix: codes.length > 1
                            ? IconButton(
                                tooltip: t('删除蓝图码', '刪除藍圖碼', 'Remove code', 'コードを削除'),
                                icon: const Icon(Icons.close_rounded, size: 18),
                                onPressed: () {
                                  codes.removeAt(i).dispose();
                                  changed();
                                },
                              )
                            : null,
                      ),
                    ),
                  ),
                Align(
                  alignment: Alignment.centerLeft,
                  child: _pageLink(
                    t('添加蓝图码', '新增藍圖碼', 'Add code', 'コードを追加'),
                    () {
                      codes.add(TextEditingController());
                      changed();
                    },
                    icon: Icons.add_rounded,
                    compact: true,
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }

  Future<void> press(int i) async {
    insert(
      tiles
          ? tileSymbols[i]
          : letters
          ? noteLetters[i]
          : noteDigits[i],
    );
    if (h.audio.ready.value != true) return;
    try {
      if (tiles) {
        await _tapTiles(h.audio, [i], 680);
      } else {
        final length = instrument == Instrument.guitar ? 2800 : 350;
        await h.audio.play(
          [
            [i, 0, length],
          ],
          length,
          instrument: instrument,
          audition: true,
        );
      }
    } on PlatformException {
      if (mounted) h.notice(h.t('演奏中', '演奏中', 'Playing', '演奏中'));
    }
  }

  Widget shortcut(Widget label, VoidCallback onTap, {bool active = false}) {
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(12),
    );
    return DecoratedBox(
      decoration: ShapeDecoration(
        shape: shape,
        shadows: const [BoxShadow(color: keyShadow, offset: Offset(0, 2))],
      ),
      child: Material(
        color: active ? peach : Colors.white,
        shape: shape,
        child: InkWell(
          customBorder: shape,
          onTap: onTap,
          child: DefaultTextStyle.merge(
            style: const TextStyle(color: ink, fontWeight: FontWeight.w900),
            child: label,
          ),
        ),
      ),
    );
  }

  Widget scoreInput() {
    final t = h.t, guitar = instrument == Instrument.guitar;
    return _softPanel(
      padding: const EdgeInsets.all(16),
      Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            alignment: WrapAlignment.spaceBetween,
            runSpacing: 6,
            spacing: 6,
            children: [
              Wrap(
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                children: [
                  Text(
                    t('编写谱面 *', '編寫譜面 *', 'Write the score *', '楽譜の入力 *'),
                    style: _subheading,
                  ),
                  _pageLink(
                    help
                        ? t('收起写谱说明', '收起寫譜說明', 'Hide tips', '閉じる')
                        : t('? 怎么写谱', '? 怎麼寫譜', '? How to write', '? 書き方'),
                    () => setState(() => help = !help),
                    compact: true,
                    highlight: true,
                  ),
                ],
              ),
              if (!tiles)
                TextFieldTapRegion(
                  child: _PillTabs(
                    labels: const ['ASD', '123'],
                    selected: letters ? 0 : 1,
                    notation: true,
                    compact: true,
                    onChanged: (index) async {
                      final next = index == 0;
                      if (letters == next) return;
                      await h.action('sheetLetters', next);
                      if (mounted) {
                        setState(() {
                          sheet.value = sheet.value.copyWith(
                            text: displaySheet(sheet.text, letters),
                          );
                        });
                      }
                    },
                  ),
                ),
            ],
          ),
          if (help)
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 6,
              children: [
                Text(
                  tiles
                      ? t(
                          "1–7 是七种地砖，1' 是高音 do，(15) 表示两块地砖同时发声。",
                          "1–7 是七種地磚，1' 是高音 do，(15) 表示兩塊地磚同時發聲。",
                          "Use 1–7 and 1' for high do. (15) sounds two tiles together.",
                          "1〜7 と高いド 1' を使えます。(15) は2音同時です。",
                        )
                      : guitar
                      ? t(
                          'A S D F J K L 或 1–7 对应 C、Dm、Em、F、G、Am、G7 七个和弦。',
                          'A S D F J K L 或 1–7 對應 C、Dm、Em、F、G、Am、G7 七個和弦。',
                          'A S D F J K L or 1–7 play C, Dm, Em, F, G, Am and G7.',
                          'A S D F J K L または 1〜7 は C、Dm、Em、F、G、Am、G7 です。',
                        )
                      : t(
                          '用 A S D F J K L 或 1–7 写音符。',
                          '用 A S D F J K L 或 1–7 寫音符。',
                          'Enter notes with A S D F J K L or 1–7.',
                          '音は A S D F J K L または 1〜7 で入力します。',
                        ),
                ),
                Text(
                  t(
                    '用空格分拍，| 分小节。0 休止一拍，- 延长上一音一拍，[12] 表示两个音各占半拍。',
                    '用空格分拍，| 分小節。0 休止一拍，- 延長上一音一拍，[12] 表示兩個音各佔半拍。',
                    'Separate beats with spaces and bars with |. Use 0 to rest, - to hold, and [12] for two half beats.',
                    '拍は空白、小節は | で区切ります。0 は1拍休み、- は1拍延長、[12] は半拍ずつです。',
                  ),
                ),
              ],
            ),
          TextFieldTapRegion(
            child: Container(
              decoration: BoxDecoration(
                color: cream,
                borderRadius: BorderRadius.circular(16),
              ),
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 10,
                children: [
                  if (tiles)
                    _TileKeys(onTap: press)
                  else
                    Row(
                      spacing: 6,
                      children: [
                        for (int i = 0; i < 7; i++)
                          Expanded(
                            child: shortcut(
                              SizedBox(
                                height: 48,
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Text(
                                      letters ? noteLetters[i] : noteDigits[i],
                                      style: const TextStyle(
                                        fontSize: 18,
                                        height: 1.1,
                                      ),
                                    ),
                                    FittedBox(
                                      fit: BoxFit.scaleDown,
                                      child: Text(
                                        '${letters ? noteDigits[i] : noteLetters[i]} ${guitar ? guitarChords[i] : solfege[i]}',
                                        style: const TextStyle(
                                          color: softInk,
                                          fontSize: 10,
                                          fontWeight: FontWeight.w700,
                                          height: 1.4,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              () => press(i),
                            ),
                          ),
                      ],
                    ),
                  ValueListenableBuilder(
                    valueListenable: sheet,
                    builder: (_, value, _) {
                      final sel = value.selection;
                      final inside = inGroup(
                        value.text.substring(
                          0,
                          sel.isValid ? sel.start : value.text.length,
                        ),
                      );
                      final symbols = [
                        ('-', t('— 延音', '— 延音', '— Hold', '— 伸ばす')),
                        ('0', t('○ 休止', '○ 休止', '○ Rest', '○ 休符')),
                        ('|', t('| 小节线', '| 小節線', '| Bar', '| 小節線')),
                        if (tiles) ('( )', t('( ) 双音', '( ) 雙音', '( ) Pair', '( ) 同時')),
                        (
                          '[ ]',
                          inside
                              ? t('退出半拍 ]', '退出半拍 ]', 'End group ]', '分割終了 ]')
                              : t('[ ] 半拍分组', '[ ] 半拍分組', '[ ] Split beat', '[ ] 拍を分割'),
                        ),
                        ('\n', t('↵ 换行', '↵ 換行', '↵ Line', '↵ 改行')),
                        ('⌫', t('⌫ 退格', '⌫ 退格', '⌫ Delete', '⌫ 削除')),
                      ];
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              for (final (key, label) in symbols)
                                shortcut(
                                  Padding(
                                    padding: EdgeInsets.symmetric(
                                      horizontal:
                                          MediaQuery.sizeOf(context).width < 400
                                          ? 8
                                          : 12,
                                      vertical: 8,
                                    ),
                                    child: Text(
                                      label,
                                      key: ValueKey('insert-$key'),
                                      style: const TextStyle(
                                        fontSize: 12,
                                        height: 16 / 12,
                                      ),
                                    ),
                                  ),
                                  () => insert(key),
                                  active: inside && key == '[ ]',
                                ),
                              // 保留示例入口的占位，避免在页面底部输入第一拍时，换行数变化让键盘跳位。
                              Visibility(
                                maintainState: true,
                                maintainAnimation: true,
                                maintainSize: true,
                                visible: value.text.trim().isEmpty,
                                child: _pageLink(
                                  t('填入示例', '填入範例', 'Example', '例を入れる'),
                                  example,
                                  compact: true,
                                ),
                              ),
                            ],
                          ),
                          if (inside)
                            Padding(
                              padding: const EdgeInsets.only(top: 10),
                              child: Text(
                                t(
                                  '半拍分组中，点「退出半拍 ]」结束这一拍。',
                                  '半拍分組中，點「退出半拍 ]」結束這一拍。',
                                  'Tap “End group ]” to finish this beat.',
                                  '「分割終了 ]」でこの拍を確定します。',
                                ),
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: orange,
                                ),
                              ),
                            ),
                        ],
                      );
                    },
                  ),
                ],
              ),
            ),
          ),
          TextField(
            key: const ValueKey('editor-sheet'),
            controller: sheet,
            inputFormatters: [
              TextInputFormatter.withFunction(
                (_, input) => input.composing.isCollapsed
                    ? input.copyWith(text: displaySheet(input.text, letters))
                    : input,
              ),
            ],
            onChanged: (_) => changed(),
            minLines: 5,
            maxLines: 10,
            keyboardType: TextInputType.multiline,
            autocorrect: false,
            style: const TextStyle(
              fontSize: 16,
              height: 1.65,
              letterSpacing: 1.1,
              fontWeight: FontWeight.w600,
            ),
            decoration: _textInput(
              hint: t(
                '点上方按键，或在这里输入曲谱',
                '點上方按鍵，或在這裡輸入曲譜',
                'Tap a key above or type here',
                '上の鍵盤をタップ、またはここに入力',
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> clear() async {
    final t = h.t;
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t('清空已输入的音符？', '清空已輸入的音符？', 'Clear all notes?', '音符をすべて消去しますか？')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(t('取消', '取消', 'Cancel', 'キャンセル')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(t('清空谱面', '清空譜面', 'Clear score', '楽譜をクリア')),
          ),
        ],
      ),
    );
    if (yes == true && mounted) {
      sheet.clear();
      changed();
    }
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
    final qualityErrors = <String>[];
    if (preview != null) {
      final notes = preview.notes;
      var onsets = 0;
      var restBeats = 0.0;
      for (final bar in preview.measures) {
        for (final beat in bar) {
          var rests = 0;
          for (final step in beat) {
            if (step.noteIndex == null) {
              rests++;
            } else if (step.symbol != '-') {
              onsets++;
            }
          }
          restBeats += rests / beat.length;
        }
      }
      final missing = (tiles ? 6 : 10) - onsets;
      if (missing > 0) {
        qualityErrors.add(
          tiles
              ? t(
                  '投稿还需再加 $missing 处发声位置，双音算一处。',
                  '投稿還需再加 $missing 處發聲位置，雙音算一處。',
                  'Add $missing more ${missing == 1 ? "position" : "positions"} to submit. Paired tiles count as one.',
                  'あと$missingか所に音を追加してください。同時に鳴るタイルは1か所と数えます。',
                )
              : t(
                  '投稿还需再写 $missing 个音。',
                  '投稿還需再寫 $missing 個音。',
                  'Add $missing more ${missing == 1 ? "note" : "notes"} to reach the minimum length.',
                  'あと$missing音追加すると必要な長さになります。',
                ),
        );
      }
      if (notes.every((n) => n[0] == notes.first[0])) {
        qualityErrors.add(
          t(
            '整首只有一个音高，请加入其他音高。',
            '整首只有一個音高，請加入其他音高。',
            'The score uses only one pitch. Add another pitch.',
            '音の高さが1種類だけです。別の高さの音を加えてください。',
          ),
        );
      }
      if (restBeats + 1e-9 >= preview.beats * 0.9) {
        qualityErrors.add(
          t(
            '休止占了全曲的 90% 或更多，请删减空拍或补充旋律。',
            '休止佔了全曲的 90% 或更多，請刪減空拍或補充旋律。',
            'Rests take up at least 90% of the score. Remove empty beats or add notes.',
            '休符が全体の90%以上です。休符を減らすか、音を追加してください。',
          ),
        );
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
          '第 ${limit.bar} 小節附近即使 20 BPM 也擺不下，請把音符分到多拍。',
          'Bar ${limit.bar} is too dense even at 20 BPM. Spread the notes over more beats.',
          '第${limit.bar}小節付近は20 BPMでも置けません。音符を複数の拍に分けてください。',
        );
      } else if (limit != null && max < 400 && bpm != null && bpm > max) {
        tempoError = t(
          '第 ${limit.bar} 小节附近音符太密，请降到 $max BPM 以内或拉开音符间隔。',
          '第 ${limit.bar} 小節附近音符太密，請降到 $max BPM 以內或拉開音符間隔。',
          'Near bar ${limit.bar}, lower the tempo to $max BPM or less, or space the notes farther apart.',
          '第${limit.bar}小節付近の音符が密集しています。$max BPM以下にするか、間隔を広げてください。',
        );
      } else if (bpm == null || bpm < 20 || bpm > max) {
        tempoError = t(
          '投稿速度请填写 20–$max 之间的整数（BPM）。',
          '投稿速度請填寫 20–$max 之間的整數（BPM）。',
          'Enter a whole number from 20 to $max BPM to submit.',
          '投稿するには速度を20〜$max BPMの整数で入力してください。',
        );
      }
    }

    final revision = widget.revision != null;
    final key = ValueKey((instrument, tempo, displaySheet(sheet.text, false)));
    return PopScope(
      canPop: !dirty && !busy,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !busy) leave();
      },
      child: _scrollPage([
        _PageIntro(
          title: revision
              ? t('修订投稿谱面', '修訂投稿譜面', 'Revise score', '投稿楽譜を修正')
              : widget.localId != null
              ? t('编辑谱面', '編輯譜面', 'Edit score', '楽譜を編集')
              : t('自己写谱', '自己寫譜', 'Write a score', '楽譜を作る'),
          back: t('← 返回', '← 返回', '← Back', '← 戻る'),
          onBack: () => Navigator.maybePop(context),
          action: revision
              ? null
              : _pageLink(
                  t('用 AI 生成谱面 →', '用 AI 生成譜面 →', 'Import with AI →', 'AI で作成 →'),
                  () => h.importSong(fromEditor: true),
                ),
          description: revision
              ? t(
                  '修订通过前，曲库会继续展示已发布的版本。',
                  '修訂通過前，曲庫會繼續展示已發布的版本。',
                  'The current score stays public until your revision is approved.',
                  '修正が承認されるまで、公開中の楽譜はそのままです。',
                )
              : t(
                  '点下方按键可边听音色边录入，也可以直接手敲字母；支持保存到本机或登录账号投稿到公共曲库',
                  '點下方按鍵可邊聽音色邊輸入，也可以直接手敲字母；支援儲存至本機或登入帳號投稿到公共曲庫',
                  'Tap keys to hear and enter notes or type them below. Save on this device or sign in to publish.',
                  '鍵盤を押して音を聴きながら入力するか、直接入力できます。端末に保存したり、ログインして投稿したりできます。',
                ),
        ),
        basicInfo(tempoError),
        const SizedBox(height: 20),
        scoreInput(),
        const SizedBox(height: 20),
        _softPanel(
          padding: const EdgeInsets.all(16),
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 12,
            children: [
              Wrap(
                spacing: 12,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    t('实时预览与试听', '即時預覽與試聽', 'Live preview', 'プレビューと試聴'),
                    style: _subheading,
                  ),
                  if (preview != null)
                    Text(
                      t(
                        '${preview.bars.length} 小节 · ${preview.notes.length} 个音',
                        '${preview.bars.length} 小節 · ${preview.notes.length} 個音',
                        '${preview.bars.length} bars · ${preview.notes.length} notes',
                        '${preview.bars.length} 小節 · ${preview.notes.length} 音',
                      ),
                      style: _fieldLabel,
                    ),
                ],
              ),
              if (preview == null)
                ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 144),
                  child: Center(
                    child: Text(
                      sheet.text.contains('[]') || sheet.text.contains('()')
                          ? t(
                              '继续点击上方按键录入音符',
                              '繼續點選上方按鍵輸入音符',
                              'Choose notes to complete the group.',
                              '上の鍵盤から音符を入力してください。',
                            )
                          : problem ??
                                t(
                                  '在上方录入几个音符后，这里会实时渲染谱面并支持一键试听',
                                  '在上方輸入幾個音符後，這裡會即時渲染譜面並支援一鍵試聽',
                                  'Enter notes above to see and play the score here.',
                                  '上に音符を入力すると、ここで確認・試聴できます。',
                                ),
                      style: TextStyle(
                        color: problem == null ? softInk : orange,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                )
              else if (tiles)
                _TilePlayer(h, preview, key: key, editor: true)
              else
                _Preview(h, preview, key: key, editor: true),
            ],
          ),
        ),
        const SizedBox(height: 20),
        if (tempoError != null)
          Center(
            child: TextButton.icon(
              icon: const Icon(Icons.arrow_upward_rounded, size: 16),
              label: Text(
                t('调整速度后即可投稿', '調整速度後即可投稿', 'Adjust tempo to submit', 'テンポを変更して投稿'),
              ),
              onPressed: () => Scrollable.ensureVisible(
                tempoKey.currentContext!,
                alignment: .25,
                duration: const Duration(milliseconds: 240),
              ),
            ),
          ),
        if (qualityErrors.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(
              qualityErrors.join('\n'),
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: Color(0xff925026),
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(
              error!,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: orange,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        Wrap(
          alignment: WrapAlignment.center,
          runSpacing: 12,
          spacing: 10,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Chunky(
              icon: Icons.save_alt_rounded,
              label: t('保存到本机', '儲存至本機', 'Save locally', '端末に保存'),
              height: 46,
              fontSize: 14,
              onPressed: busy ? null : () => finish('save'),
            ),
            Chunky(
              icon: Icons.cloud_upload_outlined,
              label: tiles && revision
                  ? t('保存修改', '儲存修改', 'Save changes', '変更を保存')
                  : t('提交审核', '提交審核', 'Submit', '投稿'),
              height: 46,
              fontSize: 14,
              tone: Tone.white,
              onPressed: busy || tempoError != null || qualityErrors.isNotEmpty
                  ? null
                  : () => finish('submit'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 8,
          children: [
            TextButton(
              onPressed: busy ? null : () => finish('copy'),
              child: Text(t('复制 JSON', '複製 JSON', 'Copy JSON', 'JSON コピー')),
            ),
            TextButton(
              onPressed: busy || sheet.text.isEmpty ? null : clear,
              child: Text(t('清空谱面', '清空譜面', 'Clear score', '楽譜をクリア')),
            ),
          ],
        ),
        TextButton(
          onPressed: () => h.visit('$site/usage#rules'),
          child: Text.rich(
            TextSpan(
              text: t(
                '公开投稿可能被其他平台署名引用。 ',
                '公開投稿可能被其他平台署名引用。 ',
                'Others may share your score with credit. ',
                '他のサイトにクレジット付きで掲載されることがあります。 ',
              ),
              style: _fieldLabel,
              children: [
                TextSpan(
                  text: t('曲谱使用规范', '曲譜使用規範', 'Score usage guidelines', '楽譜の利用ルール'),
                  style: const TextStyle(decoration: TextDecoration.underline),
                ),
              ],
            ),
            textAlign: TextAlign.center,
          ),
        ),
      ], maxWidth: 896),
    );
  }
}
