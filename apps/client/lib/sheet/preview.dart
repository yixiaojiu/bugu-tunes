part of '../main.dart';

class PreviewAudio {
  final position = ValueNotifier<int>(-1);
  final ready = ValueNotifier<bool?>(null);
  Future<void> prepare() async {
    ready.value = null;
    try {
      await controls.invokeMethod<void>('audioReady');
      ready.value = true;
    } on PlatformException {
      ready.value = false;
    }
  }

  Future<void> stop() async {
    position.value = -1;
    await controls.invokeMethod<void>('silence');
  }

  Future<void> play(
    List<List<int>> notes,
    int duration, {
    bool loop = false,
    int offset = 0,
  }) async {
    await controls.invokeMethod<void>('preview', {
      'notes': notes,
      'duration': duration,
      'offset': offset,
      'loop': loop,
    });
  }
}

List<List<int>> previewNotes(Song song, int bpm, int start, int end) {
  final result = <List<int>>[];
  for (final [key, from, to] in song.notes) {
    final a = math.max(start, (from * 60000 / bpm).round());
    final b = math.min(end, (to * 60000 / bpm).round());
    if (a < b) result.add([key.toInt(), a - start, b - start]);
  }
  return result;
}

class _Preview extends StatefulWidget {
  const _Preview(
    this.home,
    this.song, {
    this.readOnly = false,
    this.letters = false,
  });
  final _RecorderPageState home;
  final Song song;
  final bool readOnly, letters;
  @override
  State<_Preview> createState() => _PreviewState();
}

class _PreviewState extends State<_Preview> {
  final scroll = ScrollController();
  int? first, last;
  bool loop = false;
  late int bpm = song.bpm;
  Song get song => widget.song;
  PreviewAudio get audio => widget.home.audio;
  int ms(int beat) => (beat * 60000 / bpm).round();
  int get from => ms(song.bars[first ?? 0]);
  int get to => last == null || last == song.bars.length - 1
      ? ms(song.beats)
      : ms(song.bars[last! + 1]);
  int active = -1;
  late final highlights = List.generate(
    song.bars.length,
    (_) => ValueNotifier<int?>(null),
  );
  late final keys = List.generate(song.bars.length, (_) => GlobalKey());
  @override
  void initState() {
    super.initState();
    audio.position.addListener(follow);
  }

  void follow() {
    final pos = audio.position.value;
    // 播放起点按毫秒四舍五入，用同一毫秒区间的中点定位音格。
    final beat = (pos + .5) * bpm / 60000;
    final bar = pos < 0 ? -1 : song.bars.lastIndexWhere((b) => b <= beat);
    if (bar != active && active >= 0) highlights[active].value = null;
    if (bar >= 0) {
      final local = beat - song.bars[bar];
      final steps = song.measures[bar][local.floor()];
      final index = steps[((local % 1) * steps.length).floor()].noteIndex;
      highlights[bar].value = index;
    }
    if (bar != active && bar >= 0) {
      final ctx = keys[bar].currentContext;
      if (ctx != null) {
        Scrollable.ensureVisible(
          ctx,
          alignment: 0.28,
          duration: const Duration(milliseconds: 140),
        );
      }
    }
    active = bar;
  }

  @override
  void dispose() {
    audio.position.removeListener(follow);
    for (final highlight in highlights) {
      highlight.dispose();
    }
    scroll.dispose();
    super.dispose();
  }

  void range(int i) {
    audio.stop();
    setState(() {
      if (first == null || first != last) {
        first = last = i;
      } else if (i == first) {
        first = last = null;
      } else {
        last = math.max(first!, i);
        first = math.min(first!, i);
      }
    });
  }

  Future<void> chooseTempo() async {
    final t = widget.home.t;
    final base = song.bpm;
    var selected = bpm;
    final min = math.min(30, base);
    // 与网页一致，上限取原速的 1.25 倍，向上取整到 5 的倍数，至少 160 BPM。
    final max = math.max(160, (base * 1.25 / 5).ceil() * 5);
    final result = await showModalBottomSheet<int>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  t('试听速度', 'Preview tempo', '試聴テンポ'),
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  '$selected BPM',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                Slider(
                  value: selected.toDouble(),
                  min: min.toDouble(),
                  max: max.toDouble(),
                  divisions: max - min,
                  onChanged: (v) => update(() => selected = v.round()),
                ),
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 8,
                  children: [
                    for (final (label, tempo) in [
                      ('0.5×', math.max(min, (base * .5).round())),
                      ('0.75×', math.max(min, (base * .75).round())),
                      (t('原速', 'Original', '原速'), base),
                    ])
                      ChoiceChip(
                        showCheckmark: false,
                        selected: selected == tempo,
                        label: Text(label),
                        onSelected: (_) => update(() => selected = tempo),
                      ),
                  ],
                ),
                const SizedBox(height: 14),
                FilledButton(
                  onPressed: () => Navigator.pop(ctx, selected),
                  child: Text(t('完成', 'Done', '完了')),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    if (mounted && result != null && result != bpm) {
      audio.stop();
      setState(() => bpm = result);
    }
  }

