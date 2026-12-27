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
    int resumeMs = 0,
    bool audition = false,
    bool holdTiles = false,
  }) async {
    if (audition) {
      auditioning = false;
      position.value = -1;
    }
    auditioning = audition;
    await controls.invokeMethod<void>('preview', {
      'tracks': [
        {'instrument': instrument.id, 'notes': notes, 'volume': 100},
      ],
      'holdTiles': holdTiles,
      'duration': duration,
      'offset': offset,
      'resumeMs': resumeMs,
      'loop': loop,
    });
  }

  Future<void> ensemble(
    List<EnsemblePart> parts,
    int bpm,
    List<int> volumes, {
    required bool loop,
    required double resumeBeat,
  }) async {
    auditioning = false;
    final beats = parts
        .map((part) => part.start + part.song.beats)
        .reduce(math.max);
    final duration = (beats * 60000 / bpm).round();
    await controls.invokeMethod<void>('preview', {
      'tracks': [
        for (final (i, part) in parts.indexed)
          {
            'instrument': part.song.instrument.id,
            'notes': previewNotes(
              part.song,
              bpm,
              0,
              duration,
              delayBeats: part.start,
            ),
            'volume': volumes[i],
          },
      ],
      'duration': duration,
      'offset': 0,
      'resumeMs': math.min(duration - 1, (resumeBeat * 60000 / bpm).round()),
      'holdTiles': false,
      'loop': loop,
    });
  }

  Future<void> click(bool accent) async {
    if (!isWindowsPlatform && defaultTargetPlatform != TargetPlatform.android) {
      return;
    }
    try {
      await controls.invokeMethod<void>('click', accent);
    } on PlatformException {
      // 忽略节拍提示音异常，不影响节奏练习流程。
    }
  }
}

List<List<int>> previewNotes(
  Song song,
  int bpm,
  int start,
  int end, {
  double delayBeats = 0,
}) {
  final result = <List<int>>[];
  int ms(num beat) => ((beat + delayBeats) * 60000 / bpm).round();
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
    super.key,
    this.editor = false,
    this.fullscreen = false,
    this.detailHeader,
    this.mode = PlayerMode.preview,
  });
  final _RecorderPageState home;
  final Song song;
  final PlayerMode mode;
  final bool fullscreen;
  final Widget? detailHeader;
  final bool editor;
  bool get readOnly => mode == PlayerMode.sheet;
  @override
  State<_Preview> createState() => _PreviewState();
}

class _PreviewState extends State<_Preview> {
  static const _countInBeats = 4;
  static const _countInLeadSec = 0.3;

  final scroll = ScrollController();
  final viewportKey = GlobalKey();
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
  final manualPressed = List<bool>.filled(7, false);
  final keyFocus = FocusNode();
  late final highlights = List.generate(
    song.bars.length,
    (_) => ValueNotifier<int?>(null),
  );
  late final keys = List.generate(song.bars.length, (_) => GlobalKey());
  ({Size size, bool fullscreen})? sheetLayout;

