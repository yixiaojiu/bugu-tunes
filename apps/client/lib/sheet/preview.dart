part of '../main.dart';

class PreviewAudio {
  final position = ValueNotifier<int>(-1);
  final ready = ValueNotifier<bool?>(null);
  bool auditioning = false;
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
    auditioning = false;
    position.value = -1;
    await controls.invokeMethod<void>('silence');
  }

  Future<void> play(
    List<List<int>> notes,
    int duration, {
    required Instrument instrument,
    bool loop = false,
    int offset = 0,
    bool audition = false,
    bool holdTiles = false,
  }) async {
    if (audition) {
      auditioning = false;
      position.value = -1;
    }
    auditioning = audition;
    await controls.invokeMethod<void>('preview', {
      'instrument': instrument.id,
      'holdTiles': holdTiles,
      'notes': notes,
      'duration': duration,
      'offset': offset,
      'loop': loop,
    });
  }

  Future<void> click(bool accent) async {
    if (!isWindowsPlatform) return;
    try {
      await controls.invokeMethod<void>('click', accent);
    } on PlatformException {
      // 忽略节拍提示音异常，不影响节奏练习流程。
    }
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

typedef SlicedNote = ({
  int originalIndex,
  int key,
  double start,
  double end,
  int bar,
});

const _lateLimitMs = 320;

/// 与 Web 一致，依次匹配同键，只能跳过已起拍的音。
List<NoteMark?> judgeRhythm(
  List<SlicedNote> notes,
  List<NoteMark?> previous,
  double elapsed,
  double secondsPerBeat, {
  int? key,
}) {
  final first = previous.indexOf(null);
  if (first == -1) return previous;

  var pending = first;
  for (var i = first; i < notes.length; i++) {
    final offset = ((elapsed - notes[i].start * secondsPerBeat) * 1000).round();
    if (offset > _lateLimitMs) {
      pending = i + 1;
      continue;
    }
    if (key == null || offset < -200 || (offset < 0 && i != pending)) break;
    if (notes[i].key != key) continue;

    final next = previous.toList()..fillRange(first, i, NoteMark.miss);
    next[i] = offset >= -100 && offset <= 180
        ? NoteMark.perfect
        : NoteMark.good;
    return next;
  }
  if (pending == first) return previous;
  return previous.toList()..fillRange(first, pending, NoteMark.miss);
}

class _Preview extends StatefulWidget {
  const _Preview(
    this.home,
    this.song, {
    bool readOnly = false,
    PlayerMode? mode,
  }) : mode = mode ?? (readOnly ? PlayerMode.sheet : PlayerMode.preview);
  final _RecorderPageState home;
  final Song song;
  final PlayerMode mode;
  bool get readOnly => mode == PlayerMode.sheet;
  @override
  State<_Preview> createState() => _PreviewState();
}

class _PreviewState extends State<_Preview> {
  static const _countInBeats = 4;
  static const _countInLeadSec = 0.3;

  final scroll = ScrollController();
  int? first, last;
  bool loop = false;
  late int bpm = song.bpm;
  Song get song => widget.song;
  PreviewAudio get audio => widget.home.audio;
  int ms(int beat) => (beat * 60000 / bpm).round();
  int get startBeat => song.bars[first ?? 0];
  int get endBeat => last == null || last == song.bars.length - 1
      ? song.beats
      : song.bars[last! + 1];
  int get from => ms(startBeat);
  int get to => ms(endBeat);

  int active = -1;
  int? activeKey;
  final manualPressed = List<bool>.filled(7, false);
  final keyFocus = FocusNode();
  late final highlights = List.generate(
    song.bars.length,
    (_) => ValueNotifier<int?>(null),
  );
  late final keys = List.generate(song.bars.length, (_) => GlobalKey());
  double? sheetWidth;

  // --- 跟弹（Wait）状态 ---
  int waitIndex = 0;
  int waitMistakes = 0;
  int? waitWrongKey;

  // --- 节奏（Rhythm）状态 ---
  String rhythmPhase = 'idle'; // 'idle' | 'playing' | 'finished'
  double? rhythmCursorBeat;
  List<NoteMark?> rhythmJudgments = [];
  Stopwatch? _rhythmClock;
  Timer? _rhythmTimer;
  int _rhythmClicksPlayed = 0;
  int _rhythmActiveIndex = -1;
  List<SlicedNote> _rhythmSlice = const [];
  int _rhythmTotalBeats = 0;

  List<SlicedNote> _sliceNotes() {
    final startB = startBeat.toDouble();
    final endB = endBeat.toDouble();
    final result = <SlicedNote>[];
    for (final (i, [key, s, e]) in song.notes.indexed) {
      final onset = s.toDouble();
      if (onset < startB || onset >= endB) continue;
      final bar = song.bars.lastIndexWhere((b) => b <= onset);
      result.add((
        originalIndex: i,
        key: key.toInt(),
        start: onset - startB,
        end: math.min(e.toDouble(), endB) - startB,
        bar: bar < 0 ? 0 : bar,
      ));
    }
    return result;
  }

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
      final ctx = key.currentContext;
      if (ctx == null) continue;
      final box = ctx.findRenderObject()! as RenderBox;
      final center = box.localToGlobal(
        box.size.center(Offset.zero),
        ancestor: frame,
      );
      if (center.dy < 0) continue;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && key.currentContext != null) {
          Scrollable.ensureVisible(key.currentContext!);
        }
      });
      break;
    }
  }

  @override
  void initState() {
    super.initState();
    audio.position.addListener(follow);
    if (widget.mode == PlayerMode.wait) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _syncWaitHighlight());
    }
  }

  @override
  void didUpdateWidget(covariant _Preview oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.mode != widget.mode) {
      _stopRhythm(notify: false);
      _clearHighlights();
      waitIndex = 0;
      waitMistakes = 0;
      waitWrongKey = null;
      activeKey = null;
      if (widget.mode == PlayerMode.wait) {
        WidgetsBinding.instance.addPostFrameCallback(
          (_) => _syncWaitHighlight(),
        );
      }
      if (isDesktopPlatform) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) keyFocus.requestFocus();
        });
      }
    }
  }

  void _clearHighlights() {
    for (final h in highlights) {
      h.value = null;
    }
    active = -1;
  }

  void _scrollToBar(int bar) {
    if (bar < 0 || bar >= keys.length) return;
    final ctx = keys[bar].currentContext;
    if (ctx != null) {
      Scrollable.ensureVisible(
        ctx,
        alignment: 0.28,
        duration: const Duration(milliseconds: 140),
      );
    }
  }

  void _setHighlight(int bar, int? noteIndex) {
    if (bar != active && active >= 0 && active < highlights.length) {
      highlights[active].value = null;
    }
    if (bar >= 0 && bar < highlights.length) {
      highlights[bar].value = noteIndex;
      if (bar != active) _scrollToBar(bar);
    }
    active = bar;
  }

  void follow() {
    if (widget.mode != PlayerMode.preview || audio.auditioning) return;
    final pos = audio.position.value;
    // 播放起点按毫秒四舍五入，用同一毫秒区间的中点定位音格。
    final beat = (pos + .5) * bpm / 60000;
    final bar = pos < 0 || beat >= song.beats
        ? -1
        : song.bars.lastIndexWhere((b) => b <= beat);
    if (bar != active && active >= 0) highlights[active].value = null;
    int? nextKey;
    if (bar >= 0) {
      final local = beat - song.bars[bar];
      final beatIdx = local.floor();
      if (beatIdx >= 0 && beatIdx < song.measures[bar].length) {
        final steps = song.measures[bar][beatIdx];
        final index = steps[((local % 1) * steps.length).floor()].noteIndex;
        highlights[bar].value = index;
        if (index != null && index >= 0 && index < song.notes.length) {
          nextKey = song.notes[index][0].toInt();
        }
      }
    }
    if (isDesktopPlatform && nextKey != activeKey && mounted) {
      setState(() => activeKey = nextKey);
    }
    if (bar != active && bar >= 0) {
      _scrollToBar(bar);
    }
    active = bar;
  }

  // --- 跟弹（Wait）逻辑 ---
  void _syncWaitHighlight() {
    if (!mounted || widget.mode != PlayerMode.wait) return;
    final slice = _sliceNotes();
    if (waitIndex >= slice.length) {
      _clearHighlights();
      return;
    }
    final target = slice[waitIndex];
    _setHighlight(target.bar, target.originalIndex);
  }

  void _waitPress(int key) {
    final slice = _sliceNotes();
    if (waitIndex >= slice.length) return;
    final expected = slice[waitIndex];
    setState(() {
      if (key == expected.key) {
        waitIndex++;
        waitWrongKey = null;
      } else {
        waitMistakes++;
        waitWrongKey = key;
      }
    });
    _syncWaitHighlight();
  }

  void _waitRestart() {
    setState(() {
      waitIndex = 0;
      waitMistakes = 0;
      waitWrongKey = null;
    });
    _syncWaitHighlight();
  }

  String _describeKey(int keyIndex) {
    final letters = widget.home.player['sheetLetters'] as bool;
    final primary = letters ? noteLetters[keyIndex] : noteDigits[keyIndex];
    final sub = song.instrument == Instrument.guitar
        ? guitarChords[keyIndex]
        : solfege[keyIndex];
    return '$primary（$sub）';
  }

  // --- 节奏（Rhythm）逻辑 ---
  void _startRhythm() {
    final slice = _sliceNotes();
    if (slice.isEmpty) return;
    audio.stop();
    _stopRhythm(notify: false);
    _rhythmSlice = slice;
    _rhythmTotalBeats = endBeat - startBeat;
    _rhythmClicksPlayed = 0;
    _rhythmClock = Stopwatch()..start();

    setState(() {
      rhythmPhase = 'playing';
      rhythmCursorBeat = -_countInBeats.toDouble();
      rhythmJudgments = List<NoteMark?>.filled(slice.length, null);
    });
    _clearHighlights();

    _rhythmTimer = Timer.periodic(
      const Duration(milliseconds: 16),
      (_) => _tickRhythm(),
    );
  }

  double _rhythmElapsedSeconds() {
    final clock = _rhythmClock;
    if (clock == null) return 0;
    final spb = 60.0 / bpm;
    return (clock.elapsedMicroseconds / 1e6) -
        _countInLeadSec -
        _countInBeats * spb;
  }

  void _tickRhythm() {
    if (!mounted || rhythmPhase != 'playing' || _rhythmClock == null) return;
    final spb = 60.0 / bpm;
    final rawSec = _rhythmClock!.elapsedMicroseconds / 1e6;

    // 在 4 个预备拍时刻触发节拍提示音（第 1 拍重音 1320Hz，第 2–4 拍 990Hz）。
    while (_rhythmClicksPlayed < _countInBeats &&
        rawSec >= _countInLeadSec + _rhythmClicksPlayed * spb) {
      unawaited(audio.click(_rhythmClicksPlayed == 0));
      _rhythmClicksPlayed++;
    }

    final elapsed = _rhythmElapsedSeconds();
    final cursor = elapsed / spb;

    final next = judgeRhythm(_rhythmSlice, rhythmJudgments, elapsed, spb);
    final marksChanged = next != rhythmJudgments;
    rhythmJudgments = next;

    if (elapsed > _rhythmTotalBeats * spb + _lateLimitMs / 1000) {
      _rhythmTimer?.cancel();
      _rhythmTimer = null;
      _rhythmClock?.stop();
      _rhythmClock = null;
      _clearHighlights();
      setState(() {
        rhythmCursorBeat = null;
        rhythmPhase = 'finished';
      });
      return;
    }

    // 更新当前光标所在的音符高亮。
    final index = _rhythmSlice.indexWhere(
      (n) => cursor >= n.start && cursor < n.end,
    );
    if (index != -1) {
      final activeNote = _rhythmSlice[index];
      _setHighlight(activeNote.bar, activeNote.originalIndex);
    } else if (active >= 0) {
      _clearHighlights();
    }

    final prevCount = rhythmCursorBeat != null && rhythmCursorBeat! < 0
        ? (-rhythmCursorBeat!).ceil()
        : null;
    final nextCount = cursor < 0 ? (-cursor).ceil() : null;
    if (marksChanged || prevCount != nextCount || index != _rhythmActiveIndex) {
      setState(() {
        rhythmCursorBeat = cursor;
        _rhythmActiveIndex = index;
      });
    } else {
      rhythmCursorBeat = cursor;
    }
  }

  void _rhythmPress(int key) {
    if (rhythmPhase != 'playing' || _rhythmClock == null) return;
    final next = judgeRhythm(
      _rhythmSlice,
      rhythmJudgments,
      _rhythmElapsedSeconds(),
      60.0 / bpm,
      key: key,
    );
    if (next != rhythmJudgments) setState(() => rhythmJudgments = next);
  }

  void _stopRhythm({bool notify = true}) {
    _rhythmTimer?.cancel();
    _rhythmTimer = null;
    _rhythmClock?.stop();
    _rhythmClock = null;
    _rhythmClicksPlayed = 0;
    _rhythmActiveIndex = -1;
    if (notify && mounted) {
      _clearHighlights();
      setState(() {
        rhythmPhase = 'idle';
        rhythmCursorBeat = null;
        rhythmJudgments = [];
      });
    } else {
      rhythmPhase = 'idle';
      rhythmCursorBeat = null;
      rhythmJudgments = [];
    }
  }

  @override
  void dispose() {
    audio.position.removeListener(follow);
    _stopRhythm(notify: false);
    for (final highlight in highlights) {
      highlight.dispose();
    }
    keyFocus.dispose();
    scroll.dispose();
    super.dispose();
  }

  int? _keyIndexForPhysical(PhysicalKeyboardKey physical) => switch (physical) {
    PhysicalKeyboardKey.keyA || PhysicalKeyboardKey.digit1 => 0,
    PhysicalKeyboardKey.keyS || PhysicalKeyboardKey.digit2 => 1,
    PhysicalKeyboardKey.keyD || PhysicalKeyboardKey.digit3 => 2,
    PhysicalKeyboardKey.keyF || PhysicalKeyboardKey.digit4 => 3,
    PhysicalKeyboardKey.keyJ || PhysicalKeyboardKey.digit5 => 4,
    PhysicalKeyboardKey.keyK || PhysicalKeyboardKey.digit6 => 5,
    PhysicalKeyboardKey.keyL || PhysicalKeyboardKey.digit7 => 6,
    _ => null,
  };

  Future<void> _auditionKey(int index) async {
    final dur = song.instrument == Instrument.guitar ? 2800 : 350;
    try {
      await audio.play(
        [
          [index, 0, dur],
        ],
        dur,
        instrument: song.instrument,
        audition: true,
      );
    } on PlatformException {
      if (mounted) {
        widget.home.notice(
          widget.home.t('请先停止自动演奏', 'Stop auto-play first', '自動演奏を停止してください'),
        );
      }
    }
  }

  void _pressPlayableKey(int index) {
    unawaited(_auditionKey(index));
    if (widget.mode == PlayerMode.wait) {
      _waitPress(index);
    } else if (widget.mode == PlayerMode.rhythm) {
      _rhythmPress(index);
    }
  }

  KeyEventResult _handleKeyEvent(FocusNode _, KeyEvent event) {
    if (!isDesktopPlatform) return KeyEventResult.ignored;
    if (event is KeyDownEvent) {
      if (event.logicalKey == LogicalKeyboardKey.space) {
        if (widget.mode == PlayerMode.preview) {
          if (!audio.auditioning && audio.position.value >= 0) {
            audio.stop();
          } else {
            play();
          }
          return KeyEventResult.handled;
        }
        if (widget.mode == PlayerMode.rhythm) {
          if (rhythmPhase == 'playing') {
            _stopRhythm();
          } else {
            _startRhythm();
          }
          return KeyEventResult.handled;
        }
      }
      if (event.logicalKey == LogicalKeyboardKey.escape) {
        if (widget.mode == PlayerMode.rhythm && rhythmPhase == 'playing') {
          _stopRhythm();
          return KeyEventResult.handled;
        }
        if (widget.mode == PlayerMode.preview &&
            !audio.auditioning &&
            audio.position.value >= 0) {
          audio.stop();
          return KeyEventResult.handled;
        }
        if (Navigator.canPop(context)) Navigator.maybePop(context);
        return KeyEventResult.handled;
      }
      if (!widget.readOnly) {
        final idx = _keyIndexForPhysical(event.physicalKey);
        if (idx != null) {
          if (!manualPressed[idx]) {
            setState(() => manualPressed[idx] = true);
            _pressPlayableKey(idx);
          }
          return KeyEventResult.handled;
        }
      }
    } else if (event is KeyUpEvent) {
      final idx = _keyIndexForPhysical(event.physicalKey);
      if (idx != null && manualPressed[idx]) {
        setState(() => manualPressed[idx] = false);
        return KeyEventResult.handled;
      }
    }
    return KeyEventResult.ignored;
  }

  void range(int i) {
    audio.stop();
    _stopRhythm(notify: false);
    _clearHighlights();
    setState(() {
      if (first == null || first != last) {
        first = last = i;
      } else if (i == first) {
        first = last = null;
      } else {
        last = math.max(first!, i);
        first = math.min(first!, i);
      }
      waitIndex = 0;
      waitMistakes = 0;
      waitWrongKey = null;
    });
    if (widget.mode == PlayerMode.wait) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _syncWaitHighlight());
    }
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
      _stopRhythm(notify: false);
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

  Map<int, NoteMark>? _currentMarks(List<SlicedNote> slice) {
    if (widget.mode == PlayerMode.wait) {
      if (waitIndex == 0) return null;
      return {
        for (var i = 0; i < math.min(waitIndex, slice.length); i++)
          slice[i].originalIndex: NoteMark.done,
      };
    }
    if (widget.mode == PlayerMode.rhythm && rhythmJudgments.isNotEmpty) {
      final map = <int, NoteMark>{};
      for (
        var i = 0;
        i < math.min(rhythmJudgments.length, _rhythmSlice.length);
        i++
      ) {
        final mark = rhythmJudgments[i];
        if (mark != null) map[_rhythmSlice[i].originalIndex] = mark;
      }
      return map.isEmpty ? null : map;
    }
    return null;
  }

  int? _hintKeyForMode(List<SlicedNote> slice) {
    if (widget.mode == PlayerMode.preview) return activeKey;
    if (widget.mode == PlayerMode.wait) {
      return waitIndex < slice.length ? slice[waitIndex].key : null;
    }
    if (widget.mode == PlayerMode.rhythm && rhythmPhase == 'playing') {
      if (_rhythmActiveIndex != -1 &&
          rhythmJudgments[_rhythmActiveIndex] == null) {
        return _rhythmSlice[_rhythmActiveIndex].key;
      }
      final nextIdx = rhythmJudgments.indexOf(null);
      if (nextIdx >= 0 && nextIdx < _rhythmSlice.length) {
        return _rhythmSlice[nextIdx].key;
      }
    }
    return null;
  }

  Widget _buildKeyPad(int? hintKey) => Container(
    padding: const EdgeInsets.fromLTRB(12, 8, 12, 6),
    decoration: BoxDecoration(
      color: const Color(0xd9fff4ee),
      borderRadius: BorderRadius.circular(20),
      border: Border.all(color: Colors.white),
    ),
    child: Row(
      spacing: 10,
      children: [
        for (var i = 0; i < 7; i++)
          Expanded(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 62),
              child: RoundKey(
                index: i,
                instrument: song.instrument,
                letters: widget.home.player['sheetLetters'] as bool,
                pressed: manualPressed[i],
                highlighted: hintKey == i,
                onTap: () => _pressPlayableKey(i),
              ),
            ),
          ),
      ],
    ),
  );

  Widget _buildWaitControls(List<SlicedNote> slice) {
    final t = widget.home.t;
    final hasNotes = slice.isNotEmpty;
    final finished = hasNotes && waitIndex >= slice.length;
    final expectedKey = !finished && hasNotes ? slice[waitIndex].key : null;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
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
          Wrap(
            spacing: 12,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Chunky(
                tone: Tone.white,
                height: 42,
                fontSize: 14,
                icon: Icons.replay_rounded,
                label: t('重来', 'Restart', 'やり直す'),
                onPressed: _waitRestart,
              ),
              Text(
                '${t('进度', 'Progress', '進捗')} $waitIndex / ${slice.length}  ·  ${t('按错', 'Mistakes', 'ミス')} $waitMistakes',
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w900,
                ),
              ),
              if (!hasNotes)
                Text(
                  t(
                    '当前选中区间没有音符',
                    'No notes in this selection',
                    '選択範囲に音符がありません',
                  ),
                  style: const TextStyle(
                    color: sakura,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                )
              else if (finished)
                Text(
                  t(
                    '弹完啦，再来一遍会更熟练～',
                    'You did it! Try again to build confidence.',
                    '完奏おめでとう！もう一度弾いて慣れましょう。',
                  ),
                  style: const TextStyle(
                    color: orange,
                    fontWeight: FontWeight.w900,
                    fontSize: 13,
                  ),
                )
              else if (waitWrongKey != null && expectedKey != null)
                Text(
                  t(
                    '按了 ${_describeKey(waitWrongKey!)}，应按 ${_describeKey(expectedKey)}',
                    'Played ${_describeKey(waitWrongKey!)}, expected ${_describeKey(expectedKey)}',
                    '${_describeKey(waitWrongKey!)} ではなく ${_describeKey(expectedKey)} を押します',
                  ),
                  style: const TextStyle(
                    color: danger,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                )
              else
                Text(
                  t(
                    '跟着跳动的按钮按就好，不用管快慢',
                    'Press the highlighted key at your own pace.',
                    '光るキーを自分のペースで押してみましょう。',
                  ),
                  style: const TextStyle(
                    color: softInk,
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 10),
          _buildKeyPad(expectedKey),
        ],
      ),
    );
  }

  Widget _buildRhythmControls(List<SlicedNote> slice) {
    final t = widget.home.t;
    final hasNotes = slice.isNotEmpty;
    final playing = rhythmPhase == 'playing';
    final finished = rhythmPhase == 'finished';
    final perfect = rhythmJudgments.where((j) => j == NoteMark.perfect).length;
    final good = rhythmJudgments.where((j) => j == NoteMark.good).length;
    final miss = rhythmJudgments.where((j) => j == NoteMark.miss).length;
    final total = _rhythmSlice.isNotEmpty ? _rhythmSlice.length : slice.length;
    final score = total > 0 ? (perfect + good * 0.6) / total : 0.0;
    final earnedStars = score >= 0.9
        ? 3
        : score >= 0.6
        ? 2
        : 1;
    final base = song.bpm;
    final minBpm = math.min(30, base);

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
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
          if (finished)
            Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              decoration: BoxDecoration(
                color: cream,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: keyShadow),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  stars(earnedStars, size: 28),
                  const SizedBox(width: 12),
                  Flexible(
                    child: Text(
                      earnedStars == 3
                          ? t(
                              '太棒了，可以去游戏里演奏啦！',
                              'Great job! You’re ready to play in the game.',
                              'お見事！ゲームでも演奏してみましょう！',
                            )
                          : earnedStars == 2
                          ? t(
                              '很不错，再练一遍会更稳～',
                              'Nice work! One more round will steady your timing.',
                              'いい調子！もう一度練習するとさらに安定しますよ。',
                            )
                          : t(
                              '先用跟弹模式或慢速熟悉音序，再来挑战吧',
                              'Learn the notes in Play along mode or slow down and try again.',
                              '演奏モードや低速で音の順番に慣れてから再挑戦しましょう。',
                            ),
                      style: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 14,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          Wrap(
            spacing: 10,
            runSpacing: 8,
            alignment: WrapAlignment.center,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Chunky(
                height: 42,
                fontSize: 14,
                tone: playing ? Tone.white : Tone.peach,
                icon: playing
                    ? Icons.stop_rounded
                    : finished
                    ? Icons.replay_rounded
                    : Icons.play_arrow_rounded,
                label: playing
                    ? t('停止', 'Stop', '停止')
                    : finished
                    ? t('再来一次', 'Try again', 'もう一度')
                    : t('开始', 'Start', '開始'),
                onPressed: !hasNotes
                    ? null
                    : playing
                    ? _stopRhythm
                    : _startRhythm,
              ),
              for (final (label, tempo) in [
                ('0.5×', math.max(minBpm, (base * .5).round())),
                ('0.75×', math.max(minBpm, (base * .75).round())),
                (t('原速', 'Normal', '原速'), base),
              ])
                ChoiceChip(
                  label: Text(label),
                  selected: bpm == tempo,
                  onSelected: playing
                      ? null
                      : (_) => setState(() => bpm = tempo),
                ),
              TextButton(
                style: TextButton.styleFrom(
                  foregroundColor: ink,
                  backgroundColor: cream,
                  minimumSize: const Size(0, 38),
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                ),
                onPressed: playing ? null : chooseTempo,
                child: Text(
                  '$bpm BPM',
                  style: const TextStyle(fontWeight: FontWeight.w900),
                ),
              ),
              pill(
                '${t('准', 'Perfect', 'ぴったり')} $perfect',
                color: sunny.withValues(alpha: .6),
              ),
              pill(
                '${t('还行', 'Good', '惜しい')} $good',
                color: mint.withValues(alpha: .5),
              ),
              pill(
                '${t('漏', 'Miss', 'ミス')} $miss',
                color: const Color(0xfff6d6de),
              ),
            ],
          ),
          if (rhythmPhase == 'idle')
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                t(
                  '开始后会先响 4 下预备拍，光标走到哪个音就按哪个键（A S D F J K L 或 1–7）。',
                  'After four beats, play each note as the cursor reaches it (A S D F J K L or 1–7).',
                  '4拍のカウント後、カーソルに合わせてキーを押します（A S D F J K L または 1–7）。',
                ),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12,
                  color: softInk,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          const SizedBox(height: 10),
          _buildKeyPad(_hintKeyForMode(slice)),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.home.t;
    final compact = MediaQuery.sizeOf(context).height < 510;
    final slice = _sliceNotes();
    final marks = _currentMarks(slice);
    final countdownNum =
        widget.mode == PlayerMode.rhythm &&
            rhythmPhase == 'playing' &&
            rhythmCursorBeat != null &&
            rhythmCursorBeat! < 0
        ? (-rhythmCursorBeat!).ceil().clamp(1, _countInBeats)
        : null;

    // 小节布局在进度监听之外，试听时只更新当前小节与底部控件。
    final body = Column(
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
          child: Stack(
            children: [
              LayoutBuilder(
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
                      instantHighlight: widget.mode == PlayerMode.rhythm,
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
                      marks: marks,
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
              if (countdownNum != null)
                IgnorePointer(
                  child: Center(
                    child: Container(
                      width: 108,
                      height: 108,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: const Color(0xe8ffffff),
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 2),
                        boxShadow: const [
                          BoxShadow(color: keyShadow, offset: Offset(0, 6)),
                        ],
                      ),
                      child: Text(
                        '$countdownNum',
                        style: const TextStyle(
                          fontSize: 54,
                          height: 1,
                          fontWeight: FontWeight.w900,
                          color: peach,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
        if (widget.mode == PlayerMode.wait)
          _buildWaitControls(slice)
        else if (widget.mode == PlayerMode.rhythm)
          _buildRhythmControls(slice)
        else if (widget.mode == PlayerMode.preview)
          ValueListenableBuilder(
            valueListenable: audio.position,
            builder: (_, int pos, _) {
              final running = !audio.auditioning && pos >= 0;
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
                    if (isDesktopPlatform) ...[
                      const SizedBox(height: 10),
                      _buildKeyPad(activeKey),
                    ],
                  ],
                ),
              );
            },
          ),
      ],
    );
    if (!isDesktopPlatform) return body;
    return Focus(
      focusNode: keyFocus,
      autofocus: true,
      onKeyEvent: _handleKeyEvent,
      child: body,
    );
  }

  void clearRange() {
    audio.stop();
    _stopRhythm(notify: false);
    _clearHighlights();
    setState(() {
      first = last = null;
      waitIndex = 0;
      waitMistakes = 0;
      waitWrongKey = null;
    });
    if (widget.mode == PlayerMode.wait) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _syncWaitHighlight());
    }
  }
}
