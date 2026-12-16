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
    required Instrument instrument,
    bool loop = false,
    int offset = 0,
  }) async {
    await controls.invokeMethod<void>('preview', {
      'instrument': instrument.name,
      'notes': notes,
      'duration': duration,
      'offset': offset,
      'loop': loop,
    });
  }
}

List<List<int>> previewNotes(Song song, int bpm, int start, int end) {
  final result = <List<int>>[];
  int ms(num beat) => (beat * 60000 / bpm).round();
  for (final (i, [key, from, to]) in song.notes.indexed) {
    final onset = ms(from);
    if (onset >= end) break;
    final a = math.max(start, onset);
    var b = math.min(end, ms(to));
    if (song.instrument == Instrument.guitar) {
      // 分段从延音开始时不重拨。休止不掐断余音，下次拨弦或选段末尾才切音。
      if (onset < start) continue;
      final next = i + 1 < song.notes.length ? ms(song.notes[i + 1][1]) : end;
      b = math.min(end, math.min(next, onset + 2800));
    }
    if (a < b) result.add([key.toInt(), a - start, b - start]);
  }
  return result;
}

class _Preview extends StatefulWidget {
  const _Preview(this.home, this.song, {this.readOnly = false});
  final _RecorderPageState home;
  final Song song;
  final bool readOnly;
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
  double? sheetWidth;

  // 旋转后每行的小节数会变，用最上方可读的小节定位，不能沿用像素偏移。
  void keepReadingPosition(BuildContext viewport, double width) {
    final previous = sheetWidth;
    sheetWidth = width;
    if (!widget.readOnly ||
        previous == null ||
        previous == width ||
        scroll.offset == 0) {
      return;
    }
    final frame = viewport.findRenderObject();
    for (final key in keys) {
      final box = key.currentContext!.findRenderObject()! as RenderBox;
      final center = box.localToGlobal(
        box.size.center(Offset.zero),
        ancestor: frame,
      );
      if (center.dy < 0) continue;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) Scrollable.ensureVisible(key.currentContext!);
      });
      break;
    }
  }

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
            padding: const EdgeInsets.fromLTRB(22, 0, 22, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  t('试听速度', 'Preview tempo', '試聴テンポ'),
                  style: const TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 14),
                Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(text: '$selected'),
                      const TextSpan(
                        text: ' BPM',
                        style: TextStyle(fontSize: 16, color: softInk),
                      ),
                    ],
                  ),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 40,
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
                        selected: selected == tempo,
                        label: Text(label),
                        onSelected: (_) => update(() => selected = tempo),
                      ),
                  ],
                ),
                const SizedBox(height: 20),
                Chunky(
                  label: t('完成', 'Done', '完了'),
                  onPressed: () => Navigator.pop(ctx, selected),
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
      await audio.play(
        notes,
        to - from,
        instrument: song.instrument,
        loop: loop,
        offset: from,
      );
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
            child: Padding(
              padding: const EdgeInsets.only(top: 8),
              child: InputChip(
                avatar: const Icon(
                  Icons.repeat_rounded,
                  size: 16,
                  color: orange,
                ),
                label: Text('${first! + 1} – ${last! + 1}'),
                onPressed: clearRange,
                onDeleted: clearRange,
                deleteIconColor: ink,
              ),
            ),
          ),
        Expanded(
          child: LayoutBuilder(
            builder: (ctx, bounds) {
              keepReadingPosition(ctx, bounds.maxWidth);
              final smallCells = widget.readOnly || compact;
              final columns = smallCells
                  ? (bounds.maxWidth >= 600 ? 4 : 2)
                  : (bounds.maxWidth >= 600 ? 2 : 1);
              final gap = smallCells ? 8.0 : 10.0;
              final unit = (bounds.maxWidth + gap) / columns;
              int span(List<List<SheetStep>> bar) {
                final divisions = bar.fold(
                  0,
                  (maxCount, beat) => math.max(maxCount, beat.length),
                );
                final wide =
                    bar.length > 6 ||
                    bar.length * divisions * 12 > unit - gap - 10;
                return bar.length > 10
                    ? columns
                    : wide
                    ? math.min(2, columns)
                    : 1;
              }

              // 按列数把小节排成整行，行内按占位比例拉满，不留空洞。
              final rows = <List<int>>[[]];
              var used = 0;
              for (var i = 0; i < song.measures.length; i++) {
                final width = span(song.measures[i]);
                if (used + width > columns) {
                  rows.add([]);
                  used = 0;
                }
                rows.last.add(i);
                used += width;
              }
              Widget bar(int i) => ValueListenableBuilder(
                key: keys[i],
                valueListenable: highlights[i],
                builder: (_, int? note, _) => _Bar(
                  beats: song.measures[i],
                  instrument: song.instrument,
                  letters: widget.home.player['sheetLetters'] as bool,
                  index: i,
                  compact: smallCells,
                  selected:
                      !widget.readOnly &&
                      first != null &&
                      i >= first! &&
                      i <= last!,
                  activeNote: note,
                  onTap: widget.readOnly ? null : () => range(i),
                ),
              );

              return SingleChildScrollView(
                controller: scroll,
                padding: EdgeInsets.fromLTRB(0, compact ? 6 : 12, 0, 16),
                child: Column(
                  spacing: gap,
                  children: [
                    for (final row in rows)
                      IntrinsicHeight(
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          spacing: gap,
                          children: [
                            for (final i in row)
                              Expanded(
                                flex: span(song.measures[i]),
                                child: bar(i),
                              ),
                          ],
                        ),
                      ),
                  ],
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
              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.fromLTRB(10, 8, 6, 8),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(28),
                  boxShadow: const [
                    BoxShadow(color: Color(0x1a694465), offset: Offset(0, 4)),
                  ],
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ValueListenableBuilder(
                      valueListenable: audio.ready,
                      builder: (_, bool? ready, child) => Row(
                        children: [
                          Chunky(
                            height: 46,
                            fontSize: 15,
                            icon: ready == false
                                ? Icons.refresh_rounded
                                : running
                                ? Icons.stop_rounded
                                : Icons.play_arrow_rounded,
                            label: ready == null
                                ? t('加载中', 'Loading', '読込中')
                                : ready == false
                                ? t('重试', 'Retry', '再試行')
                                : running
                                ? t('停止', 'Stop', '停止')
                                : t('播放', 'Play', '再生'),
                            onPressed: ready == null
                                ? null
                                : ready == false
                                ? audio.prepare
                                : running
                                ? audio.stop
                                : play,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Center(
                              child: TextButton(
                                style: TextButton.styleFrom(
                                  foregroundColor: ink,
                                  backgroundColor: cream,
                                  minimumSize: const Size(0, 42),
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
                                          fontWeight: FontWeight.w900,
                                        ),
                                      ),
                                      const SizedBox(width: 2),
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
                            style: IconButton.styleFrom(
                              backgroundColor: loop
                                  ? const Color(0xffffe4d3)
                                  : Colors.transparent,
                            ),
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
                    const SizedBox(height: 8),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      child: LinearProgressIndicator(
                        minHeight: 4,
                        borderRadius: BorderRadius.circular(4),
                        value: running
                            ? ((pos - from) / (to - from)).clamp(0.0, 1.0)
                            : 0,
                        color: peach,
                        backgroundColor: const Color(0xfff6ece9),
                      ),
                    ),
                  ],
                ),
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
