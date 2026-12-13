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
    final local = songs.where((s) => s.local);
    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        heading(t('创作', 'Create', '作成'), [
          IconButton(
            onPressed: instrumentGuide,
            icon: const Icon(Icons.help_outline),
          ),
        ]),
        const SizedBox(height: 20),
        FilledButton.icon(
          onPressed: () => edit(),
          icon: const Icon(Icons.edit_note_rounded),
          label: Text(t('自己写谱', 'Write a score', '楽譜を作る')),
        ),
        const SizedBox(height: 12),
        panel([
          rowLink(
            Icons.auto_awesome_rounded,
            t('AI 导入', 'AI import', 'AI 読み込み'),
            importSong,
            hint: t(
              '复制提示词，粘贴谱面 JSON',
              'Copy a prompt and paste score JSON',
              'プロンプトをコピーし JSON を貼り付け',
            ),
          ),
        ]),
        const SizedBox(height: 28),
        Text(
          t('本机谱面', 'Local scores', '端末の楽譜'),
          style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 12),
        if (local.isEmpty)
          Text(
            t('写好的谱面会保存在这里。', 'Saved scores appear here.', '保存した楽譜がここに表示されます。'),
            style: const TextStyle(color: softInk),
          ),
        for (final s in local)
          songTile(
            s,
            tap: () => edit(initial: s.payload, localId: s.id),
            actionIcon: localMenu(s),
          ),
      ],
    );
  }

  Future<void> importSong() async {
    String input = '';
    String? error;
    bool copied = false;
    await showPanel(t('AI 导入', 'AI import', 'AI 読み込み'), [
      Text(
        t(
          '将提示词和曲名发给 AI，再把返回的 JSON 粘贴到下方。',
          'Send the prompt and song title to your AI, then paste the returned JSON.',
          'AI にプロンプトと曲名を送り、返された JSON を貼り付けます。',
        ),
      ),
      StatefulBuilder(
        builder: (ctx, update) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextButton.icon(
              onPressed: () async {
                final prompts = jsonDecode(
                  await rootBundle.loadString('assets/import-prompts.json'),
                );
                await Clipboard.setData(
                  ClipboardData(text: prompts[api.locale]),
                );
                if (ctx.mounted) update(() => copied = true);
              },
              icon: const Icon(Icons.copy_rounded),
              label: Text(
                copied
                    ? t('已复制', 'Copied', 'コピー済み')
                    : t('复制提示词', 'Copy prompt', 'プロンプトをコピー'),
              ),
            ),
            TextField(
              minLines: 5,
              maxLines: 9,
              onChanged: (v) => input = v,
              decoration: InputDecoration(
                hintText: '{"title":"Do Re Mi","bpm":90,"sheet":"1 2 3 -"}',
                errorText: error,
                errorMaxLines: 3,
              ),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () {
                try {
                  final song = Song(parseImport(input, DateTime.now()));
                  Navigator.pop(ctx);
                  edit(initial: song.payload);
                } on FormatException catch (e) {
                  update(
                    () => error =
                        '${t('请检查 JSON', 'Check your JSON', 'JSON を確認してください')} · ${e.message}',
                  );
                }
              },
              child: Text(t('预览与编辑', 'Preview & edit', 'プレビューと編集')),
            ),
          ],
        ),
      ),
    ]);
  }
}
