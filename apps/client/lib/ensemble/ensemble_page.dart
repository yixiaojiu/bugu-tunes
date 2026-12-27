part of '../main.dart';

class _EnsemblePage extends StatefulWidget {
  const _EnsemblePage({required this.home, required this.initial});
  final _RecorderPageState home;
  final Song initial;
  @override
  State<_EnsemblePage> createState() => _EnsemblePageState();
}

class _EnsemblePageState extends State<_EnsemblePage>
    with
        SingleTickerProviderStateMixin,
        WidgetsBindingObserver,
        _FullscreenSheet<_EnsemblePage> {
  _RecorderPageState get home => widget.home;
  PreviewAudio get audio => home.audio;
  late List<Song> chosen = [widget.initial];
  bool get paired => chosen.length == 2;
  EnsemblePartner? get preset =>
      home.partners[chosen.first.id]?[chosen.last.id];
  int get originalBpm => preset?.bpm ?? chosen.first.bpm;
  List<EnsemblePart> parts = [];
  List<List<List<EnsembleCell>>> lines = [];
  final scroll = ScrollController();
  final heading = GlobalKey();
  final transport = GlobalKey();
  final beat = ValueNotifier<double?>(null);
  int beatsPerLine = 0;
  double extent = 0;
  int? currentRow;
  int bpm = 0;
  double offset = 0;
  bool settings = false;
  bool playing = false;
  bool get paused => !playing && beat.value != null;
  bool loop = false;
  final volume = [80, 80];
  final muted = [false, false];
  List<int> get levels => [
    for (final i in [0, 1]) muted[i] ? 0 : volume[i],
  ];

  @override
  void initState() {
    super.initState();
    final matches = home.partners[widget.initial.id];
    if (matches != null && matches.length == 1) {
      chosen.add(matches.values.single.song);
      preparePair();
    }
    audio.position.addListener(follow);
  }

  @override
  void dispose() {
    audio.position.removeListener(follow);
    beat.dispose();
    scroll.dispose();
    super.dispose();
  }

  void preparePair() {
    bpm = originalBpm;
    align(
      preset?.offset ??
          ensembleOffset(ensembleSource(chosen.first), chosen.last),
    );
  }

  void select(List<Song> scores) {
    stop();
    setState(() {
      chosen = scores;
      settings = loop = false;
      if (paired) {
        for (final i in [0, 1]) {
          volume[i] = 80;
          muted[i] = false;
        }
        preparePair();
      }
    });
    scroll.jumpTo(0);
  }

  void align(double value) {
    offset = value;
    parts = alignParts(chosen.first, chosen.last, offset);
    beatsPerLine = 0;
  }

  Future<void> pick(int slot) async {
    stop();
    final other = slot == 1
        ? chosen.first
        : paired
        ? chosen.last
        : null;
    final song = await _pickEnsembleSong(
      context,
      home,
      base: other == null ? null : ensembleSource(other),
      excluded: {for (final s in chosen) s.id},
    );
    if (!mounted || song == null) return;
    final scores = [...chosen];
    if (slot == scores.length) {
      scores.add(song);
    } else {
      scores[slot] = song;
    }
    select(scores);
  }

  void follow() {
    if (!playing) return;
    final ms = audio.position.value;
    if (ms < 0) {
      setState(() => playing = false);
      beat.value = null;
      currentRow = null;
      return;
    }
    beat.value = ms * bpm / 60000;
    if (beatsPerLine != 0 && beat.value! ~/ beatsPerLine != currentRow) {
      WidgetsBinding.instance.addPostFrameCallback(showCurrentLine);
    }
  }

  void showCurrentLine(Duration _) {
    if (!mounted || beat.value == null || beatsPerLine == 0) return;
    final row = beat.value! ~/ beatsPerLine;
    if (row == currentRow) return;
    currentRow = row;
    final headerHeight = fullscreen
        ? 0.0
        : heading.currentContext!.size!.height;
    final controlsHeight = transport.currentContext!.size!.height;
    final top = headerHeight + row * extent;
    final visible = scroll.position.viewportDimension - controlsHeight;
    if (top < scroll.offset || top + extent > scroll.offset + visible) {
      scroll.jumpTo(
        (top - (visible - extent).clamp(0, extent) / 2).clamp(
          0.0,
          scroll.position.maxScrollExtent,
        ),
      );
    }
  }

  void stop() {
    final wasPlaying = playing;
    setState(() {
      playing = false;
      currentRow = null;
      beat.value = null;
    });
    if (wasPlaying) audio.stop();
  }

  Future<void> toggle() async {
    if (playing) {
      setState(() => playing = false);
      await audio.stop();
      return;
    }
    beat.value ??= 0;
    setState(() => playing = true);
    try {
      await audio.ensemble(
        parts,
        bpm,
        levels,
        loop: loop,
        resumeBeat: beat.value!,
      );
    } on PlatformException {
      if (!mounted) return;
      stop();
      home.notice(home.t('请先停止自动演奏', '請先停止自動演奏', 'Stop auto-play first', '自動演奏を停止してください'));
    }
  }

  void mix(int index, int value, bool silent) {
    setState(() {
      volume[index] = value;
      muted[index] = silent;
    });
    if (playing) controls.invokeMethod<void>('previewVolumes', levels);
  }

  Future<void> share() async {
    final url = Uri.parse('$webOrigin/ensemble').replace(
      queryParameters: {
        'a': chosen.first.id,
        'b': chosen.last.id,
        'bpm': '$bpm',
        'offset': offset.toStringAsFixed(offset % 1 == 0 ? 0 : 1),
      },
    );
    await Clipboard.setData(ClipboardData(text: url.toString()));
    if (mounted) {
      home.notice(home.t('已复制合奏链接', '已複製合奏連結', 'Duet link copied', '合奏リンクをコピーしました'));
    }
  }

  Widget scoreCard(int index) {
    final t = home.t;
    final song = chosen[index];
    final title = song.title;
    final silent = muted[index] || volume[index] == 0;
    final label = silent
        ? t('取消静音《$title》', '取消靜音《$title》', 'Unmute $title', '$titleのミュートを解除')
        : t('静音《$title》', '靜音《$title》', 'Mute $title', '$titleをミュート');
    final mixer = Row(
      children: [
        IconButton(
          tooltip: label,
          onPressed: () =>
              mix(index, volume[index] == 0 ? 80 : volume[index], !silent),
          icon: Icon(
            silent ? Icons.volume_off_rounded : Icons.volume_up_rounded,
            color: silent ? softInk : ink,
          ),
        ),
        Expanded(
          child: Semantics(
            label: t('《$title》音量', '《$title》音量', '$title volume', '$titleの音量'),
            child: Slider(
              activeColor: index == 0 ? sky : peach,
              max: 100,
              value: silent ? 0 : volume[index].toDouble(),
              onChanged: (value) => mix(index, value.round(), false),
            ),
          ),
        ),
      ],
    );
    return _softPanel(
      LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 510;
          return Column(
            children: [
              Row(
                children: [
                  _partBadge(index),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Tooltip(
                      message: t('替换《$title》', '替換《$title》', 'Replace $title', '$titleを変更'),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: () => pick(index),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Row(
                            children: [
                              Expanded(child: _ensembleSummary(home, song)),
                              const Icon(
                                Icons.swap_horiz_rounded,
                                size: 18,
                                color: softInk,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  if (paired && wide) SizedBox(width: 204, child: mixer),
                  IconButton(
                    tooltip: t('移除《$title》', '移除《$title》', 'Remove $title', '$titleを外す'),
                    icon: const Icon(Icons.close_rounded, color: softInk),
                    onPressed: () => select([...chosen]..removeAt(index)),
                  ),
                ],
              ),
              if (paired && !wide) mixer,
            ],
          );
        },
      ),
      padding: const EdgeInsets.fromLTRB(14, 8, 5, 8),
    );
  }

  Widget selection() {
    final t = home.t;
    final first = chosen.isEmpty;
    final groups = first
        ? null
        : ensembleChoices(
            home.songs,
            base: ensembleSource(chosen.first),
            partners: home.partners[chosen.first.id],
            excluded: const {},
            publicOnly: false,
          );
    final suggestions = [
      if (groups != null)
        for (final group in [
          EnsembleGroup.station,
          EnsembleGroup.linked,
          EnsembleGroup.reverse,
        ])
          for (final song in groups[group]!) (group, song),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 16,
      children: [
        if (suggestions.isEmpty)
          Material(
            color: const Color(0x77ffffff),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(24),
              side: const BorderSide(color: Colors.white, width: 1.5),
            ),
            child: InkWell(
              onTap: () => pick(chosen.length),
              borderRadius: BorderRadius.circular(24),
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.add_circle_rounded, size: 34, color: ink),
                    const SizedBox(width: 8),
                    Flexible(
                      child: Text(
                        first
                            ? t('选择第一份谱面', '選擇第一份譜面', 'Choose the first score', '最初の楽譜を選ぶ')
                            : t('选择合奏谱面', '選擇合奏譜面', 'Choose a score', '合奏の楽譜を選ぶ'),
                        style: const TextStyle(
                          fontSize: 16,
                          color: ink,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        if (suggestions.isNotEmpty)
          LayoutBuilder(
            builder: (context, constraints) {
              final cols = (constraints.maxWidth / 292).floor().clamp(1, 3);
              return Wrap(
                spacing: 12,
                runSpacing: 12,
                children: [
                  for (final (group, song) in suggestions)
                    SizedBox(
                      width: (constraints.maxWidth - 12 * (cols - 1)) / cols,
                      child: Material(
                        color: const Color(0xafffffff),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(22),
                          side: const BorderSide(color: Colors.white),
                        ),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(22),
                          onTap: () => select([chosen.first, song]),
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              spacing: 8,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        _groupTitle(home, group),
                                        style: _fieldLabel,
                                      ),
                                    ),
                                    const Icon(
                                      Icons.add_rounded,
                                      color: ink,
                                      size: 20,
                                    ),
                                  ],
                                ),
                                _ensembleSummary(home, song),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
        if (suggestions.isNotEmpty)
          Center(
            child: _pageLink(
              t('自由搭配', '自由搭配', 'Custom duet', '自由に組み合わせる'),
              () => pick(1),
            ),
          ),
      ],
    );
  }

  Widget header() {
    final t = home.t;
    final group = paired
        ? preset?.group ??
              (chosen.last.ensemble.containsKey(chosen.first.id)
                  ? EnsembleGroup.reverse
                  : null)
        : null;
    return Column(
      key: heading,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const BuntingBar(),
        Align(
          alignment: Alignment.centerLeft,
          child: _pageLink(
            t('← 返回曲谱', '← 返回曲譜', '← Back to score', '← 楽譜に戻る'),
            () => Navigator.pop(context),
          ),
        ),
        const SizedBox(height: 12),
        Text(
          t('合奏', '合奏', 'Duet', '合奏'),
          style: const TextStyle(
            color: ink,
            fontWeight: FontWeight.w900,
            fontSize: 30,
          ),
        ),
        const SizedBox(height: 16),
        if (paired) ...[
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            children: [
              Text(
                group == null
                    ? t('自由搭配', '自由搭配', 'Custom duet', '自由に組み合わせる')
                    : _groupTitle(home, group),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w900,
                  color: Color(0xff704c9b),
                ),
              ),
              _pageLink(
                t('更换搭配', '更換搭配', 'Change partner', '組み合わせを変更'),
                () => pick(1),
                icon: Icons.swap_horiz_rounded,
              ),
            ],
          ),
          const SizedBox(height: 12),
        ],
        for (var i = 0; i < chosen.length; i++) ...[
          scoreCard(i),
          const SizedBox(height: 12),
        ],
        if (!paired)
          selection()
        else ...[
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 8,
            children: [
              _pageLink(
                offset == 0
                    ? t('起拍设置', '起拍設定', 'Timing', '開始位置')
                    : 'B · ${_offsetLabel(home, offset)}',
                () => setState(() => settings = !settings),
                icon: Icons.tune_rounded,
              ),
              if (chosen.any((song) => song.local))
                Text(
                  t(
                    '含本机谱面，仅本机可用',
                    '含本機譜面，僅本機可用',
                    'Local score · on this device only',
                    '端末内の楽譜を含むため共有できません',
                  ),
                  style: _fieldLabel,
                )
              else
                _pageLink(
                  t('复制合奏链接', '複製合奏連結', 'Copy duet link', '合奏リンクをコピー'),
                  share,
                  icon: Icons.link_rounded,
                ),
            ],
          ),
          if (settings) ...[
            const SizedBox(height: 10),
            _softPanel(
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                spacing: 8,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _partBadge(1),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          chosen.last.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                  _offsetControls(home, offset, (value) {
                    stop();
                    setState(() => align(value));
                  }),
                ],
              ),
              padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 12),
            ),
          ],
        ],
        const SizedBox(height: 12),
      ],
    );
  }

  Widget playbackBar() {
    final t = home.t;
    final letters = home.player['sheetLetters'] as bool;
    return Padding(
      key: transport,
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Material(
        color: const Color(0xfffcf8fa),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(24),
          side: const BorderSide(color: Colors.white),
        ),
        child: Padding(
          padding: EdgeInsets.symmetric(
            horizontal: 8,
            vertical: fullscreen ? 3 : 6,
          ),
          child: LayoutBuilder(
            builder: (context, constraints) {
              final wide = constraints.maxWidth >= 620;
              final play = Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  ValueListenableBuilder(
                    valueListenable: audio.ready,
                    builder: (context, ready, child) => Chunky(
                      height: 40,
                      fontSize: 14,
                      label: ready == null
                          ? t('加载中', '載入中', 'Loading', '読込中')
                          : !ready
                          ? t('重试', '重試', 'Retry', '再試行')
                          : playing
                          ? t('暂停', '暫停', 'Pause', '一時停止')
                          : paused
                          ? t('继续', '繼續', 'Resume', '再開')
                          : t('播放', '播放', 'Play', '再生'),
                      icon: playing
                          ? Icons.pause_rounded
                          : Icons.play_arrow_rounded,
                      onPressed: ready == null
                          ? null
                          : ready
                          ? toggle
                          : audio.prepare,
                    ),
                  ),
                  IconButton(
                    tooltip: t('停止', '停止', 'Stop', '停止'),
                    onPressed: playing || paused ? stop : null,
                    icon: const Icon(Icons.stop_rounded),
                  ),
                ],
              );
              final tempo = Row(
                children: [
                  Expanded(
                    child: Slider(
                      min: math.min(20.0, originalBpm.toDouble()),
                      max: math.max(400.0, originalBpm.toDouble()),
                      value: bpm.toDouble(),
                      activeColor: peach,
                      onChanged: playing
                          ? null
                          : (value) => setState(() => bpm = value.round()),
                    ),
                  ),
                  Tooltip(
                    message: t('恢复原速', '恢復原速', 'Reset tempo', '元のテンポに戻す'),
                    child: TextButton(
                      onPressed: playing
                          ? null
                          : () => setState(() => bpm = originalBpm),
                      child: Text(
                        '$bpm BPM',
                        style: const TextStyle(fontWeight: FontWeight.w900),
                      ),
                    ),
                  ),
                ],
              );
              final loopButton = IconButton(
                tooltip: t('循环播放', '循環播放', 'Loop', 'ループ'),
                isSelected: loop,
                onPressed: playing ? null : () => setState(() => loop = !loop),
                icon: Icon(
                  Icons.repeat_rounded,
                  color: loop ? orange : null,
                  size: 20,
                ),
                style: IconButton.styleFrom(
                  backgroundColor: loop
                      ? const Color(0xffffe0cf)
                      : Colors.transparent,
                ),
              );
              final notation = _PillTabs(
                labels: const ['ASD', '123'],
                selected: letters ? 0 : 1,
                compact: true,
                notation: true,
                onChanged: (i) async {
                  if (letters == (i == 0)) return;
                  await home.action('sheetLetters', i == 0);
                  if (mounted) setState(() {});
                },
              );
              final expand = IconButton(
                tooltip: fullscreen
                    ? t('退出全屏', '退出全螢幕', 'Exit fullscreen', '全画面を終了')
                    : isDesktopPlatform
                    ? t('全屏看谱', '全螢幕看譜', 'Fullscreen', '全画面表示')
                    : t('横屏看谱', '橫向看譜', 'Landscape', '横画面表示'),
                onPressed: fullscreen
                    ? () => Navigator.pop(context)
                    : enterFullscreen,
                icon: Icon(
                  fullscreen
                      ? Icons.fullscreen_exit_rounded
                      : Icons.fullscreen_rounded,
                ),
              );
              if (wide) {
                return Row(
                  children: [
                    play,
                    Expanded(child: tempo),
                    loopButton,
                    notation,
                    expand,
                  ],
                );
              }
              return Column(
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Flexible(
                        child: FittedBox(fit: BoxFit.scaleDown, child: play),
                      ),
                      notation,
                      expand,
                    ],
                  ),
                  Row(
                    children: [
                      Expanded(child: tempo),
                      loopButton,
                    ],
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return CallbackShortcuts(
      bindings: isDesktopPlatform
          ? {
              const SingleActivator(LogicalKeyboardKey.escape): () {
                if (fullscreen || (!playing && !paused)) {
                  Navigator.maybePop(context);
                } else {
                  stop();
                }
              },
              if (paired)
                const SingleActivator(
                  LogicalKeyboardKey.space,
                  includeRepeats: false,
                ): () {
                  if (audio.ready.value == true) toggle();
                },
            }
          : const {},
      child: Focus(
        autofocus: isDesktopPlatform,
        child: SliderTheme(
          data: SliderTheme.of(context).copyWith(
            trackHeight: 6,
            trackShape: const RoundedRectSliderTrackShape(),
            thumbShape: const RoundSliderThumbShape(
              enabledThumbRadius: 8,
              elevation: 0,
            ),
            inactiveTrackColor: const Color(0x294b3a55),
            disabledActiveTrackColor: peach,
            disabledThumbColor: peach,
          ),
          child: sheetPage(
            Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  maxWidth: fullscreen ? double.infinity : 1024,
                ),
                child: Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: fullscreen ? 4 : 14,
                  ),
                  child: LayoutBuilder(
                    builder: (context, constraints) {
                      if (paired) {
                        final count = constraints.maxWidth >= 500 ? 8 : 4;
                        final height = fullscreen
                            ? 122.0
                            : count == 8
                            ? 178.0
                            : 154.0;
                        if (count != beatsPerLine || height != extent) {
                          beatsPerLine = count;
                          extent = height;
                          lines = [
                            for (final part in parts)
                              ensembleLines(part, count),
                          ];
                          currentRow = null;
                          WidgetsBinding.instance.addPostFrameCallback(
                            showCurrentLine,
                          );
                        }
                      }
                      return CustomScrollView(
                        controller: scroll,
                        slivers: [
                          if (!fullscreen) SliverToBoxAdapter(child: header()),
                          if (paired) ...[
                            PinnedHeaderSliver(child: playbackBar()),
                            _EnsembleSheet(
                              home: home,
                              parts: parts,
                              lines: lines,
                              beat: beat,
                              beatsPerLine: beatsPerLine,
                              extent: extent,
                              compact: fullscreen,
                            ),
                          ],
                          if (!fullscreen)
                            const SliverToBoxAdapter(
                              child: SizedBox(height: 24),
                            ),
                        ],
                      );
                    },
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
