part of '../main.dart';

extension _Performance on _RecorderPageState {
  Widget performancePage() {
    if (isWindowsPlatform) return windowsPerformancePage();
    final song = current;
    final step = !enabled
        ? 0
        : floating
        ? 2
        : 1;
    // 内容不多，一次性构建，横屏时下方的按钮也能直接定位。
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          heading(t('游戏内自动演奏', '遊戲內自動演奏', 'In-game auto-play', 'ゲーム内自動演奏'), [
            IconButton(
              onPressed: guide,
              tooltip: t('自动演奏指南', '自動演奏指南', 'Auto-play guide', '自動演奏ガイド'),
              icon: const Icon(Icons.help_outline_rounded),
            ),
          ]),
          const SizedBox(height: 18),
          cushion(
            color: const Color(0xffffe9ea),
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.warning_amber_rounded,
                  size: 20,
                  color: Color(0xffb8324f),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    t(
                      '自动演奏可能违反游戏规则，导致封号。',
                      '自動演奏可能違反遊戲規則，導致停權。',
                      'Auto-play may lead to an account ban.',
                      '自動演奏はゲームの規約に違反し、アカウントが停止されるおそれがあります。',
                    ),
                    style: const TextStyle(
                      color: Color(0xffa02a45),
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
          ),
          sectionTitle(t('三步开始', '三步開始', 'Three steps', '3 ステップ'), mint),
          cushion(
            padding: const EdgeInsets.fromLTRB(16, 18, 16, 8),
            Column(
              children: [
                stepRow(
                  0,
                  step,
                  t('开启无障碍服务', '開啟無障礙服務', 'Turn on accessibility', 'ユーザー補助をオン'),
                  enabled
                      ? t(
                          '服务已开启。切换应用时，请勿从最近任务中划掉布谷小调。',
                          '服務已開啟。切換應用時，請勿從最近任務中劃掉布穀小調。',
                          'Service connected. Keep Bugu Tunes in Recents when switching apps.',
                          '接続済み。アプリを切り替える際は履歴からブグメロディを消さないでください。',
                        )
                      : t(
                          '用于检查游戏窗口并模拟按键，不读取文字、不截屏。',
                          '用於檢查遊戲視窗並模擬按鍵，不讀取文字、不截圖。',
                          'Used to check the game window and send taps. No text is read or captured.',
                          '画面確認とタップ送信に使います。テキストの読み取りや撮影はしません。',
                        ),
                  enabled
                      ? null
                      : Wrap(
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 6,
                          children: [
                            Chunky(
                              height: 42,
                              fontSize: 14,
                              label: t('无障碍设置', '無障礙設定', 'Accessibility', 'ユーザー補助'),
                              onPressed: toggle,
                            ),
                            TextButton(
                              onPressed: guide,
                              child: Text(
                                t('查看设置图解', '檢視設定圖解', 'View setup guide', '図解で設定方法を見る'),
                              ),
                            ),
                          ],
                        ),
                ),
                stepRow(
                  1,
                  step,
                  t('打开游戏上的悬浮球', '開啟遊戲上的懸浮球', 'Show the floating ball', 'フローティングボールを表示'),
                  t(
                    '悬浮球会显示在游戏上方，用来选曲、校准和播放。',
                    '懸浮球會顯示在遊戲上方，用來選曲、校正和播放。',
                    'The ball floats over the game to pick songs, align keys and play.',
                    'ゲームの上に表示され、選曲・調整・再生を行います。',
                  ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Chunky(
                      height: 42,
                      fontSize: 14,
                      tone: floating ? Tone.white : Tone.peach,
                      label: floating
                          ? t('关闭悬浮球', '關閉懸浮球', 'Close ball', 'ボールを閉じる')
                          : t('开启悬浮球', '開啟懸浮球', 'Show ball', 'ボールを表示'),
                      onPressed: floating || (enabled && song != null)
                          ? toggle
                          : null,
                    ),
                  ),
                ),
                stepRow(
                  2,
                  step,
                  t('进游戏校准，然后播放', '進遊戲校正，然後播放', 'Align in game, then play', 'ゲームで調整して再生'),
                  t(
                    '横屏打开$target，点悬浮球里的「校准」对齐琴键，再点播放。',
                    '以橫向模式開啟$target，點懸浮球裡的「校正」對齊琴鍵，再點播放。',
                    'Open $target in landscape, tap Align on the ball to match the keys, then play.',
                    '横向きで$targetを開き、ボールの「調整」でキーを合わせてから再生します。',
                  ),
                  null,
                  last: true,
                ),
              ],
            ),
          ),
          sectionTitle(t('当前曲目', '目前曲目', 'Now selected', '選択中の曲'), peach),
          cushion(
            padding: const EdgeInsets.fromLTRB(18, 16, 18, 18),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  song?.title ?? t('尚未选曲', '尚未選曲', 'No song selected', '曲がありません'),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 24,
                    height: 1.2,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                if (song != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    [
                      instrumentName(song.instrument),
                      '${player['bpm']} BPM',
                      t(
                        '从第 ${player['bar'] + 1} 小节',
                        '從第 ${player['bar'] + 1} 小節',
                        'From bar ${player['bar'] + 1}',
                        '${player['bar'] + 1} 小節から',
                      ),
                      if (player['repeat'] == true) t('循环', '循環', 'Repeat', 'リピート'),
                    ].join(' · '),
                    style: const TextStyle(
                      color: softInk,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                Row(
                  spacing: 10,
                  children: [
                    Expanded(
                      child: Chunky(
                        tone: Tone.white,
                        height: 44,
                        fontSize: 14,
                        icon: Icons.queue_music_rounded,
                        label: t('换一首', '換一首', 'Change song', '曲を変更'),
                        onPressed: current == null ? null : chooseSong,
                      ),
                    ),
                    Expanded(
                      child: Chunky(
                        tone: Tone.white,
                        height: 44,
                        fontSize: 14,
                        icon: Icons.tune_rounded,
                        label: t('演奏设置', '演奏設定', 'Auto-play settings', '自動演奏の設定'),
                        onPressed: song == null
                            ? null
                            : () => sheetOptions(song),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// 引导中的一步：左侧圆点表示完成、进行中或未开始，竖线连到下一步。
  Widget stepRow(
    int index,
    int current,
    String title,
    String body,
    Widget? action, {
    bool last = false,
  }) {
    final done = index < current;
    final active = index == current;
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Column(
            children: [
              Container(
                width: 30,
                height: 30,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: done
                      ? mint
                      : active
                      ? peach
                      : const Color(0xfff1e6ea),
                ),
                child: done
                    ? const Icon(
                        Icons.check_rounded,
                        color: Colors.white,
                        size: 19,
                      )
                    : Text(
                        '${index + 1}',
                        style: TextStyle(
                          fontWeight: FontWeight.w900,
                          color: active ? Colors.white : softInk,
                        ),
                      ),
              ),
              if (!last)
                Expanded(
                  child: Container(
                    width: 2,
                    margin: const EdgeInsets.symmetric(vertical: 4),
                    color: done ? mint : const Color(0xfff1e6ea),
                  ),
                ),
            ],
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.only(bottom: 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(
                      title,
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w900,
                        color: active || done ? ink : softInk,
                      ),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    body,
                    style: const TextStyle(
                      fontSize: 13,
                      height: 1.5,
                      color: softInk,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  if (action != null) ...[const SizedBox(height: 10), action],
                ],
              ),
            ),
          ),
        ],
      ),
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
          final list = searchSongs(
            songs.where((s) => s.instrument != Instrument.musicTiles),
            query,
          );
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
                    prefixIcon: const Icon(Icons.search_rounded),
                    hintText: t('搜索曲目', '搜尋曲目', 'Find a song', '曲を検索'),
                  ),
                ),
                const SizedBox(height: 12),
                Flexible(
                  child: ListView.builder(
                    itemCount: list.length,
                    itemBuilder: (_, i) => songTile(
                      list[i],
                      first: i == 0,
                      last: i == list.length - 1,
                      actionIcon: player['song'] == list[i].id
                          ? const Padding(
                              padding: EdgeInsets.all(12),
                              child: Icon(
                                Icons.check_circle_rounded,
                                color: mint,
                              ),
                            )
                          : const SizedBox(width: 12),
                      tap: () {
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
    const label = TextStyle(fontWeight: FontWeight.w900, fontSize: 15);
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(22, 0, 22, 16),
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
                const SizedBox(height: 18),
                Row(
                  children: [
                    Text('$bpm BPM', style: label),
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
                      child: Text(t('原速', '原速', 'Reset', '原速')),
                    ),
                  ],
                ),
                Row(
                  children: [
                    Text(
                      t('第 ${bar + 1} 小节', '第 ${bar + 1} 小節', 'Bar ${bar + 1}', '${bar + 1} 小節'),
                      style: label,
                    ),
                    Expanded(
                      child: Slider(
                        value: bar.toDouble(),
                        min: 0,
                        max: (song.bars.length - 1).toDouble(),
                        onChanged: (v) => update(() => bar = v.round()),
                      ),
                    ),
                    Text(
                      '/ ${song.bars.length}',
                      style: const TextStyle(
                        color: softInk,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(t('单曲循环', '單曲循環', 'Repeat song', '1曲リピート')),
                  value: repeat,
                  onChanged: (value) => update(() => repeat = value),
                ),
                const SizedBox(height: 12),
                Chunky(
                  label: t('选用此曲', '選用此曲', 'Use this song', 'この曲を選択'),
                  onPressed: () {
                    Navigator.pop(ctx);
                    select(song, speed: bpm, bar: bar, repeat: repeat);
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
