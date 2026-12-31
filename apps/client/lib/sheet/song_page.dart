part of '../main.dart';

enum PlayerMode { preview, wait, rhythm, sheet }

class _SongPage extends StatefulWidget {
  const _SongPage({required this.home, required this.song});
  final _RecorderPageState home;
  final Song song;
  @override
  State<_SongPage> createState() => _SongPageState();
}

mixin _FullscreenSheet<T extends StatefulWidget>
    on State<T>, TickerProvider, WidgetsBindingObserver {
  late final fade = AnimationController(
    vsync: this,
    value: 1,
    // 即使系统关闭动画，也保留遮住转屏重排的短淡化。
    animationBehavior: AnimationBehavior.preserve,
    duration: const Duration(milliseconds: 160),
    reverseDuration: const Duration(milliseconds: 105),
  );
  Timer? layoutSettled;
  late bool wasLandscape;
  bool switching = false;

  bool fullscreen = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    layoutSettled?.cancel();
    fade.dispose();
    if (fullscreen && !isDesktopPlatform) restoreOrientation();
    super.dispose();
  }

  void restoreOrientation() {
    SystemChrome.setPreferredOrientations([]);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  }

  @override
  void didChangeMetrics() {
    if (layoutSettled != null) revealAfterLayout();
  }

  // 旋转、刘海区域和系统栏可能分帧更新。最后一次变化稳定后再显示内容。
  void revealAfterLayout() {
    layoutSettled?.cancel();
    final size = View.of(context).physicalSize;
    // 同方向的系统栏变化可能早于实际旋转。已换轴时只需等最后的边距更新。
    final rotated = (size.width > size.height) != wasLandscape;
    final settle = Duration(milliseconds: rotated ? 110 : 360);
    layoutSettled = Timer(settle, () async {
      layoutSettled = null;
      await fade.forward();
      setState(() => switching = false);
    });
  }

  Future<void> changeFullscreen(bool next) async {
    final animate = defaultTargetPlatform == TargetPlatform.android;
    if (animate) {
      layoutSettled?.cancel();
      layoutSettled = null;
      final size = View.of(context).physicalSize;
      wasLandscape = size.width > size.height;
      setState(() => switching = true);
      await fade.reverse();
    }
    setState(() => fullscreen = next);
    if (isDesktopPlatform) return;
    if (next) {
      SystemChrome.setPreferredOrientations([
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]);
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    } else {
      restoreOrientation();
    }
    if (animate) revealAfterLayout();
  }

  void enterFullscreen() {
    ModalRoute.of(context)!.addLocalHistoryEntry(
      LocalHistoryEntry(onRemove: () => changeFullscreen(false)),
    );
    changeFullscreen(true);
  }

  Widget sheetPage(Widget child) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: SystemUiOverlayStyle.dark.copyWith(
      statusBarColor: Colors.transparent,
    ),
    child: CustomPaint(
      painter: _PageBackground(fullscreen),
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
          minimum: EdgeInsets.symmetric(horizontal: fullscreen ? 8 : 0),
          child: IgnorePointer(
            ignoring: switching,
            child: FadeTransition(
              opacity: fade.drive(CurveTween(curve: Curves.easeInOut)),
              child: TickerMode(
                enabled: !switching,
                child: DefaultTextStyle.merge(
                  style: const TextStyle(
                    color: ink,
                    fontSize: 14,
                    height: 20 / 14,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0,
                  ),
                  child: child,
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class _SongPageState extends State<_SongPage>
    with
        SingleTickerProviderStateMixin,
        WidgetsBindingObserver,
        _FullscreenSheet<_SongPage> {
  Timer? copied;
  final preview = GlobalKey<_PreviewState>();
  PlayerMode mode = PlayerMode.preview;
  _RecorderPageState get home => widget.home;
  Song? converted;
  TilePlan? recorderPlan;
  Song get song => converted ?? widget.song;

  Future<void> reportSong() async {
    final target = song;
    if (!await home.login() || !mounted) return;
    final t = home.t;
    final reasons = home.reportReasons;
    String? reason;
    var details = '';
    var sending = false;
    String? error;
    final sent = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => PopScope(
          canPop: !sending,
          child: AlertDialog(
            title: Text(t('反馈曲谱问题', '回報曲譜問題', 'Report a score issue', '楽譜の問題を報告')),
            scrollable: true,
            content: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(target.title, style: const TextStyle(color: softInk)),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 6,
                  children: [
                    for (final entry in reasons.entries)
                      ChoiceChip(
                        label: Text(entry.value),
                        selected: reason == entry.key,
                        onSelected: sending
                            ? null
                            : (_) => update(() => reason = entry.key),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  enabled: !sending,
                  maxLength: 200,
                  minLines: 2,
                  maxLines: 4,
                  decoration: InputDecoration(
                    hintText: t('补充说明（选填）', '補充說明（選填）', 'Details (optional)', '詳細（任意）'),
                  ),
                  onChanged: (value) => details = value.trim(),
                ),
                Text(
                  t(
                    '投稿人或维护者可查看反馈内容，请勿填写联系方式。',
                    '投稿者或維護者可查看回報內容，請勿填寫聯絡方式。',
                    'The contributor or maintainer can read your report. Leave out contact details.',
                    '投稿者または管理者が報告内容を確認できます。連絡先は入力しないでください。',
                  ),
                  style: _supportingText,
                ),
                if (error != null)
                  Text(error!, style: const TextStyle(color: danger)),
              ],
            ),
            actions: [
              TextButton(
                onPressed: sending ? null : () => Navigator.pop(ctx),
                child: Text(t('取消', '取消', 'Cancel', 'キャンセル')),
              ),
              FilledButton(
                onPressed: sending || reason == null
                    ? null
                    : () async {
                        update(() {
                          sending = true;
                          error = null;
                        });
                        try {
                          await home.api.request('POST', 'song-reports', {
                            'song_id': target.id,
                            'reason': reason,
                            if (details.isNotEmpty) 'description': details,
                          });
                          if (ctx.mounted) Navigator.pop(ctx, true);
                        } catch (e) {
                          if (ctx.mounted) {
                            update(() {
                              sending = false;
                              error = home.apiError(e);
                            });
                          }
                        }
                      },
                child: Text(
                  sending
                      ? t('发送中…', '傳送中…', 'Sending…', '送信中…')
                      : t('提交反馈', '提交回報', 'Send report', '送信'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
    if (sent == true && mounted) {
      home.notice(t('反馈已送达，谢谢你！', '已收到回報，謝謝你！', 'Report sent. Thank you!', 'ご報告ありがとうございます！'));
    }
  }

  void convert() {
    final t = home.t;
    final (:plan, :error) = planRecorderTiles(widget.song);
    if (error != null) {
      home.notice(switch (error) {
        ConversionError.tooDense => t(
          '音符太密，冲刺也跟不上，无法转换',
          '音符太密，衝刺也跟不上，無法轉換',
          'Too fast for tiles even at a sprint.',
          '音符が密集し、ダッシュでも追いつけません',
        ),
        ConversionError.timing => t(
          '转成地砖后节奏偏差太大，无法转换',
          '轉成地磚後節奏偏差太大，無法轉換',
          'Tiles would change the rhythm too much.',
          'タイルにするとリズムが大きくずれるため変換できません',
        ),
        ConversionError.overlap => t(
          '转弯处地砖会重叠，无法转换',
          '轉彎處地磚會重疊，無法轉換',
          'Tiles would overlap at a turn.',
          '曲がり角でタイルが重なるため変換できません',
        ),
      });
      return;
    }
    home.audio.stop();
    ModalRoute.of(context)!.addLocalHistoryEntry(
      LocalHistoryEntry(
        onRemove: () {
          home.audio.stop();
          if (!mounted) return;
          setState(() {
            converted = null;
            recorderPlan = null;
          });
        },
      ),
    );
    setState(() {
      converted = Song(
        {...widget.song.data, 'instrument': 'music_tiles'}..remove('ensemble'),
      );
      recorderPlan = plan;
    });
  }

  Future<void> exportAction(String value) async {
    final t = home.t;
    final letters = home.player['sheetLetters'] as bool;
    final sourceUrl = song.local ? null : '$site/song?id=${song.id}';
    final metaLine = [
      home.instrumentName(song.instrument),
      '${song.bpm} BPM',
      t(
        '${song.bars.length} 小节',
        '${song.bars.length} 小節',
        '${song.bars.length} bars',
        '${song.bars.length} 小節',
      ),
      if (song.author.isNotEmpty) song.author,
    ].join(' · ');
    try {
      switch (value) {
        case 'share':
          await controls.invokeMethod<void>(
            'share',
            song.local ? buildSongExportJson(song) : sourceUrl,
          );
          if (isWindowsPlatform && mounted) {
            home.notice(
              song.local
                  ? t('已复制谱面 JSON', '已複製譜面 JSON', 'Score JSON copied', '楽譜 JSON をコピーしました')
                  : t('已复制分享链接', '已複製分享連結', 'Share link copied', '共有リンクをコピーしました'),
            );
          }
          return;
        case 'copy_keys':
        case 'copy_json':
          final keys = value == 'copy_keys';
          final text = keys
              ? formatSheetForExport(song, letters)
              : buildSongExportJson(song);
          if (defaultTargetPlatform == TargetPlatform.android) {
            await Clipboard.setData(ClipboardData(text: text));
            if (!mounted) return;
            copied?.cancel();
            setState(() {
              copied = Timer(const Duration(milliseconds: 1800), () {
                setState(() => copied = null);
              });
            });
            return;
          }
          await controls.invokeMethod<void>('share', text);
          if (mounted) {
            home.notice(
              keys
                  ? t('已复制按键谱', '已複製按鍵譜', 'Key sheet copied', 'キー譜をコピーしました')
                  : t('已复制谱面 JSON', '已複製譜面 JSON', 'Score JSON copied', '楽譜 JSON をコピーしました'),
            );
          }
          return;
        case 'midi':
          final bytes = buildMidiBytes(
            song,
            creditText: song.author.isEmpty ? null : song.author,
            sourceUrl: sourceUrl,
          );
          final saved = await controls.invokeMethod<bool>('saveFile', {
            'bytes': bytes,
            'filename': sanitizeExportFilename(song.title, 'mid'),
            'ext': 'mid',
          });
          if (saved == true && mounted) {
            home.notice(t('MIDI 已保存', 'MIDI 已儲存', 'MIDI saved', 'MIDI を保存しました'));
          }
          return;
        case 'image':
          final bytes = await renderSheetPngBytes(
            song,
            letters: letters,
            metaLine: metaLine,
            keyModeTag: song.instrument == Instrument.musicTiles
                ? t('音乐地砖', '音樂地磚', 'Music tiles', '音楽タイル')
                : letters
                ? t('字母键', '字母鍵', 'Letters', 'アルファベット')
                : t('数字键', '數字鍵', 'Numbers', '数字'),
            notesPrefix: t('说明：', '說明：', 'Notes: ', 'メモ：'),
            footerBrand: t(
              '布谷小调 · bugu.yixiaojiu.top',
              '布穀小調 · bugu.yixiaojiu.top',
              'Bugu Tunes · bugu.yixiaojiu.top',
              'ブグメロディ · bugu.yixiaojiu.top',
            ),
            sourceUrl: sourceUrl,
          );
          final saved = await controls.invokeMethod<bool>('saveFile', {
            'bytes': bytes,
            'filename': sanitizeExportFilename(song.title, 'png'),
            'ext': 'png',
          });
          if (saved == true && mounted) {
            home.notice(t('谱面图片已保存', '譜面圖片已儲存', 'Sheet image saved', '楽譜画像を保存しました'));
          }
          return;
        case 'download_json':
          final bytes = Uint8List.fromList(
            utf8.encode(buildSongExportJson(song)),
          );
          final saved = await controls.invokeMethod<bool>('saveFile', {
            'bytes': bytes,
            'filename': sanitizeExportFilename(song.title, 'json'),
            'ext': 'json',
          });
          if (saved == true && mounted) {
            home.notice(t('JSON 已保存', 'JSON 已儲存', 'JSON saved', 'JSON を保存しました'));
          }
          return;
      }
    } on PlatformException {
      if (mounted) {
        home.notice(t('导出失败', '匯出失敗', 'Export failed', 'エクスポートできませんでした'));
      }
    }
  }

  Future<void> openIntegration(Uri uri) async {
    if (mode == PlayerMode.rhythm) preview.currentState?._stopRhythm();
    await home.audio.stop();
    if (!mounted) return;
    if (uri.scheme == 'https') {
      await home.visit(uri.toString());
      return;
    }
    final opened = await controls.invokeMethod<bool>(
      'openSongApp',
      uri.toString(),
    );
    if (mounted && opened == false) {
      home.notice(
        home.t(
          '无法打开应用，请先确认已安装',
          '無法開啟應用程式，請先確認已安裝',
          'Could not open the app. Check that it is installed.',
          'アプリを開けません。インストール済みか確認してください',
        ),
      );
    }
  }

  @override
  void initState() {
    super.initState();
    controls.invokeMethod<void>('awake', true);
    if (!song.local) {
      home.catalog.update(Feed.integrations).then((changed) {
        if (changed && mounted) setState(() {});
      });
    }
  }

  @override
  void dispose() {
    copied?.cancel();
    controls.invokeMethod<void>('awake', false);
    super.dispose();
  }

  Future<void> openEnsemble() async {
    if (mode == PlayerMode.rhythm) preview.currentState?._stopRhythm();
    await home.audio.stop();
    if (!mounted) return;
    await home.page(_EnsemblePage(home: home, initial: song));
    if (!mounted) return;
    await home.audio.stop();
    if (mounted) setState(() {});
  }

  Widget detailHeader() {
    final t = home.t;
    final tile = song.instrument == Instrument.musicTiles;
    final convertedPreview = recorderPlan != null;
    final paired = home.partners.containsKey(song.id);
    final saved = home.ids('favorites').contains(song.id);
    final letters = !tile && home.player['sheetLetters'] as bool;
    final wide = MediaQuery.sizeOf(context).width >= 640;
    final modes = _PillTabs(
      labels: [
        t('试听', '試聽', 'Listen', '試聴'),
        t('跟弹', '跟彈', 'Follow', '演奏'),
        t('节奏', '節奏', 'Rhythm', 'リズム'),
        t('看谱', '看譜', 'Sheet', '楽譜'),
      ],
      hints: MediaQuery.sizeOf(context).width >= 900 && !fullscreen
          ? [
              t('先听一遍，键位会跟着亮', '先聽一遍，鍵位會跟著亮', 'Listen and watch the keys', 'キーが光る'),
              t('按对了才往下走，不限速度', '按對了才往下走，不限速度', 'Waits for your key', '自分のペースで'),
              t('跟节拍弹，看看有多准', '跟節拍彈，看看有多準', 'Play to the beat', '拍に合わせて判定'),
              t('整首一屏看完，适合当副屏', '一個畫面看完整首，適合在第二個螢幕上使用', 'Compact score', '一覧で楽譜を見る'),
            ]
          : null,
      selected: mode.index,
      compact: fullscreen,
      onChanged: (i) {
        if (i == mode.index) return;
        home.audio.stop();
        setState(() => mode = PlayerMode.values[i]);
      },
    );
    final notation = _PillTabs(
      labels: const ['ASD', '123'],
      selected: letters ? 0 : 1,
      compact: fullscreen,
      notation: true,
      onChanged: (i) async {
        final next = i == 0;
        if (next == letters) return;
        await home.action('sheetLetters', next);
        if (mounted) setState(() {});
      },
    );
    if (fullscreen) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: const BoxDecoration(
          color: Colors.white70,
          border: Border(bottom: BorderSide(color: Color(0xbfffffff))),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          spacing: 8,
          children: [
            Flexible(
              child: Row(
                mainAxisSize: MainAxisSize.min,
                spacing: 8,
                children: [
                  Tooltip(
                    message: t('退出全屏', '退出全螢幕', 'Exit fullscreen', '全画面を終了'),
                    child: _pageLink(
                      t('退出', '退出', 'Exit', '終了'),
                      () => Navigator.pop(context),
                      icon: Icons.close_rounded,
                      compact: true,
                    ),
                  ),
                  if (wide)
                    Flexible(
                      child: Text(
                        song.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontWeight: FontWeight.w900),
                      ),
                    ),
                ],
              ),
            ),
            Flexible(
              flex: 2,
              child: FittedBox(fit: BoxFit.scaleDown, child: modes),
            ),
            notation,
          ],
        ),
      );
    }

    final layoutTools = Wrap(
      alignment: WrapAlignment.end,
      crossAxisAlignment: WrapCrossAlignment.center,
      runSpacing: 6,
      spacing: 8,
      children: [
        _pageLink(
          isDesktopPlatform
              ? t('专注看谱', '專注看譜', 'Focus sheet', '集中表示')
              : t('横屏练', '橫向練習', 'Landscape', '横画面'),
          enterFullscreen,
          icon: isDesktopPlatform
              ? Icons.fullscreen_rounded
              : Icons.stay_current_landscape_rounded,
          highlight: true,
        ),
        notation,
      ],
    );
    final playerSong = song.data['source'] == 'player';
    final meta = convertedPreview
        ? [
            t('由竖笛谱转换', '由直笛譜轉換', 'From the recorder score', 'リコーダー譜から変換'),
            '${song.bpm} BPM',
            home.movementLabel(recorderPlan!.mode),
          ].join(' · ')
        : [
            '${song.bpm} BPM',
            t(
              '${song.bars.length} 小节',
              '${song.bars.length} 小節',
              '${song.bars.length} bars',
              '${song.bars.length} 小節',
            ),
            t(
              '${song.notes.length} 个音',
              '${song.notes.length} 個音',
              '${song.notes.length} notes',
              '${song.notes.length} 音',
            ),
          ].join(' · ');
    final url = song.data['author_url'];
    final credit = playerSong
        ? t('投稿：', '投稿：', 'By ', '投稿：')
        : t('整理：', '整理：', 'Arranged by ', '編曲：');
    final metaStyle = TextStyle(color: ink.withValues(alpha: .5));
    final author = url == null
        ? TextSpan(text: song.author)
        : WidgetSpan(
            alignment: PlaceholderAlignment.baseline,
            baseline: TextBaseline.alphabetic,
            child: Semantics(
              link: true,
              child: GestureDetector(
                onTap: () => home.visit(url),
                child: Text(
                  '${song.author} ↗',
                  style: metaStyle.copyWith(
                    decoration: TextDecoration.underline,
                    decorationColor: ink.withValues(alpha: .3),
                  ),
                ),
              ),
            ),
          );
    final recorder = song.instrument == Instrument.recorder;
    final canRevise =
        home.api.userId != null &&
        home.api.userId == song.data['owner_user_id'];
    final exportLabel = t('导出', '匯出', 'Export', 'エクスポート');
    final exportButton = _roundAction(
      copied == null ? Icons.file_download_outlined : Icons.check_rounded,
      color: copied == null ? const Color(0xa64b3a55) : const Color(0xff1f7a4c),
      label: copied == null ? exportLabel : t('已复制', '已複製', 'Copied', 'コピーしました'),
    );
    List<PopupMenuEntry<String>> exportItems(BuildContext context) => [
      for (final (action, label) in [
        (
          'copy_keys',
          tile
              ? t('复制数字谱', '複製數字譜', 'Copy numeric score', '数字譜をコピー')
              : t('复制按键谱', '複製按鍵譜', 'Copy key notation', 'キー譜をコピー'),
        ),
        if (isDesktopPlatform) ...[
          ('midi', t('导出 MIDI', '匯出 MIDI', 'Export MIDI', 'MIDI を書き出し')),
          ('image', t('导出谱面图片', '匯出譜面圖片', 'Export sheet image', '楽譜画像を保存')),
        ],
        ('copy_json', t('复制 JSON', '複製 JSON', 'Copy JSON', 'JSONをコピー')),
        if (isDesktopPlatform)
          ('download_json', t('下载 JSON', '下載 JSON', 'Save JSON', 'JSON を保存')),
        ('share', t('分享', '分享', 'Share', '共有')),
      ])
        PopupMenuItem(
          value: action,
          height: wide ? 36 : 44,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(
            spacing: 12,
            children: [
              Expanded(
                child: Text(
                  label,
                  style: const TextStyle(
                    color: Color(0xd94b3a55),
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              if (action == 'copy_keys')
                _sheetTag(letters ? 'ASD' : '123', cream),
              if (action == 'share')
                const Icon(Icons.share_outlined, color: softInk, size: 16),
            ],
          ),
        ),
    ];
    Widget appItem(SongIntegration app, Map<String, Uri> links) {
      final identity = SizedBox(
        width: 228,
        child: Row(
          spacing: 10,
          children: [
            CircleAvatar(
              radius: 16,
              backgroundColor: cream,
              foregroundImage: app.icon == null
                  ? null
                  : NetworkImage(app.icon!),
              child: Text(app.name.characters.first),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    app.name,
                    style: const TextStyle(fontWeight: FontWeight.w800),
                  ),
                  Text(
                    app.homepage.host,
                    style: const TextStyle(color: softInk, fontSize: 12),
                  ),
                ],
              ),
            ),
            if (links.length == 1)
              const Icon(Icons.north_east_rounded, size: 16),
          ],
        ),
      );
      if (links.length == 1) {
        return MenuItemButton(
          onPressed: () => openIntegration(links.values.single),
          child: identity,
        );
      }
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 8,
          children: [
            identity,
            SizedBox(
              width: 228,
              child: Row(
                spacing: 6,
                children: [
                  for (final link in links.entries)
                    Expanded(
                      flex: link.key == 'web' ? 2 : 3,
                      child: MenuItemButton(
                        style: MenuItemButton.styleFrom(
                          backgroundColor: lilac.withValues(alpha: .2),
                          foregroundColor: ink,
                          shape: const StadiumBorder(),
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          textStyle: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        onPressed: () => openIntegration(link.value),
                        child: Center(
                          child: Text(switch (link.key) {
                            'windows' => t(
                              'Windows 客户端',
                              'Windows 用戶端',
                              'Windows app',
                              'Windows 版',
                            ),
                            'android' => t(
                              'Android 客户端',
                              'Android 用戶端',
                              'Android app',
                              'Android 版',
                            ),
                            'web' => t('网页版', '網頁版', 'Web', 'Web 版'),
                            _ => throw ArgumentError(link.key),
                          }),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      );
    }

    final apps = [
      if (!convertedPreview)
        for (final app in home.catalog.integrations)
          if (app.linksFor(song) case final links when links.isNotEmpty)
            appItem(app, links),
    ];
    final openLabel = t('打开方式', '開啟方式', 'Open with', 'アプリで開く');
    final titleActions = Wrap(
      spacing: 8,
      runSpacing: 8,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Tooltip(
          message: t('收藏', '收藏', 'Favorite', 'お気に入り'),
          child: _roundAction(
            saved ? Icons.favorite_rounded : Icons.favorite_outline_rounded,
            color: saved ? danger : ink.withValues(alpha: .5),
            onTap: () async {
              await home.action('favorite', song.id);
              if (mounted) setState(() {});
            },
          ),
        ),
        if (!convertedPreview)
          if (wide || isDesktopPlatform)
            PopupMenuButton<String>(
              tooltip: exportLabel,
              position: PopupMenuPosition.under,
              offset: const Offset(0, 8),
              color: Colors.white,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: const BorderSide(color: keyShadow),
              ),
              onSelected: exportAction,
              itemBuilder: exportItems,
              child: exportButton,
            )
          else
            Semantics(
              button: true,
              child: GestureDetector(
                onTap: () async {
                  final action = await showModalBottomSheet<String>(
                    context: context,
                    backgroundColor: Colors.transparent,
                    elevation: 0,
                    barrierColor: ink.withValues(alpha: .15),
                    builder: (context) => SafeArea(
                      minimum: const EdgeInsets.all(16),
                      child: Material(
                        color: const Color(0xf2ffffff),
                        elevation: 8,
                        shadowColor: const Color(0x33624f68),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(24),
                          side: const BorderSide(color: keyShadow),
                        ),
                        clipBehavior: Clip.antiAlias,
                        child: SingleChildScrollView(
                          padding: const EdgeInsets.all(8),
                          child: Semantics(
                            container: true,
                            explicitChildNodes: true,
                            role: ui.SemanticsRole.menu,
                            label: exportLabel,
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: exportItems(context),
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                  if (mounted && action != null) await exportAction(action);
                },
                child: exportButton,
              ),
            ),
        if (apps.isNotEmpty)
          MenuAnchor(
            alignmentOffset: const Offset(0, 8),
            style: MenuStyle(
              backgroundColor: const WidgetStatePropertyAll(Colors.white),
              shape: WidgetStatePropertyAll(
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              ),
            ),
            menuChildren: [
              ...apps,
              const Divider(height: 8),
              MenuItemButton(
                onPressed: () =>
                    openIntegration(Uri.parse('$site/usage#integrations')),
                child: Text(t('应用接入', '應用串接', 'App integration', 'アプリ連携')),
              ),
            ],
            builder: (context, controller, child) => Tooltip(
              message: openLabel,
              child: _roundAction(
                Icons.open_in_new_rounded,
                label: openLabel,
                onTap: () =>
                    controller.isOpen ? controller.close() : controller.open(),
              ),
            ),
          ),
        if (!tile)
          _roundAction(
            Icons.music_note_rounded,
            color: paired ? Colors.white : const Color(0xa64b3a55),
            background: paired ? const Color(0xff77559f) : Colors.transparent,
            label: paired
                ? t('合奏', '合奏', 'Duet', '合奏')
                : t('自由搭配', '自由搭配', 'Custom duet', '自由に組み合わせる'),
            onTap: openEnsemble,
          ),
        if (recorder)
          _roundAction(
            Icons.grid_view_rounded,
            label: t('转成音乐地砖', '轉成音樂地磚', 'Convert to music tiles', 'タイル譜に変換'),
            onTap: convert,
          ),
        if (!convertedPreview && !song.local)
          Tooltip(
            message: t('反馈曲谱问题', '回報曲譜問題', 'Report a score issue', '楽譜の問題を報告'),
            child: _roundAction(
              Icons.outlined_flag_rounded,
              color: softInk,
              onTap: reportSong,
            ),
          ),
      ],
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const BuntingBar(),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                spacing: 8,
                children: [
                  for (final link in [
                    _pageLink(
                      convertedPreview
                          ? t('← 返回原谱', '← 返回原譜', '← Back to original score', '← 元の楽譜に戻る')
                          : t('← 曲库', '← 曲庫', '← Library', '← 曲一覧'),
                      () => Navigator.pop(context),
                    ),
                    if (!tile)
                      _pageLink(
                        t('自动演奏', '自動演奏', 'Auto-play', '自動演奏'),
                        () => home.perform(song),
                        icon: Icons.piano_outlined,
                      ),
                    if (!convertedPreview)
                      _pageLink(
                        t('弹奏小技巧 →', '彈奏小技巧 →', 'Playing tips →', '演奏のコツ →'),
                        () => home.instrumentGuide(song.instrument),
                      ),
                  ])
                    Flexible(
                      child: FittedBox(fit: BoxFit.scaleDown, child: link),
                    ),
                ],
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    song.title,
                    style: TextStyle(
                      fontSize: wide ? 36 : 30,
                      height: wide ? 40 / 36 : 1.2,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  titleActions,
                  if (!convertedPreview && (song.local || canRevise))
                    _pageLink(
                      song.local
                          ? t('编辑与投稿', '編輯與投稿', 'Edit & submit', '編集・投稿')
                          : t('修订谱面', '修訂譜面', 'Revise', '修正'),
                      () => home.edit(
                        initial: song.payload,
                        localId: song.local ? song.id : null,
                        revision: canRevise ? song.id : null,
                        fromDetail: true,
                      ),
                      compact: true,
                    ),
                  if (!convertedPreview && song.local)
                    _pageLink(t('删除', '刪除', 'Delete', '削除'), () async {
                      await home.deleteSong(song);
                      if (mounted &&
                          !home.catalog.imports.any(
                            (s) => s['id'] == song.id,
                          )) {
                        Navigator.pop(context);
                      }
                    }, compact: true),
                ],
              ),
              if (!convertedPreview && song.subtitle.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(
                    song.subtitle,
                    strutStyle: const StrutStyle(
                      fontSize: 16,
                      height: 24 / 16,
                      forceStrutHeight: true,
                    ),
                    style: TextStyle(
                      fontSize: 16,
                      height: 1.5,
                      fontWeight: FontWeight.w600,
                      color: ink.withValues(alpha: .55),
                    ),
                  ),
                ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (!convertedPreview && song.difficulty != null)
                    _scoreStars(song.difficulty!, 20),
                  instrumentBadge(
                    song.instrument,
                    home.instrumentName(song.instrument),
                    large: true,
                  ),
                  if (!convertedPreview) ...[
                    if (song.local)
                      _sheetTag(
                        t('本机谱面', '本機譜面', 'Local', '端末内'),
                        lilac.withValues(alpha: .3),
                      ),
                    if (song.owner.isNotEmpty || playerSong)
                      _sheetTag(
                        t('玩家投稿', '玩家投稿', 'Community', 'プレイヤー投稿'),
                        const Color(0xffdff5e8),
                        const Color(0xff1f7a4c),
                      ),
                    for (final tag in song.tags) _sheetTag(tag, Colors.white70),
                  ],
                  Text.rich(
                    TextSpan(
                      text: meta,
                      children: [
                        if (song.author.isNotEmpty) ...[
                          TextSpan(text: ' · $credit'),
                          author,
                        ],
                        if (song.owner.isNotEmpty && song.owner != song.author)
                          TextSpan(
                            text: ' · ${t("投稿：", "投稿：", "By ", "投稿：")}${song.owner}',
                          ),
                      ],
                    ),
                    strutStyle: const StrutStyle(
                      fontSize: 14,
                      height: 20 / 14,
                      forceStrutHeight: true,
                    ),
                    style: metaStyle,
                  ),
                ],
              ),
              if (!convertedPreview && song.data['notes'] != null)
                Container(
                  margin: const EdgeInsets.only(top: 10),
                  padding: const EdgeInsets.symmetric(
                    vertical: 8,
                    horizontal: 14,
                  ),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(16),
                    color: const Color(0x8cffffff),
                    border: Border.all(
                      color: Colors.white,
                      strokeAlign: BorderSide.strokeAlignOutside,
                    ),
                  ),
                  child: Text(
                    t('说明：', '說明：', 'Notes: ', 'メモ：') + song.data['notes'],
                    strutStyle: const StrutStyle(
                      fontSize: 12,
                      height: 16 / 12,
                      forceStrutHeight: true,
                    ),
                    style: TextStyle(
                      fontSize: 12,
                      height: 16 / 12,
                      color: ink.withValues(alpha: .65),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              const SizedBox(height: 20),
              if (!tile) ...[
                if (wide)
                  Row(
                    spacing: 8,
                    children: [
                      Expanded(child: modes),
                      layoutTools,
                    ],
                  )
                else ...[
                  modes,
                  const SizedBox(height: 8),
                  Align(alignment: Alignment.centerRight, child: layoutTools),
                ],
                const SizedBox(height: 16),
              ],
            ],
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final page = sheetPage(
      song.instrument == Instrument.musicTiles
          ? _TilePlayer(
              home,
              song,
              fullscreen: fullscreen,
              recorderPlan: recorderPlan,
              onFullscreen: enterFullscreen,
              header: fullscreen ? null : detailHeader(),
            )
          : _Preview(
              home,
              song,
              key: preview,
              mode: mode,
              fullscreen: fullscreen,
              detailHeader: detailHeader(),
            ),
    );
    return CallbackShortcuts(
      bindings: isDesktopPlatform
          ? {
              const SingleActivator(LogicalKeyboardKey.escape): () {
                if (Navigator.canPop(context)) Navigator.maybePop(context);
              },
            }
          : const {},
      child: page,
    );
  }
}
