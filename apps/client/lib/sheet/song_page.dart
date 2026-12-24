part of '../main.dart';

enum PlayerMode { preview, wait, rhythm, sheet }

class _SongPage extends StatefulWidget {
  const _SongPage({required this.home, required this.song});
  final _RecorderPageState home;
  final Song song;
  @override
  State<_SongPage> createState() => _SongPageState();
}

class _SongPageState extends State<_SongPage> {
  PlayerMode mode = PlayerMode.preview;
  bool get readOnly => mode == PlayerMode.sheet;
  bool fullscreen = false;
  _RecorderPageState get home => widget.home;
  Song? converted;
  TilePlan? recorderPlan;
  Song get song => converted ?? widget.song;

  void convert() {
    final t = home.t;
    final (:plan, :error) = planRecorderTiles(widget.song);
    if (error != null) {
      home.notice(switch (error) {
        ConversionError.tooDense => t('音符太密，冲刺也跟不上，无法转换', 'Too fast for tiles even at a sprint.', '音符が密集し、ダッシュでも追いつけません'),
        ConversionError.timing => t('转成地砖后节奏偏差太大，无法转换', 'Tiles would change the rhythm too much.', 'タイルにするとリズムが大きくずれるため変換できません'),
        ConversionError.overlap => t('转弯处地砖会重叠，无法转换', 'Tiles would overlap at a turn.', '曲がり角でタイルが重なるため変換できません'),
      });
      return;
    }
    home.audio.stop();
    ModalRoute.of(context)!.addLocalHistoryEntry(LocalHistoryEntry(
      onRemove: () {
        home.audio.stop();
        if (!mounted) return;
        setState(() {
          converted = null;
          recorderPlan = null;
        });
      },
    ));
    setState(() {
      converted = Song({...widget.song.data, 'instrument': 'music_tiles'});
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
        '${song.bars.length} bars',
        '${song.bars.length} 小節',
      ),
      if (song.author.isNotEmpty) song.author,
    ].join(' · ');
    try {
      switch (value) {
        case 'copy_keys':
          final text = formatSheetForExport(song, letters);
          await controls.invokeMethod<void>('share', text);
          if (mounted) {
            home.notice(t('已复制按键谱', 'Key sheet copied', 'キー譜をコピーしました'));
          }
          return;
        case 'copy_json':
          final text = buildSongExportJson(song);
          await controls.invokeMethod<void>('share', text);
          if (mounted) {
            home.notice(t('已复制谱面 JSON', 'Score JSON copied', '楽譜 JSON をコピーしました'));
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
            home.notice(t('MIDI 已保存', 'MIDI saved', 'MIDI を保存しました'));
          }
          return;
        case 'image':
          final bytes = await renderSheetPngBytes(
            song,
            letters: letters,
            metaLine: metaLine,
            keyModeTag: song.instrument == Instrument.musicTiles
                ? t('音乐地砖', 'Music tiles', '音楽タイル')
                : letters
                ? t('字母键', 'Letters', 'アルファベット')
                : t('数字键', 'Numbers', '数字'),
            notesPrefix: t('说明：', 'Notes: ', 'メモ：'),
            footerBrand: t('布谷小调 · bugu.yixiaojiu.top', 'Bugu Tunes · bugu.yixiaojiu.top', 'ブグメロディ · bugu.yixiaojiu.top'),
            sourceUrl: sourceUrl,
          );
          final saved = await controls.invokeMethod<bool>('saveFile', {
            'bytes': bytes,
            'filename': sanitizeExportFilename(song.title, 'png'),
            'ext': 'png',
          });
          if (saved == true && mounted) {
            home.notice(t('谱面图片已保存', 'Sheet image saved', '楽譜画像を保存しました'));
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
            home.notice(t('JSON 已保存', 'JSON saved', 'JSON を保存しました'));
          }
          return;
      }
    } on PlatformException {
      if (mounted) {
        home.notice(t('导出失败', 'Export failed', 'エクスポートできませんでした'));
      }
    }
  }

  @override
  void initState() {
    super.initState();
    controls.invokeMethod<void>('awake', true);
  }

  @override
  void dispose() {
    controls.invokeMethod<void>('awake', false);
    super.dispose();
  }

