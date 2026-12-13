part of '../main.dart';

extension _Performance on _RecorderPageState {
  Widget performancePage() {
    final song = current;
    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        heading(t('游戏内自动演奏', 'In-game auto-play', 'ゲーム内自動演奏'), [
          IconButton(
            onPressed: guide,
            tooltip: t('自动演奏指南', 'Auto-play guide', '自動演奏ガイド'),
            icon: const Icon(Icons.help_outline),
          ),
        ]),
        const SizedBox(height: 12),
        panel([
          const SizedBox(height: 6),
          ListTile(
            title: Text(
              song?.title ?? t('尚未选曲', 'No song selected', '曲がありません'),
              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 21),
            ),
            trailing: TextButton(
              onPressed: songs.isEmpty ? null : chooseSong,
              child: Text(t('选曲', 'Choose', '選曲')),
            ),
            onTap: songs.isEmpty ? null : chooseSong,
          ),
          if (song != null)
            rowLink(
              Icons.tune_rounded,
              t('演奏设置', 'Auto-play settings', '自動演奏の設定'),
              () => sheetOptions(song),
              hint: [
                '${player['bpm']} BPM',
                t(
                  '第 ${player['bar'] + 1} 小节',
                  'Bar ${player['bar'] + 1}',
                  '${player['bar'] + 1} 小節',
                ),
                if (player['repeat'] == true) t('循环', 'Repeat', 'リピート'),
              ].join(' · '),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 0),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.warning_amber_rounded,
                  size: 20,
                  color: Color(0xffa44320),
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    t(
                      '自动演奏可能违反游戏规则，导致封号。',
                      'Auto-play may lead to an account ban.',
                      '自動演奏はゲームの規約に違反し、アカウントが停止されるおそれがあります。',
                    ),
                    style: const TextStyle(
                      color: Color(0xffa44320),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: FilledButton(
              onPressed: enabled && song == null && !floating ? null : toggle,
              child: Text(
                floating
                    ? t('关闭悬浮球', 'Close ball', 'ボールを閉じる')
                    : enabled
                    ? t('开启悬浮球', 'Show ball', 'ボールを表示')
                    : t('无障碍设置', 'Accessibility', 'ユーザー補助'),
              ),
            ),
          ),
        ]),
        const SizedBox(height: 16),
        panel([
          rowLink(
            enabled ? Icons.check_circle_outline : Icons.menu_book_rounded,
            enabled
                ? t('服务已开启', 'Service connected', 'サービス接続済み')
                : t('无障碍服务未连接', 'Service disconnected', '未接続'),
            guide,
            hint: enabled
                ? t(
                    '切换应用时，请勿从最近任务中划掉布谷琴谱。',
                    'Keep Bugu Tunes in Recents when switching apps.',
                    'アプリを切り替える際は履歴から布谷楽譜を消さないでください。',
                  )
                : t('查看设置图解', 'View setup guide', '図解で設定方法を見る'),
          ),
        ]),
      ],
    );
  }

  void chooseSong() {
    var query = '';
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) {
          final list = searchSongs(songs, query);
          return Padding(
            padding: EdgeInsets.fromLTRB(
              16,
              0,
              16,
              MediaQuery.viewInsetsOf(ctx).bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  onChanged: (v) => update(() => query = v),
                  decoration: InputDecoration(
                    prefixIcon: const Icon(Icons.search),
                    hintText: t('搜索曲目', 'Find a song', '曲を検索'),
                  ),
                ),
                Flexible(
                  child: ListView.builder(
                    itemCount: list.length,
                    itemBuilder: (_, i) => ListTile(
                      title: Text(list[i].title),
                      subtitle: Text(list[i].author),
                      onTap: () {
                        Navigator.pop(ctx);
                        select(list[i]);
                      },
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Future<void> sheetOptions(Song song) async {
    final selected = player['song'] == song.id;
    var bpm = selected ? player['bpm'] as int : song.bpm;
    var bar = selected ? player['bar'] as int : 0;
    var repeat = selected && player['repeat'] == true;
    final min = (song.bpm ~/ 2).clamp(1, song.bpm);
    final max = song.bpm + song.bpm ~/ 2;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(22, 20, 22, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  song.title,
                  style: const TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Text('$bpm BPM'),
                    Expanded(
                      child: Slider(
                        value: bpm.toDouble(),
                        min: min.toDouble(),
                        max: max.toDouble(),
                        onChanged: (v) => update(() => bpm = v.round()),
                      ),
                    ),
                    TextButton(
                      onPressed: () => update(() => bpm = song.bpm),
                      child: Text(t('原速', 'Reset', '原速')),
                    ),
                  ],
                ),
                Row(
                  children: [
                    Text(
                      t('第 ${bar + 1} 小节', 'Bar ${bar + 1}', '${bar + 1} 小節'),
                    ),
                    Expanded(
                      child: Slider(
                        value: bar.toDouble(),
                        min: 0,
                        max: (song.bars.length - 1).toDouble(),
                        onChanged: (v) => update(() => bar = v.round()),
                      ),
                    ),
                    Text('/ ${song.bars.length}'),
                  ],
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(t('单曲循环', 'Repeat song', '1曲リピート')),
                  value: repeat,
                  onChanged: (value) => update(() => repeat = value),
                ),
                const SizedBox(height: 8),
                FilledButton(
                  onPressed: () {
                    Navigator.pop(ctx);
                    select(song, speed: bpm, bar: bar, repeat: repeat);
                  },
                  child: Text(t('选用此曲', 'Use this song', 'この曲を選択')),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