  Future<void> play() async {
    final notes = previewNotes(song, bpm, from, to);
    final t = widget.home.t;
    if (notes.isEmpty) {
      widget.home.notice(t('选区没有音符', 'No notes in selection', '選択範囲に音符がありません'));
      return;
    }
    try {
      await audio.play(notes, to - from, loop: loop, offset: from);
    } on PlatformException {
      if (mounted) {
        widget.home.notice(
          t('请先停止自动演奏', 'Stop auto-play first', '自動演奏を停止してください'),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.home.t;
    final compact = MediaQuery.sizeOf(context).height < 510;

    // 小节布局在进度监听之外，试听时只更新当前小节与底部控件。
    return Column(
      children: [
        if (!widget.readOnly && !compact && first != null)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              style: TextButton.styleFrom(minimumSize: const Size(40, 34)),
              icon: const Icon(Icons.close_rounded, size: 16),
              label: Text('${first! + 1} – ${last! + 1}'),
              onPressed: clearRange,
            ),
          ),
        Expanded(
          child: LayoutBuilder(
            builder: (ctx, bounds) {
              final smallCells = widget.readOnly || compact;
              final columns = smallCells
                  ? (bounds.maxWidth >= 600 ? 4 : 2)
                  : (bounds.maxWidth >= 600 ? 2 : 1);
              final gap = smallCells ? 7.0 : 10.0;
              final width = (bounds.maxWidth + gap) / columns;
              double barWidth(List<List<SheetStep>> bar) {
                final divisions = bar.fold(
                  0,
                  (maxCount, beat) => math.max(maxCount, beat.length),
                );
                final wide =
                    bar.length > 6 ||
                    bar.length * divisions * 12 > width - gap - 10;
                final span = bar.length > 10
                    ? columns
                    : wide
                    ? math.min(2, columns)
                    : 1;
                return (width * span - gap).floorToDouble();
              }

              return SingleChildScrollView(
                controller: scroll,
                padding: EdgeInsets.symmetric(vertical: compact ? 4 : 9),
                child: Align(
                  alignment: Alignment.topLeft,
                  child: Wrap(
                    spacing: gap,
                    runSpacing: gap,
                    children: [
                      for (int i = 0; i < song.measures.length; i++)
                        SizedBox(
                          key: keys[i],
                          width: barWidth(song.measures[i]),
                          child: ValueListenableBuilder(
                            valueListenable: highlights[i],
                            builder: (_, int? note, _) => _Bar(
                              beats: song.measures[i],
                              index: i,
                              letters: widget.letters,
                              compact: smallCells,
                              selected:
                                  !widget.readOnly &&
                                  first != null &&
                                  i >= first! &&
                                  i <= last!,
                              activeNote: note,
                              onTap: widget.readOnly ? null : () => range(i),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        if (!widget.readOnly)
          ValueListenableBuilder(
            valueListenable: audio.position,
            builder: (_, int pos, _) {
              final running = pos >= 0;
              return Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  LinearProgressIndicator(
                    minHeight: 3,
                    borderRadius: BorderRadius.circular(3),
                    value: running
                        ? ((pos - from) / (to - from)).clamp(0.0, 1.0)
                        : 0,
                    color: orange,
                    backgroundColor: const Color(0xffebdfe6),
                  ),
                  if (!compact) const SizedBox(height: 5),
                  ValueListenableBuilder(
                    valueListenable: audio.ready,
                    builder: (_, bool? ready, child) => Row(
                      children: [
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            minimumSize: const Size(44, 42),
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                            foregroundColor: Colors.white,
                            backgroundColor: ink,
                          ),
                          onPressed: ready == null
                              ? null
                              : ready == false
                              ? audio.prepare
                              : running
                              ? audio.stop
                              : play,
                          icon: Icon(
                            ready == false
                                ? Icons.refresh
                                : running
                                ? Icons.stop_rounded
                                : Icons.play_arrow_rounded,
                          ),
                          label: Text(
                            ready == null
                                ? t('加载中', 'Loading', '読込中')
                                : ready == false
                                ? t('重试', 'Retry', '再試行')
                                : running
                                ? t('停止', 'Stop', '停止')
                                : t('播放', 'Play', '再生'),
                          ),
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Center(
                            child: TextButton(
                              style: TextButton.styleFrom(
                                foregroundColor: ink,
                                backgroundColor: const Color(0xbfffffff),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                ),
                              ),
                              onPressed: chooseTempo,
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Text(
                                      '$bpm BPM',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                    const SizedBox(width: 4),
                                    const Icon(
                                      Icons.expand_more_rounded,
                                      size: 18,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                        if (compact && first != null)
                          TextButton(
                            onPressed: clearRange,
                            child: Text('${first! + 1} – ${last! + 1} ×'),
                          ),
                        IconButton(
                          tooltip: t('循环试听', 'Loop preview', '反復'),
                          onPressed: () {
                            audio.stop();
                            setState(() => loop = !loop);
                          },
                          icon: Icon(
                            Icons.repeat_rounded,
                            color: loop ? orange : softInk,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              );
            },
          ),
      ],
    );
  }

  void clearRange() {
    audio.stop();
    setState(() => first = last = null);
  }
}