  void enterFullscreen() {
    // 系统返回键和退出按钮先退回看谱，保留同一个谱面和滚动位置。
    ModalRoute.of(context)!.addLocalHistoryEntry(
      LocalHistoryEntry(
        onRemove: () {
          if (!isDesktopPlatform) {
            SystemChrome.setPreferredOrientations([]);
            SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
          }
          if (mounted) setState(() => fullscreen = false);
        },
      ),
    );
    setState(() => fullscreen = true);
    if (!isDesktopPlatform) {
      SystemChrome.setPreferredOrientations([
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]);
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    }
  }

  void info() {
    final t = home.t;
    home.showPanel(song.title, [
      if (song.subtitle.isNotEmpty)
        Text(
          song.subtitle,
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
      if (song.author.isNotEmpty) Text(song.author),
      if (song.owner.isNotEmpty)
        Text('${t('投稿人', 'Submitted by', '投稿者')} · ${song.owner}'),
      if (song.data['notes'] != null) ...[
        const SizedBox(height: 8),
        Text(song.data['notes']),
      ],
      if (song.tags.isNotEmpty) ...[
        const SizedBox(height: 12),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final name in song.tags) pill(name, color: Colors.white),
          ],
        ),
      ],
      const SizedBox(height: 12),
      Row(
        children: [
          if (song.data['author_url'] != null)
            TextButton(
              onPressed: () => home.visit(song.data['author_url']),
              child: Text(t('作者主页', 'Author', '作者のページ')),
            ),
          TextButton(
            onPressed: () {
              Navigator.pop(context);
              home.instrumentGuide();
            },
            child: Text(t('弹奏指南', 'Guide', 'ガイド')),
          ),
        ],
      ),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final t = home.t;
    final saved = home.ids('favorites').contains(song.id);
    final size = MediaQuery.sizeOf(context);
    final compact = size.height < 510;
    final notation = _notationSwitch(home, (_) {
      if (mounted) setState(() {});
    });
    final modes = isDesktopPlatform
        ? _DesktopModeSwitch(
            mode: mode,
            items: [
              (
                PlayerMode.preview,
                t('试听', 'Listen', '試聴'),
                t('先听一遍，键位会跟着亮', 'Listen & watch keys', '音に合わせて光る'),
              ),
              (
                PlayerMode.wait,
                t('跟弹', 'Play along', '演奏'),
                t('按对了才往下走', 'Waits for your key', '正しいキーまで待機'),
              ),
              (
                PlayerMode.rhythm,
                t('节奏', 'Rhythm', 'リズム'),
                t('跟着节拍弹测准度', 'Play to the beat', '拍に合わせて判定'),
              ),
              (
                PlayerMode.sheet,
                t('看谱', 'Sheet', '楽譜'),
                t('紧凑排版适合看谱', 'Compact score view', '見やすく一覧表示'),
              ),
            ],
            onChanged: (next) {
              if (next == mode) return;
              home.audio.stop();
              setState(() => mode = next);
            },
          )
        : _SheetSwitch(
            labels: [t('试听', 'Listen', '試聴'), t('看谱', 'Sheet', '楽譜')],
            second: readOnly,
            onChanged: (next) {
              home.audio.stop();
              setState(
                () => mode = next ? PlayerMode.sheet : PlayerMode.preview,
              );
            },
          );
    final meta = [
      home.instrumentName(song.instrument),
      if (converted != null) t('由竖笛转换', 'From recorder', 'リコーダーから変換'),
      '${song.bpm} BPM',
      t(
        '${song.bars.length} 小节',
        '${song.bars.length} bars',
        '${song.bars.length} 小節',
      ),
      if (song.owner.isNotEmpty || song.local)
        if (song.author.isNotEmpty) song.author,
    ].join(' · ');
    return CallbackShortcuts(
      bindings: isDesktopPlatform
          ? {
              const SingleActivator(LogicalKeyboardKey.escape): () {
                if (Navigator.canPop(context)) Navigator.maybePop(context);
              },
            }
          : const {},
      child: Backdrop(
        child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: fullscreen && song.instrument == Instrument.musicTiles ? null : AppBar(
          toolbarHeight: fullscreen
              ? 40
              : compact
              ? 44
              : 52,
          leading: fullscreen
              ? IconButton(
                  tooltip: t('退出全屏', 'Exit fullscreen', '全画面を終了'),
                  icon: const Icon(Icons.fullscreen_exit_rounded),
                  onPressed: () => Navigator.pop(context),
                )
              : null,
          titleSpacing: 0,
          title: converted != null
              ? Text(t('音乐地砖', 'Music tiles', '音楽タイル'))
              : fullscreen || compact
              ? Text(song.title, maxLines: 1, overflow: TextOverflow.ellipsis)
              : null,
          actions: converted != null ? const [] : fullscreen
              ? [notation, const SizedBox(width: 12)]
              : [
                  if (song.instrument != Instrument.musicTiles)
                    Chunky(
                      height: 36,
                      fontSize: 13,
                      icon: Icons.piano_rounded,
                      label: t('自动演奏', 'Auto-play', '自動演奏'),
                      onPressed: () => home.perform(song),
                    ),
                  if (isDesktopPlatform)
                    PopupMenuButton<String>(
                      tooltip: t('导出', 'Export', 'エクスポート'),
                      icon: const Icon(Icons.ios_share_rounded),
                      onSelected: exportAction,
                      itemBuilder: (_) => [
                        PopupMenuItem(
                          value: 'copy_keys',
                          child: Text(t('复制按键谱', 'Copy key sheet', 'キー譜をコピー')),
                        ),
                        PopupMenuItem(
                          value: 'midi',
                          child: Text(t('导出 MIDI', 'Export MIDI', 'MIDI を書き出し')),
                        ),
                        PopupMenuItem(
                          value: 'image',
                          child: Text(t('导出谱面图片', 'Export sheet image', '楽譜画像を保存')),
                        ),
                        PopupMenuItem(
                          value: 'copy_json',
                          child: Text(t('复制 JSON', 'Copy JSON', 'JSON をコピー')),
                        ),
                        PopupMenuItem(
                          value: 'download_json',
                          child: Text(t('下载 JSON', 'Save JSON', 'JSON を保存')),
                        ),
                      ],
                    ),
                  IconButton(
                    tooltip: t('收藏', 'Favorite', 'お気に入り'),
                    onPressed: () async {
                      await home.action('favorite', song.id);
                      if (mounted) setState(() {});
                    },
                    icon: Icon(
                      saved
                          ? Icons.favorite_rounded
                          : Icons.favorite_outline_rounded,
                      color: saved ? danger : ink,
                    ),
                  ),
                  PopupMenuButton<String>(
                    tooltip: t('更多', 'More', 'その他'),
                    icon: const Icon(Icons.more_horiz_rounded),
                    onSelected: (value) async {
                      if (value == 'convert') {
                        convert();
                        return;
                      }
                      if (value == 'info') {
                        info();
                        return;
                      }
                      await controls.invokeMethod<void>(
                        'share',
                        song.local
                            ? jsonEncode(song.payload)
                            : '$site/song?id=${song.id}',
                      );
                      if (isWindowsPlatform && mounted) {
                        home.notice(
                          song.local
                              ? t('已复制谱面 JSON', 'Score JSON copied', '楽譜 JSON をコピーしました')
                              : t('已复制分享链接', 'Share link copied', '共有リンクをコピーしました'),
                        );
                      }
                    },
                    itemBuilder: (_) => [
                      PopupMenuItem(
                        value: 'info',
                        child: Text(t('曲目信息', 'Details', '曲の情報')),
                      ),
                      if (song.instrument == Instrument.recorder)
                        PopupMenuItem(
                          value: 'convert',
                          child: Text(t("转成音乐地砖", "Convert to music tiles", "タイル譜に変換")),
                        ),
                      PopupMenuItem(
                        value: 'share',
                        child: Text(t('分享', 'Share', '共有')),
                      ),
                    ],
                  ),
                  const SizedBox(width: 4),
                ],
        ),
        body: SafeArea(
          top: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1080),
              child: Padding(
                padding: EdgeInsets.symmetric(
                  horizontal: size.width < 360 ? 12 : 16,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (!compact && !fullscreen) ...[
                      Text(
                        song.title,
                        maxLines: size.height < 680 ? 1 : 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 28,
                          height: 1.15,
                          letterSpacing: -.5,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      if (song.subtitle.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            song.subtitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: softInk,
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      const SizedBox(height: 10),
                      Row(
                        spacing: 8,
                        children: [
                          if (song.difficulty != null)
                            stars(song.difficulty!, size: 18),
                          Expanded(
                            child: Text(
                              meta,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: softInk,
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                    ],
                    if (song.instrument != Instrument.musicTiles && !fullscreen)
                      Row(
                        children: [
                          Expanded(child: modes),
                          const SizedBox(width: 8),
                          notation,
                          if (readOnly)
                            IconButton(
                              tooltip: isDesktopPlatform
                                  ? t('专注看谱', 'Focus sheet', '集中表示')
                                  : t('横屏看谱', 'Fullscreen sheet', '横画面で楽譜を表示'),
                              onPressed: enterFullscreen,
                              icon: const Icon(Icons.fullscreen_rounded),
                            ),
                        ],
                      ),
                    Expanded(
                      child: song.instrument == Instrument.musicTiles
                          ? _TilePlayer(home, song,
                              recorderPlan: recorderPlan,
                              fullscreen: fullscreen,
                              onFullscreen: enterFullscreen,
                            )
                          : _Preview(home, song, mode: mode),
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

Widget _notationSwitch(_RecorderPageState home, ValueChanged<bool> changed) {
  final letters = home.player['sheetLetters'] as bool;
  return SizedBox(
    width: 108,
    height: 40,
    child: _SheetSwitch(
      labels: const ['123', 'ASD'],
      background: const Color(0x154b3a55),
      second: letters,
      onChanged: (next) async {
        if (next == letters) return;
        await home.action('sheetLetters', next);
        changed(next);
      },
    ),
  );
}

/// 桌面端 4 模式切换条（试听 / 跟弹 / 节奏 / 看谱），风格与网站 SongPlayer 一致。
class _DesktopModeSwitch extends StatelessWidget {
  const _DesktopModeSwitch({
    required this.mode,
    required this.items,
    required this.onChanged,
  });
  final PlayerMode mode;
  final List<(PlayerMode, String, String)> items;
  final ValueChanged<PlayerMode> onChanged;

  @override
  Widget build(BuildContext context) {
    final showHint = MediaQuery.sizeOf(context).width >= 760;
    return Container(
      padding: const EdgeInsets.all(5),
      decoration: BoxDecoration(
        color: const Color(0x8cffffff),
        borderRadius: BorderRadius.circular(28),
        border: Border.all(color: Colors.white),
      ),
      child: Row(
        children: [
          for (final (value, label, hint) in items)
            Expanded(
              child: Semantics(
                selected: mode == value,
                button: true,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => onChanged(value),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 160),
                    padding: EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: showHint ? 7 : 9,
                    ),
                    margin: EdgeInsets.only(bottom: mode == value ? 3 : 0),
                    decoration: BoxDecoration(
                      color: mode == value ? Colors.white : Colors.transparent,
                      borderRadius: BorderRadius.circular(22),
                      boxShadow: mode == value
                          ? const [
                              BoxShadow(color: keyShadow, offset: Offset(0, 3)),
                            ]
                          : null,
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: mode == value ? ink : softInk,
                            fontWeight: FontWeight.w900,
                            fontSize: 15,
                          ),
                        ),
                        if (showHint)
                          Text(
                            hint,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: softInk.withValues(alpha: .85),
                              fontWeight: FontWeight.w700,
                              fontSize: 11,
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
    );
  }
}

/// 两段式切换：选中的一侧是带硬阴影的白色胶囊。
class _SheetSwitch extends StatelessWidget {
  const _SheetSwitch({
    required this.labels,
    required this.second,
    required this.onChanged,
    this.background = const Color(0x8cffffff),
  });
  final Color background;
  final List<String> labels;
  final bool second;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 46,
      padding: const EdgeInsets.all(4),
      decoration: ShapeDecoration(
        color: background,
        shape: const StadiumBorder(side: BorderSide(color: Colors.white)),
      ),
      child: Row(
        children: [
          for (final i in [0, 1])
            Expanded(
              child: Semantics(
                selected: second == (i == 1),
                button: true,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => onChanged(i == 1),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 160),
                    alignment: Alignment.center,
                    margin: EdgeInsets.only(bottom: second == (i == 1) ? 3 : 0),
                    decoration: ShapeDecoration(
                      color: second == (i == 1)
                          ? Colors.white
                          : Colors.transparent,
                      shape: const StadiumBorder(),
                      shadows: second == (i == 1)
                          ? const [
                              BoxShadow(color: keyShadow, offset: Offset(0, 3)),
                            ]
                          : null,
                    ),
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        labels[i],
                        style: TextStyle(
                          color: second == (i == 1) ? ink : softInk,
                          fontWeight: FontWeight.w900,
                          fontSize: 15,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