  bool get practicing => !widget.editor && !widget.readOnly;
  final previewHint = ValueNotifier<int?>(null);
  final previewRunning = ValueNotifier(false);
  double? pausedBeat;
  List<SlicedNote> practiceNotes = const [];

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
  void keepReadingPosition(Size size) {
    final previous = sheetLayout;
    sheetLayout = (size: size, fullscreen: widget.fullscreen);
    if (previous == null || previous == sheetLayout) return;
    if (practicing && active >= 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _scrollToBar(active, relayout: true);
      });
      return;
    }
    if (!widget.readOnly || scroll.offset == 0) {
      return;
    }
    final frame = viewportKey.currentContext!.findRenderObject();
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
    if (practicing) practiceNotes = _sliceNotes();
    if (widget.mode == PlayerMode.wait) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _syncWaitHighlight());
    }
  }

  @override
  void didUpdateWidget(covariant _Preview oldWidget) {
    super.didUpdateWidget(oldWidget);
    practiceBars.clear();
    if (oldWidget.mode != widget.mode) {
      sheetLayout = null;
      pausedBeat = null;
      previewRunning.value = false;
      if (practicing) practiceNotes = _sliceNotes();
      _stopRhythm(notify: false);
      _clearHighlights();
      waitIndex = 0;
      waitMistakes = 0;
      waitWrongKey = null;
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
    previewHint.value = null;
  }

  void _scrollToBar(int bar, {bool relayout = false}) {
    if (bar < 0 || bar >= keys.length) return;
    final ctx = keys[bar].currentContext;
    if (ctx != null && !widget.editor) {
      // 对齐网页的 nearest，当前小节仍可读时不移动整页。
      final frame =
          viewportKey.currentContext!.findRenderObject()! as RenderBox;
      final box = ctx.findRenderObject()! as RenderBox;
      final y = box.localToGlobal(Offset.zero, ancestor: frame).dy;
      final top = widget.fullscreen ? 8.0 : 24.0;
      final bottom = frame.size.height - (widget.fullscreen ? 8 : 100);
      // 方向变化会经过多个中间尺寸，重排时按当前小节在新谱面中的位置直接定位。
      // 返回竖屏后若首屏能容下该小节，保留顶部切换栏。
      final delta = relayout
          ? y + box.size.height - bottom
          : y < top
          ? y - top
          : math.max(0.0, y + box.size.height - bottom);
      final target = (scroll.offset + delta).clamp(
        0.0,
        scroll.position.maxScrollExtent,
      );
      if (target == scroll.offset) return;
      if (relayout) {
        scroll.jumpTo(target);
      } else {
        scroll.animateTo(
          target,
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOut,
        );
      }
    } else if (ctx != null) {
      Scrollable.ensureVisible(
        ctx,
        alignment: 0.28,
        alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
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
    if (audio.position.value >= 0 && ModalRoute.isCurrentOf(context) == false) {
      return;
    }
    final pos = pausedBeat == null
        ? audio.position.value
        : from + (pausedBeat! * 60000 / bpm).round();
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
    previewHint.value = nextKey;
    previewRunning.value = audio.position.value >= 0;
    if (bar != active && bar >= 0) {
      _scrollToBar(bar);
    }
    active = bar;
  }

  // --- 跟弹（Wait）逻辑 ---
  void _syncWaitHighlight() {
    if (!mounted || widget.mode != PlayerMode.wait) return;
    if (waitIndex >= practiceNotes.length) {
      _clearHighlights();
      return;
    }
    final target = practiceNotes[waitIndex];
    _setHighlight(target.bar, target.originalIndex);
  }

  void _waitPress(int key) {
    if (waitIndex >= practiceNotes.length) return;
    final expected = practiceNotes[waitIndex];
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
    if (practiceNotes.isEmpty) return;
    audio.stop();
    _stopRhythm(notify: false);
    _rhythmSlice = practiceNotes;
    _rhythmTotalBeats = endBeat - startBeat;
    _rhythmClicksPlayed = 0;
    _rhythmClock = Stopwatch()..start();

    setState(() {
      rhythmPhase = 'playing';
      rhythmCursorBeat = -_countInBeats.toDouble();
      rhythmJudgments = List<NoteMark?>.filled(practiceNotes.length, null);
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
    previewHint.dispose();
    previewRunning.dispose();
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
          widget.home.t('请先停止自动演奏', '請先停止自動演奏', 'Stop auto-play first', '自動演奏を停止してください'),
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
    pausedBeat = null;
    practiceBars.clear();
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
      if (practicing) practiceNotes = _sliceNotes();
      waitIndex = 0;
      waitMistakes = 0;
      waitWrongKey = null;
    });
    if (widget.mode == PlayerMode.wait) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _syncWaitHighlight());
    }
  }

  void changeTempo(int tempo) {
    if (bpm != tempo) setState(() => bpm = tempo);
  }

  void pausePreview() {
    setState(() => pausedBeat = (audio.position.value - from) * bpm / 60000);
    audio.stop();
  }

  void stopPreview() {
    setState(() => pausedBeat = null);
    audio.stop();
    follow();
  }

  Future<void> play() async {
    final notes = previewNotes(song, bpm, from, to);
    final t = widget.home.t;
    if (notes.isEmpty) {
      widget.home.notice(t('选区没有音符', '選區沒有音符', 'No notes in selection', '選択範囲に音符がありません'));
      return;
    }
    try {
      await audio.play(
        notes,
        to - from,
        instrument: song.instrument,
        loop: loop,
        offset: from,
        resumeMs: pausedBeat == null
            ? 0
            : math.min(to - from - 1, (pausedBeat! * 60000 / bpm).round()),
      );
      if (mounted && pausedBeat != null) setState(() => pausedBeat = null);
    } on PlatformException {
      if (mounted) {
        widget.home.notice(
          t('请先停止自动演奏', '請先停止自動演奏', 'Stop auto-play first', '自動演奏を停止してください'),
        );
      }
    }
  }

  // 练习时每次落键只更新判定变化的小节。播放光标仍由 highlights 单独驱动。
  final practiceBars = <int, ({Map<int, NoteMark>? marks, Widget view})>{};

  Map<int, Map<int, NoteMark>> _currentMarks() {
    final result = <int, Map<int, NoteMark>>{};
    final wait = widget.mode == PlayerMode.wait;
    final count = wait ? waitIndex : rhythmJudgments.length;
    for (var i = 0; i < count; i++) {
      final mark = wait ? NoteMark.done : rhythmJudgments[i];
      if (mark == null) continue;
      final note = practiceNotes[i];
      (result[note.bar] ??= {})[note.originalIndex] = mark;
    }
    return result;
  }

  int? get practiceHint {
    if (widget.mode == PlayerMode.wait) {
      return waitIndex < practiceNotes.length
          ? practiceNotes[waitIndex].key
          : null;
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

  @override
  Widget build(BuildContext context) {
    final t = widget.home.t;
    final marks = _currentMarks();
    final countdownNum =
        widget.mode == PlayerMode.rhythm &&
            rhythmPhase == 'playing' &&
            rhythmCursorBeat != null &&
            rhythmCursorBeat! < 0
        ? (-rhythmCursorBeat!).ceil().clamp(1, _countInBeats)
        : null;

    final landscape = widget.fullscreen;
    final smallCells = widget.readOnly || widget.fullscreen;
    final screenWidth = MediaQuery.sizeOf(context).width;
    final grid = LayoutBuilder(
      builder: (ctx, bounds) {
        final columns = landscape
            ? 4
            : widget.readOnly
            ? (screenWidth >= 768 ? 4 : 2)
            : screenWidth >= 640
            ? 2
            : 1;
        final gap = smallCells ? 8.0 : 12.0;
        final unit = (bounds.maxWidth + gap) / columns;
        int span(List<List<SheetStep>> bar) => bar.length > 10
            ? columns
            : bar.length > 6
            ? math.min(2, columns)
            : 1;

        // 与网页网格一样，超过剩余列数就换行，短行保留空位。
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
        Widget bar(int i) {
          final localMarks = marks[i];
          final cached = practiceBars[i];
          if (cached != null && mapEquals(cached.marks, localMarks)) {
            return cached.view;
          }
          final view = ValueListenableBuilder(
            key: keys[i],
            valueListenable: highlights[i],
            builder: (_, int? note, _) => _Bar(
              landscape: landscape,
              wrapCount: math.max(
                1,
                ((unit * span(song.measures[i]) -
                            gap -
                            (landscape
                                ? 12
                                : smallCells
                                ? 8
                                : 16) +
                            (smallCells ? 4 : 6)) /
                        (smallCells ? 52 : 70))
                    .floor(),
              ),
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
              dimmed:
                  !widget.readOnly &&
                  first != null &&
                  (i < first! || i > last!),
              activeNote: note,
              marks: localMarks,
              onTap: widget.readOnly ? null : () => range(i),
            ),
          );
          if (practicing) {
            practiceBars[i] = (marks: localMarks, view: view);
          }
          return view;
        }

        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: gap,
          children: [
            for (final row in rows)
              if (columns == 1)
                bar(row.single)
              else
                IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: gap,
                    children: [
                      for (final i in row)
                        SizedBox(
                          width: unit * span(song.measures[i]) - gap,
                          child: bar(i),
                        ),
                    ],
                  ),
                ),
          ],
        );
      },
    );
    if (widget.editor) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ValueListenableBuilder(
            valueListenable: audio.ready,
            builder: (_, ready, _) => ValueListenableBuilder(
              valueListenable: previewRunning,
              builder: (_, running, _) => Wrap(
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 12,
                runSpacing: 8,
                children: [
                  Chunky(
                    label: ready == false
                        ? t('重试', '重試', 'Retry', '再試行')
                        : ready == null
                        ? t('音色加载中…', '音色載入中…', 'Loading…', '読込中…')
                        : running
                        ? t('停止试听', '停止試聽', 'Stop', '停止')
                        : t('试听当前谱面', '試聽目前譜面', 'Play score', '楽譜を試聴'),
                    height: 44,
                    fontSize: 14,
                    icon: ready == false
                        ? Icons.refresh_rounded
                        : running
                        ? Icons.stop_rounded
                        : Icons.play_arrow_rounded,
                    tone: running ? Tone.white : Tone.peach,
                    onPressed: ready == false
                        ? audio.prepare
                        : ready == null
                        ? null
                        : running
                        ? audio.stop
                        : play,
                  ),
                  InkWell(
                    onTap: running ? null : () => setState(() => loop = !loop),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Checkbox(
                          value: loop,
                          activeColor: peach,
                          visualDensity: VisualDensity.compact,
                          onChanged: running
                              ? null
                              : (checked) => setState(() => loop = checked!),
                        ),
                        Text(
                          t('循环试听', '循環試聽', 'Loop', 'ループ'),
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            color: running ? softInk : ink,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (first != null) ...[
                    Text(
                      first == last
                          ? t(
                              '第 ${first! + 1} 小节',
                              '第 ${first! + 1} 小節',
                              'Bar ${first! + 1}',
                              '第${first! + 1}小節',
                            )
                          : t(
                              '第 ${first! + 1}–${last! + 1} 小节',
                              '第 ${first! + 1}–${last! + 1} 小節',
                              'Bars ${first! + 1}–${last! + 1}',
                              '第${first! + 1}〜${last! + 1}小節',
                            ),
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: orange,
                      ),
                    ),
                    _pageLink(
                      t('恢复全曲', '恢復全曲', 'Full song', '全曲に戻す'),
                      clearRange,
                      compact: true,
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          grid,
        ],
      );
    }

    final countdown = countdownNum == null
        ? null
        : IgnorePointer(
            child: Center(
              child: TweenAnimationBuilder<double>(
                key: ValueKey(countdownNum),
                tween: Tween(begin: .6, end: 1),
                curve: Curves.easeOutBack,
                duration: const Duration(milliseconds: 250),
                builder: (_, scale, child) =>
                    Transform.scale(scale: scale, child: child),
                child: Container(
                  width: screenWidth >= 640 ? 112 : 96,
                  height: screenWidth >= 640 ? 112 : 96,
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
                    style: TextStyle(
                      fontSize: screenWidth >= 640 ? 60 : 48,
                      height: 1,
                      fontWeight: FontWeight.w900,
                      color: peach,
                    ),
                  ),
                ),
              ),
            ),
          );
    final body = LayoutBuilder(
      builder: (_, bounds) {
        keepReadingPosition(bounds.biggest);
        return ValueListenableBuilder(
          valueListenable: audio.ready,
          builder: (_, bool? ready, _) =>
              _PracticePad(this, grid, countdown, ready),
        );
      },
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
    pausedBeat = null;
    practiceBars.clear();
    audio.stop();
    _stopRhythm(notify: false);
    _clearHighlights();
    setState(() {
      first = last = null;
      if (practicing) practiceNotes = _sliceNotes();
      waitIndex = 0;
      waitMistakes = 0;
      waitWrongKey = null;
    });
    if (widget.mode == PlayerMode.wait) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _syncWaitHighlight());
    }
  }
}
