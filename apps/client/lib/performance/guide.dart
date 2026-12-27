part of '../main.dart';

extension _PlaybackGuide on _RecorderPageState {
  Future<void> guide() {
    var expandedSection = 0;
    final topics = [
      (
        Icons.accessibility_new_rounded,
        t('开启无障碍服务', '開啟無障礙服務', 'Enable accessibility', 'ユーザー補助をオンにする'),
      ),
      (Icons.piano_rounded, t('校准与演奏', '校正與演奏', 'Align and play', '調整と演奏')),
      (
        Icons.help_outline,
        t('服务经常断开？', '服務經常中斷？', 'Service keeps disconnecting?', '接続がよく切れる場合'),
      ),
    ];
    return Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (page) => Scaffold(
          appBar: AppBar(
            title: Text(t('自动演奏指南', '自動演奏指南', 'Auto-play guide', '自動演奏ガイド')),
          ),
          body: SafeArea(
            child: Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 600),
                child: StatefulBuilder(
                  builder: (context, update) => SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                    child: Column(
                      children: [
                        for (var i = 0; i < topics.length; i++) ...[
                          panel([
                            ListTile(
                              leading: Icon(topics[i].$1, color: orange),
                              title: Text(
                                topics[i].$2,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              trailing: Icon(
                                expandedSection == i
                                    ? Icons.expand_less
                                    : Icons.expand_more,
                              ),
                              onTap: () => update(
                                () => expandedSection = expandedSection == i
                                    ? -1
                                    : i,
                              ),
                            ),
                            if (expandedSection == i) ...[
                              if (i == 0)
                                tutorialVideo(
                                  'accessibility',
                                  t('设置演示', '設定示範', 'Setup video', '設定動画'),
                                  '0:08',
                                ),
                              if (i == 1)
                                tutorialVideo(
                                  'panel',
                                  t('悬浮球演示', '懸浮球示範', 'Floating ball video', '操作動画'),
                                  '0:30',
                                ),
                              Padding(
                                padding: const EdgeInsets.fromLTRB(
                                  16,
                                  0,
                                  16,
                                  18,
                                ),
                                child: i == 0
                                    ? accessibilitySteps(page)
                                    : playbackTips(i),
                              ),
                            ],
                          ]),
                          const SizedBox(height: 12),
                        ],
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

  Widget tutorialVideo(String clip, String title, String duration) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
      child: AspectRatio(
        aspectRatio: 720 / 324,
        child: Material(
          borderRadius: BorderRadius.circular(16),
          clipBehavior: Clip.antiAlias,
          child: Ink.image(
            image: AssetImage('assets/tutorial/$clip.webp'),
            fit: BoxFit.contain,
            child: InkWell(
              onTap: () => controls.invokeMethod<void>('${clip}Video'),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  const DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          Color(0x12000000),
                          Color(0x12000000),
                          Color(0xc0000000),
                        ],
                        stops: [0, .55, 1],
                      ),
                    ),
                  ),
                  const Center(
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: Color(0xb34b3a55),
                        shape: BoxShape.circle,
                        border: Border.fromBorderSide(
                          BorderSide(color: Colors.white, width: 2),
                        ),
                      ),
                      child: Padding(
                        padding: EdgeInsets.all(7),
                        child: Icon(
                          Icons.play_arrow_rounded,
                          size: 34,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    bottom: 9,
                    left: 14,
                    child: Text(
                      '$title · $duration',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget accessibilitySteps(BuildContext page) {
    final steps = [
      t(
        '在无障碍设置里找「已下载的应用」，有些手机叫「已安装的服务」。',
        '在無障礙設定裡找「已下載的應用程式」，有些手機叫「已安裝的服務」。',
        'In Accessibility, find Downloaded apps or Installed services.',
        'ユーザー補助で「ダウンロードしたアプリ」または「インストール済みのサービス」を探します。',
      ),
      t(
        '在列表里点「布谷小调」。',
        '在清單裡點「布穀小調」。',
        'Select Bugu Tunes from the list.',
        '一覧から「ブグメロディ」を選びます。',
      ),
      t(
        '打开服务开关，阅读系统提示，同意后再允许。',
        '開啟服務開關，閱讀系統提示，同意後再允許。',
        'Turn on the service. Read the system prompt and allow access only if you agree.',
        'サービスをオンにし、説明を読んで同意する場合のみ許可します。',
      ),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          t(
            '仅自动演奏需要此服务，用于检查目标窗口并模拟按键。',
            '僅自動演奏需要此服務，用於檢查目標視窗並模擬按鍵。',
            'Only auto-play uses this service to check the target window and simulate taps.',
            '自動演奏で対象画面の確認とタップの送信に使います。',
          ),
        ),
        const SizedBox(height: 6),
        Text(
          t(
            '以下为示意图，菜单名称因机型而异。',
            '以下為示意圖，選單名稱因機型而異。',
            'These are examples. Menus vary by device.',
            '図は一例です。項目名は機種によって異なります。',
          ),
          style: const TextStyle(color: softInk, fontSize: 13),
        ),
        for (var i = 0; i < steps.length; i++) ...[
          const SizedBox(height: 18),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                radius: 12,
                backgroundColor: peach,
                foregroundColor: Colors.white,
                child: Text(
                  '${i + 1}',
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  steps[i],
                  style: const TextStyle(
                    height: 1.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          _settingsIllustration(i),
        ],
        const SizedBox(height: 16),
        Text(
          t(
            '回到「自动演奏」，看到「服务已开启」就设置好了。开启服务不会自动播放。',
            '回到「自動演奏」，看到「服務已開啟」就設定好了。開啟服務不會自動播放。',
            'Back in Auto-play, look for “Service connected”. Playback won’t start automatically.',
            '「自動演奏」に戻り「サービス接続済み」と表示されたら完了です。演奏は自動では始まりません。',
          ),
        ),
        const SizedBox(height: 14),
        FilledButton(
          onPressed: () {
            Navigator.pop(page);
            controls.invokeMethod<void>('settings');
          },
          child: Text(t('打开无障碍设置', '開啟無障礙設定', 'Open Accessibility', 'ユーザー補助を開く')),
        ),
      ],
    );
  }

  Widget playbackTips(int topic) {
    final items = topic == 1
        ? [
            (
              Icons.warning_amber_rounded,
              t(
                '自动演奏可能违反游戏规则，导致封号。',
                '自動演奏可能違反遊戲規則，導致停權。',
                'Auto-play may lead to an account ban.',
                '自動演奏はアカウント停止につながるおそれがあります。',
              ),
            ),
            (
              Icons.music_note_rounded,
              t(
                '在「自动演奏」选曲，点 BPM 调速或设置循环，再开启悬浮球。',
                '在「自動演奏」選曲，點 BPM 調速或設定循環，再開啟懸浮球。',
                'Choose a song in Auto-play. Tap BPM for tempo or repeat, then show the floating ball.',
                '「自動演奏」で選曲し、BPM でテンポやリピートを設定してボールを表示します。',
              ),
            ),
            (
              Icons.touch_app_outlined,
              t(
                '横屏打开$target，点悬浮球里的「校准」。先对齐第 1 和第 7 键，再微调中间的键并保存。',
                '以橫向模式開啟$target，點懸浮球裡的「校正」。先對齊第 1 和第 7 鍵，再微調中間的鍵並儲存。',
                'Open $target in landscape. Tap the ball, then Align. Position keys 1 and 7 first, adjust the middle keys and save.',
                '横向きで$targetを開き、ボールから「調整」を選択。1 と 7 を合わせてから中央のキーを調整し保存します。',
              ),
            ),
            (
              Icons.tune_rounded,
              t(
                '点曲名换歌，点「⋯」调整速度、起始小节或重新校准。',
                '點曲名換歌，點「⋯」調整速度、起始小節或重新校正。',
                'Tap the title to change songs or ⋯ for tempo, start bar and alignment.',
                '曲名で選曲、「⋯」でテンポ・開始小節の設定や再調整ができます。',
              ),
            ),
            (
              Icons.play_circle_outline,
              t(
                '点播放后倒数 3 秒开始。切出会暂停，回来后手动继续。锁屏会停止。',
                '點播放後倒數 3 秒開始。切出會暫停，回來後手動繼續。鎖屏會停止。',
                'Play starts after 3 seconds. Switching apps pauses playback. Resume manually. Locking the screen stops playback.',
                '再生は3秒後に開始。画面切替で一時停止し、手動で再開します。ロックで停止します。',
              ),
            ),
          ]
        : [
            (
              Icons.layers_outlined,
              t(
                '切换应用时别划掉布谷小调。只想隐藏悬浮球，在面板点关闭即可。',
                '切換應用時別劃掉布穀小調。只想隱藏懸浮球，在面板點關閉即可。',
                'Keep Bugu Tunes in Recents. To hide the ball, close it from the panel.',
                '履歴からブグメロディを消さず、ボールだけを隠すときはパネルから閉じます。',
              ),
            ),
            (
              Icons.lock_outline,
              t(
                '经常一键清理后台？可以在最近任务中锁定布谷小调。',
                '經常一鍵清理後台？可以在最近任務中鎖定布穀小調。',
                'If you use Clear all, try locking Bugu Tunes in Recents.',
                '履歴を一括消去する場合はブグメロディを履歴にロックします。',
              ),
            ),
            (
              Icons.battery_saver_outlined,
              t(
                '仍然断开时，可尝试允许自启动或将省电策略设为「无限制」。这可能增加耗电，找不到选项可以跳过。',
                '仍然斷開時，可嘗試允許自啟動或將省電策略設為「無限制」。這可能增加耗電，找不到選項可以跳過。',
                'If it still disconnects, try auto-start or unrestricted battery use if available. This may use more power.',
                '改善しない場合は自動起動の許可や電池の「制限なし」をお試しください。消費電力が増える場合があります。設定がない場合はスキップできます。',
              ),
            ),
            (
              Icons.accessibility_new_rounded,
              t(
                '系统开关已关闭时，按上方「开启无障碍服务」图解重新开启。',
                '系統開關已關閉時，按上方「開啟無障礙服務」圖解重新開啟。',
                'If the switch is off, follow Enable accessibility above to turn it back on.',
                'オフの場合は上の「ユーザー補助をオンにする」の手順で再度オンにします。',
              ),
            ),
          ];
    return Column(
      children: [
        for (final (icon, text) in items)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(icon, size: 21, color: softInk),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(text, style: const TextStyle(height: 1.5)),
                ),
              ],
            ),
          ),
      ],
    );
  }

  // 图中只展示系统菜单的关键区域，读屏使用上方对应的步骤说明。
  Widget _settingsIllustration(int step) {
    final menus = [
      t('无障碍', '無障礙', 'Accessibility', 'ユーザー補助'),
      t('已下载的应用', '已下載的應用程式', 'Downloaded apps', 'ダウンロードしたアプリ'),
      appName(context),
      t('使用服务', '使用服務', 'Use service', 'サービスを使用'),
    ];
    return ExcludeSemantics(
      child: Container(
        decoration: BoxDecoration(
          color: const Color(0xfff3f3f7),
          borderRadius: BorderRadius.circular(16),
        ),
        padding: const EdgeInsets.all(10),
        child: Column(
          children: [
            Row(
              children: [
                const Icon(Icons.arrow_back_rounded, size: 16, color: softInk),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    menus[step],
                    style: const TextStyle(fontSize: 13, color: softInk),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
              decoration: BoxDecoration(
                color: Colors.white,
                border: Border.all(color: const Color(0xfff28b43), width: 2),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  if (step != 2) ...[
                    if (step == 0)
                      Container(
                        decoration: BoxDecoration(
                          color: const Color(0xffe4ecff),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        padding: const EdgeInsets.all(4),
                        child: const Icon(
                          Icons.accessibility_new_rounded,
                          color: Color(0xff476acf),
                          size: 19,
                        ),
                      )
                    else
                      ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: Image.asset(
                          'assets/yuno.webp',
                          width: 27,
                          height: 27,
                        ),
                      ),
                    const SizedBox(width: 8),
                  ],
                  Expanded(
                    child: Text(
                      menus[step + 1],
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  if (step == 2)
                    Container(
                      width: 42,
                      height: 25,
                      padding: const EdgeInsets.all(3),
                      alignment: Alignment.centerRight,
                      decoration: const ShapeDecoration(
                        shape: StadiumBorder(),
                        color: Color(0xff3979eb),
                      ),
                      child: const CircleAvatar(
                        radius: 9.5,
                        backgroundColor: Colors.white,
                      ),
                    )
                  else ...[
                    if (step == 1)
                      Text(
                        t('关闭', '關閉', 'Off', 'オフ'),
                        style: const TextStyle(fontSize: 12, color: softInk),
                      ),
                    const Icon(
                      Icons.chevron_right_rounded,
                      size: 21,
                      color: softInk,
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
