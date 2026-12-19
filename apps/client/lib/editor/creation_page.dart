part of '../main.dart';

extension _Creation on _RecorderPageState {
  Future<bool> edit({
    Map<String, dynamic>? initial,
    String? localId,
    String? revision,
  }) async {
    await audio.stop();
    if (!mounted) return false;
    return await page<bool>(_Editor(this, initial, localId, revision)) == true;
  }

  Widget localMenu(Song s) => PopupMenuButton<String>(
    onSelected: (v) {
      switch (v) {
        case 'edit':
          edit(initial: s.payload, localId: s.id);
        case 'delete':
          deleteSong(s);
        case 'share':
          controls.invokeMethod<void>('share', jsonEncode(s.payload));
          if (isWindowsPlatform) {
            notice(t('已复制谱面 JSON', 'Score JSON copied', '楽譜 JSON をコピーしました'));
          }
      }
    },
    itemBuilder: (_) => [
      PopupMenuItem(
        value: 'edit',
        child: Text(t('编辑与投稿', 'Edit & submit', '編集・投稿')),
      ),
      PopupMenuItem(
        value: 'share',
        child: Text(t('分享 JSON', 'Share JSON', 'JSON 共有')),
      ),
      PopupMenuItem(value: 'delete', child: Text(t('删除', 'Delete', '削除'))),
    ],
  );
  Widget creationPage() {
    final local = songs.where((s) => s.local).toList();
    Widget entry({
      required String title,
      required String body,
      required IconData icon,
      required Color color,
      required Color edge,
      required VoidCallback onTap,
    }) => Expanded(
      child: Container(
        decoration: BoxDecoration(
          color: color,
          borderRadius: BorderRadius.circular(26),
          boxShadow: [BoxShadow(color: edge, offset: const Offset(0, 5))],
        ),
        child: Material(
          type: MaterialType.transparency,
          borderRadius: BorderRadius.circular(26),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 14, 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    decoration: const BoxDecoration(
                      color: Color(0x40ffffff),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(icon, color: Colors.white, size: 24),
                  ),
                  const SizedBox(height: 22),
                  Text(
                    title,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 18,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    body,
                    style: const TextStyle(
                      color: Color(0xebffffff),
                      fontSize: 12,
                      height: 1.4,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 20),
      children: [
        heading(t('创作', 'Create', '作成'), [
          IconButton(
            tooltip: t('弹奏指南', 'Guide', 'ガイド'),
            onPressed: instrumentGuide,
            icon: const Icon(Icons.help_outline_rounded),
          ),
        ]),
        const SizedBox(height: 18),
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 12,
            children: [
              entry(
                title: t('自己写谱', 'Write a score', '楽譜を作る'),
                body: t(
                  '点琴键写简谱，边写边听',
                  'Tap keys to write and listen as you go',
                  '鍵盤をタップして書き、すぐ試聴',
                ),
                icon: Icons.edit_rounded,
                color: peach,
                edge: peachDeep,
                onTap: () => edit(),
              ),
              entry(
                title: t('AI 导入', 'AI import', 'AI 読み込み'),
                body: t(
                  '让任意 AI 写谱，粘贴回来',
                  'Let any AI write it, then paste it here',
                  '好きな AI に書いてもらい貼り付け',
                ),
                icon: Icons.auto_awesome_rounded,
                color: const Color(0xff9b8cf0),
                edge: const Color(0xff7a69d6),
                onTap: importSong,
              ),
            ],
          ),
        ),
        sectionTitle(t('本机谱面', 'Local scores', '端末の楽譜'), sunny),
        if (local.isEmpty)
          cushion(
            padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 20),
            Column(
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 6,
                  children: [
                    for (final color in noteColors.take(4))
                      Container(
                        width: 14,
                        height: 14,
                        decoration: BoxDecoration(
                          color: color.withValues(alpha: .6),
                          shape: BoxShape.circle,
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  t(
                    '写好的谱面会保存在这里。',
                    'Saved scores appear here.',
                    '保存した楽譜がここに表示されます。',
                  ),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: softInk,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
        for (var i = 0; i < local.length; i++)
          songTile(
            local[i],
            first: i == 0,
            last: i == local.length - 1,
            tap: () => edit(initial: local[i].payload, localId: local[i].id),
            actionIcon: localMenu(local[i]),
          ),
      ],
    );
  }

  /// AI 导入：与网站 /import 一样先展示完整提示词，再粘贴 AI 回复的 JSON。
  Future<void> importSong() async {
    final recorderPrompt =
        (jsonDecode(await rootBundle.loadString('assets/import-prompts.json'))
                as Map<String, dynamic>)[api.locale]
            as String;
    if (!mounted) return;
    String input = '';
    var guitar = false;
    final guitarInstructions = t(
      '请把我指定的歌曲改编为吉他和弦伴奏，只输出一个 JSON 对象。每拍用空格分隔，| 分小节，- 让和弦自然延续，0 休止，[AS] 在一拍内依次拨两个和弦。谱面只用按键字母，不能直接写和弦名。',
      'Arrange my song for guitar accompaniment. Output one JSON object only. Separate beats with spaces and bars with |. Use - to let a chord ring, 0 to rest and [AS] for two successive strums in one beat. Write key letters only, never chord names.',
      '指定曲をギター伴奏に編曲し、JSON オブジェクトのみを出力してください。空白は拍、| は小節、- は余韻、0 は休符、[AS] は1拍で順に2回弾きます。コード名ではなくキーの英字を使ってください。',
    );
    final guitarPrompt =
        '$guitarInstructions\nA=C S=Dm D=Em F=F J=G K=Am L=G7\n{"title":"…","instrument":"guitar","bpm":100,"sheet":"A - J - | K - F -"}';
    String? error;
    bool copied = false;
    Widget step(int n, String title, String hint, List<Widget> children) =>
        cushion(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 18),
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Container(
                    width: 26,
                    height: 26,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(
                      color: peach,
                      shape: BoxShape.circle,
                    ),
                    child: Text(
                      '$n',
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      title,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                hint,
                style: const TextStyle(
                  color: softInk,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 12),
              ...children,
            ],
          ),
        );
    await page<void>(
      StatefulBuilder(
        builder: (ctx, update) => Backdrop(
          child: Scaffold(
            backgroundColor: Colors.transparent,
            appBar: AppBar(),
            body: SafeArea(
              top: false,
              child: Align(
                alignment: Alignment.topCenter,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 720),
                  child: ListView(
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    children: [
                      heading(t('AI 导入', 'AI import', 'AI 読み込み')),
                      const SizedBox(height: 12),
                      _SheetSwitch(
                        labels: Instrument.values.map(instrumentName).toList(),
                        second: guitar,
                        onChanged: (next) => update(() {
                          guitar = next;
                          copied = false;
                        }),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(4, 6, 4, 18),
                        child: Text(
                          t(
                            '让任意 AI 把想弹的歌改编成琴谱 JSON，粘贴回来就能试听和编辑。',
                            'Ask any AI to arrange a song as score JSON, then paste it back to preview and edit.',
                            '好きな AI に曲を楽譜 JSON にしてもらい、貼り付けて試聴・編集できます。',
                          ),
                          style: const TextStyle(
                            color: softInk,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      step(
                        1,
                        t('发给 AI', 'Send to an AI', 'AI に送る'),
                        t(
                          '复制下面的提示词发给任意 AI，再告诉它想弹的歌名。',
                          'Copy this prompt to any AI, then tell it the song you want.',
                          '下のプロンプトを AI に送り、弾きたい曲名を伝えます。',
                        ),
                        [
                          Container(
                            constraints: const BoxConstraints(maxHeight: 260),
                            decoration: BoxDecoration(
                              color: cream,
                              borderRadius: BorderRadius.circular(16),
                            ),
                            child: SingleChildScrollView(
                              padding: const EdgeInsets.all(12),
                              child: SelectableText(
                                guitar ? guitarPrompt : recorderPrompt,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  height: 1.55,
                                  color: Color(0xbf4b3a55),
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: 14),
                          Align(
                            alignment: Alignment.centerLeft,
                            child: Chunky(
                              tone: copied ? Tone.white : Tone.peach,
                              height: 44,
                              fontSize: 15,
                              icon: copied
                                  ? Icons.check_rounded
                                  : Icons.copy_rounded,
                              label: copied
                                  ? t('已复制', 'Copied', 'コピー済み')
                                  : t('复制提示词', 'Copy prompt', 'プロンプトをコピー'),
                              onPressed: () async {
                                await Clipboard.setData(
                                  ClipboardData(
                                    text: guitar
                                        ? guitarPrompt
                                        : recorderPrompt,
                                  ),
                                );
                                update(() => copied = true);
                              },
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      step(
                        2,
                        t('粘贴回复', 'Paste the reply', '返信を貼り付け'),
                        t(
                          '把 AI 回复的 JSON 整段粘贴到这里。',
                          'Paste the whole JSON the AI replied with.',
                          'AI が返した JSON をそのまま貼り付けます。',
                        ),
                        [
                          TextField(
                            minLines: 6,
                            maxLines: 12,
                            autocorrect: false,
                            onChanged: (v) => update(() {
                              input = v;
                              error = null;
                            }),
                            style: const TextStyle(fontSize: 13, height: 1.4),
                            decoration: InputDecoration(
                              hintText: '{\n  "title": "…",\n  "sheet": "…"\n}',
                              errorText: error,
                              errorMaxLines: 3,
                            ),
                          ),
                          const SizedBox(height: 14),
                          Align(
                            alignment: Alignment.centerLeft,
                            child: Chunky(
                              height: 44,
                              fontSize: 15,
                              label: t('预览与编辑', 'Preview & edit', 'プレビューと編集'),
                              onPressed: input.trim().isEmpty
                                  ? null
                                  : () {
                                      try {
                                        final song = Song(
                                          parseImport(input, DateTime.now()),
                                        );
                                        Navigator.pop(ctx);
                                        edit(initial: song.payload);
                                      } on FormatException catch (e) {
                                        update(
                                          () => error =
                                              '${t('请检查 JSON', 'Check your JSON', 'JSON を確認してください')} · ${e.message}',
                                        );
                                      }
                                    },
                            ),
                          ),
                        ],
                      ),
                    ],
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
