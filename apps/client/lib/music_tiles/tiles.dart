part of '../main.dart';

class _InstrumentPicker extends StatelessWidget {
  const _InstrumentPicker(this.home, this.value, this.onChanged);
  final _RecorderPageState home;
  final Instrument value;
  final ValueChanged<Instrument> onChanged;
  @override
  Widget build(BuildContext context) => Row(
    spacing: 5,
    children: [
      for (final i in Instrument.values)
        Expanded(
          child: TextButton(
            style: TextButton.styleFrom(
              backgroundColor: value == i ? ink : Colors.white,
              foregroundColor: value == i ? Colors.white : ink,
              padding: const EdgeInsets.all(6),
            ),
            onPressed: () => onChanged(i),
            child: FittedBox(
              child: Text(
                home.instrumentName(i),
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
          ),
        ),
    ],
  );
}

class _TileKeys extends StatelessWidget {
  const _TileKeys({this.onTap});
  final ValueChanged<int>? onTap;
  @override
  Widget build(BuildContext context) => Row(
    spacing: 2,
    children: [
      for (int i = 0; i < 8; i++)
        Expanded(
          child: InkWell(
            onTap: onTap == null ? null : () => onTap!(i),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                AspectRatio(
                  aspectRatio: 1,
                  child: CustomPaint(painter: _TileFace(i)),
                ),
                Text(
                  i == 7 ? "1̇" : tileSymbols[i],
                  style: const TextStyle(fontWeight: FontWeight.w800),
                ),
              ],
            ),
          ),
        ),
    ],
  );
}

void _drawLabel(
  Canvas c,
  String text,
  double x,
  double y,
  double size,
  Color color, {
  double? maxWidth,
}) {
  final p = TextPainter(
    text: TextSpan(
      text: text,
      style: TextStyle(
        fontWeight: FontWeight.w900,
        color: color,
        fontSize: size,
      ),
    ),
    textDirection: TextDirection.ltr,
    maxLines: 1,
    ellipsis: "…",
  )..layout(maxWidth: maxWidth ?? double.infinity);
  p.paint(c, Offset(x - p.width / 2, y - p.height / 2));
  p.dispose();
}

class _TileFace extends CustomPainter {
  const _TileFace(this.index);
  final int index;
  static const colors = [
    (0xffffc3cc, 0xffcb526a),
    (0xffe5cafa, 0xff9260bc),
    (0xffb7d8ff, 0xff477ec4),
    (0xff9ae6dc, 0xff218c89),
    (0xffb0d9dc, 0xff437f8c),
    (0xfff2e6a3, 0xffab8835),
    (0xffffce71, 0xffc47524),
    (0xffffaaa3, 0xffb63450),
  ];
  @override
  void paint(Canvas c, Size size) {
    c.save();
    c.scale(size.width / 100);
    final base = Color(colors[index].$1), tone = Color(colors[index].$2);
    void slab(double x, double y, double h, Color color) {
      c.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTWH(x, y, 100 - x * 2, h),
          Radius.circular(x < 5 ? 6 : 3),
        ),
        Paint()..color = color,
      );
    }

    slab(2, 6, 93, tone);
    slab(2, 4, 92, base);
    slab(2, 2, 90, Colors.white);
    slab(3, 3, 88, base);
    slab(7, 7, 80, tone.withValues(alpha: .5));
    slab(9, 9, 76, Color.lerp(cream, base, .34)!);
    final brush = Paint()
      ..color = tone
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    c.translate(50, 47);
    for (int j = 0; j < 24; j++) {
      if (j % 6 == 3) continue;
      final a = j * math.pi / 12;
      final y = -34 / math.max(math.cos(a).abs(), math.sin(a).abs());
      c.save();
      c.rotate(a);
      c.drawLine(Offset(-1, y), Offset(1, y + 4), brush);
      c.restore();
    }
    for (final x in [-31.0, 29.0]) {
      c.save();
      c.translate(x, -26);
      c.rotate(-.25);
      c.drawOval(const Rect.fromLTWH(-7, 0, 8, 6), brush);
      c.drawLine(const Offset(0, 3), const Offset(0, -6), brush);
      c.drawLine(const Offset(0, -6), const Offset(5, -4), brush);
      c.restore();
    }
    final pts = List.generate(
      10,
      (i) =>
          Offset.fromDirection((i * 2 - 5) * math.pi / 10, i.isEven ? 34 : 23),
    );
    final start = (pts[0] + pts[9]) / 2;
    final path = Path()..moveTo(start.dx, start.dy);
    for (int i = 0; i < 10; i++) {
      final p = pts[i], next = (p + pts[(i + 1) % 10]) / 2;
      path.quadraticBezierTo(p.dx, p.dy, next.dx, next.dy);
    }
    path.close();
    c.drawPath(path, Paint()..color = const Color(0xfffffdf0));
    c.drawPath(
      path,
      brush
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4,
    );
    _drawLabel(
      c,
      const ['do', 're', 'mi', 'fa', 'so', 'la', 'ti', 'do'][index],
      0,
      0,
      23,
      tone,
    );
    if (index == 7) {
      c.drawCircle(
        const Offset(0, -15),
        3.5,
        brush..style = PaintingStyle.fill,
      );
    }
    c.restore();
  }

  @override
  bool shouldRepaint(_TileFace oldDelegate) => oldDelegate.index != index;
}

class _BoardPainter extends CustomPainter {
  _BoardPainter(
    this.board,
    this.active,
    this.start,
    this.end, {
    this.scale = 1,
    this.press,
    this.feet = const {},
    this.origin = Offset.zero,
  });
  final TileBoard board;
  final int active;
  final String? start;
  final String end;
  final double scale;
  static const cell = 48.0;
  final Offset origin;
  final Set<int> feet;
  final ({int step, int? side})? press;
  final spots = <({int step, Offset pos, bool across, List<int> tiles})>[];

  ({int step, int? side, List<int> keys})? hit(Offset point) {
    for (final spot in spots) {
      final delta = ((point - origin) / scale - spot.pos) / cell;
      final along = spot.across ? delta.dx : delta.dy,
          cross = spot.across ? delta.dy : delta.dx;
      if (cross < 0 || cross >= 1 || along < 0 || along >= spot.tiles.length) {
        continue;
      }
      final side = spot.tiles.length == 2 && (along - 1).abs() < .2
          ? null
          : along.floor();
      return (
        step: spot.step,
        side: side,
        keys: side == null ? spot.tiles : [spot.tiles[side]],
      );
    }
    return null;
  }

  @override
  void paint(Canvas c, Size size) {
    spots.clear();
    if (size.isEmpty) return;
    c.save();
    c.clipRect(Offset.zero & size);
    c.drawRect(
      Offset.zero & size,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xfffff9ee), Color(0xfff4edf9)],
        ).createShader(Offset.zero & size),
    );
    c.translate(origin.dx, origin.dy);
    c.scale(scale);
    final rect = c.getLocalClipBounds();
    const grid = cell / 2;
    const pad = 36.0;
    final line = Paint();
    final x0 = ((rect.left - pad) / grid).floor(),
        y0 = ((rect.top - pad) / grid).floor();
    final x1 = ((rect.right - pad) / grid).ceil(),
        y1 = ((rect.bottom - pad) / grid).ceil();
    for (int x = x0; x <= x1; x++) {
      line
        ..color = Color(x.isEven ? 0x429784ad : 0x219784ad)
        ..strokeWidth = x.isEven ? 1.4 : 1;
      c.drawLine(
        Offset(pad + x * grid, rect.top),
        Offset(pad + x * grid, rect.bottom),
        line,
      );
    }
    for (int y = y0; y <= y1; y++) {
      line
        ..color = Color(y.isEven ? 0x429784ad : 0x219784ad)
        ..strokeWidth = y.isEven ? 1.4 : 1;
      c.drawLine(
        Offset(rect.left, pad + y * grid),
        Offset(rect.right, pad + y * grid),
        line,
      );
      if (y.isEven) {
        for (int x = x0; x <= x1; x++) {
          if (x.isEven) {
            c.drawCircle(Offset(pad + x * grid, pad + y * grid), 1.7, line);
          }
        }
      }
    }
    line
      ..color = const Color(0xffad91ba)
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    final path = board.path;
    for (int i = 1; i < path.length; i++) {
      final a = path[i - 1], b = path[i];
      final from = Offset(pad + a.x * grid, pad + a.y * grid);
      final dir = Offset(
        (b.x - a.x).sign.toDouble(),
        (b.y - a.y).sign.toDouble(),
      );
      final length = (b.step - a.step) * grid;
      for (double d = 0; d < length; d += 11) {
        c.drawLine(from + dir * d, from + dir * math.min(length, d + 5), line);
      }
    }
    for (final item in board.spots) {
      if (item.x + 4 < x0 || item.x > x1 || item.y + 4 < y0 || item.y > y1) {
        continue;
      }
      final pos = Offset(pad + item.x * grid, pad + item.y * grid);
      final step = item.step, across = item.across, ordered = item.tiles;
      c.save();
      c.translate(pos.dx, pos.dy);
      spots.add((step: step, pos: pos, across: across, tiles: ordered));
      for (final (side, tile) in ordered.indexed) {
        final down =
            feet.contains(step * 2 + side) ||
            step == press?.step && (press?.side == null || press?.side == side);
        c.save();
        c.translate(
          across ? side * cell : 0,
          (across ? 0.0 : side * cell) + (down ? 2.5 : 0),
        );
        _TileFace(tile).paint(c, const Size.square(cell));
        if (down || active == step) {
          final border = RRect.fromRectAndRadius(
            const Rect.fromLTWH(1, 1, 46, 46),
            const Radius.circular(6),
          );
          c.drawRRect(border, Paint()..color = const Color(0x55fff3b6));
          c.drawRRect(
            border,
            Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = 2.5
              ..color = const Color(0xffff994d),
          );
        }
        c.restore();
      }
      c.restore();
    }
    for (final (i, p) in path.indexed) {
      final px = pad + p.x * grid, py = pad + p.y * grid;
      if (i == 0 || i == path.length - 1) {
        final label = i == 0 ? start : end;
        if (label == null) continue;
        final cy = py + (i == 0 || path[i - 1].y < p.y ? 1 : -1) * (grid + 17);
        c.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset(px, cy), width: 74, height: 24),
            const Radius.circular(12),
          ),
          Paint()..color = Color(i == 0 ? 0xffffdbbc : 0xffe8dcf5),
        );
        _drawLabel(c, label, px, cy, 12, const Color(0xff564263));
      } else if (i.isOdd) {
        final x = px + grid * 3,
            y = py + (p.y < path[i - 1].y ? -1 : 1) * (grid * 2 + 9);
        c.drawLine(Offset(x - 9, y), Offset(x + 1, y), line);
        c.drawPath(
          Path()
            ..moveTo(x + 9, y)
            ..lineTo(x + 1, y - 5)
            ..lineTo(x + 1, y + 5)
            ..close(),
          line,
        );
      }
    }
    c.restore();
  }

  @override
  bool shouldRepaint(_BoardPainter oldDelegate) => true;
}

Future<void> _tapTiles(PreviewAudio audio, List<int> keys, int duration, {bool hold = false}) {
  if (defaultTargetPlatform == TargetPlatform.android || isWindowsPlatform) {
    return controls.invokeMethod<void>('tapTiles', {
      'keys': keys,
      'duration': hold ? 0 : duration,
    });
  }
  return audio.play(
    [for (final key in keys) [key, 0, duration]],
    duration + 100,
    holdTiles: hold,
    instrument: Instrument.musicTiles,
    audition: true,
  );
}

class _TilePlayer extends StatefulWidget {
  const _TilePlayer(
    this.home,
    this.song, {
    this.fullscreen = false,
    this.recorderPlan,
    this.onFullscreen,
  });
  final bool fullscreen;
  final TilePlan? recorderPlan;
  final VoidCallback? onFullscreen;
  final _RecorderPageState home;
  final Song song;
  @override
  State<_TilePlayer> createState() => _TilePlayerState();
}

class _TilePlayerState extends State<_TilePlayer> {
  _RecorderPageState get home => widget.home;
  Song get song => widget.song;
  final transform = TransformationController();
  bool score = false, snake = true;
  int? width;

  bool alignStart = true;
  ({int step, int? side})? press;
  final fingers = <int>{};
  Offset? down;
  late final AppLifecycleListener lifecycle;
  @override
  void initState() {
    super.initState();
    lifecycle = AppLifecycleListener(onInactive: releaseTiles);
  }

  void releaseTiles() {
    if (press == null) return;
    setState(() => press = null);
    controls.invokeMethod<void>('releaseTiles');
  }

  void lift(PointerEvent event) {
    fingers.remove(event.pointer);
    releaseTiles();
  }

  @override
  void didUpdateWidget(_TilePlayer oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.fullscreen != widget.fullscreen) {
      alignStart = true;
      transform.value = Matrix4.identity();
    }
  }

  Movement movement = Movement.auto;
  late int speed = song.bpm;
  late TilePlan plan = widget.recorderPlan ?? TilePlan(song, speed, movement);
  late TileBoard map = TileBoard(plan, snake ? (width ?? tileSpan) : null);
  String get start => home.t("起点", "Start", "スタート");
  String get end => home.t("终点", "End", "ゴール");
  String mode(Movement m) => switch (m) {
    Movement.auto => home.t("自动", "Auto", "自動"),
    Movement.walk => home.t("普通走", "Walk", "歩く"),
    Movement.run => home.t("普通跑", "Run", "走る"),
    Movement.sprint => home.t("冲刺", "Sprint", "ダッシュ"),
  };
  String get details {
    final t = home.t;
    final count = song.notes.length;
    return [
      t("$count 块地砖", "$count tiles", "タイル $count 枚"),
      t("${plan.length} 格", "${plan.length} cells", "${plan.length} マス"),
      mode(plan.mode),
      "≈ ${plan.bpm.round()} BPM",
    ].join(" · ");
  }

  String get materials => [
    for (int i = 0; i < 8; i++)
      if (plan.counts[i] > 0) "${tileSymbols[i]} × ${plan.counts[i]}",
  ].join("     ");

  @override
  void dispose() {
    lifecycle.dispose();
    if (press != null) controls.invokeMethod<void>('releaseTiles');
    transform.dispose();
    super.dispose();
  }

  void update(VoidCallback change) {
    releaseTiles();
    home.audio.stop();
    transform.value = Matrix4.identity();
    setState(() {
      change();
      plan = widget.recorderPlan ?? TilePlan(song, speed, movement);
      map = TileBoard(plan, snake ? (width ?? tileSpan) : null);
      alignStart = true;
    });
  }

  Future<void> play() async {
    releaseTiles();
    final duration = score
        ? (song.beats * 60000 / song.bpm).round()
        : plan.length * plan.ms;
    try {
      await home.audio.play(
        score ? previewNotes(song, song.bpm, 0, duration) : plan.notes,
        duration + 100,
        instrument: song.instrument,
      );
    } on PlatformException {
      if (mounted) {
        home.notice(home.t("无法试听", "Playback unavailable", "再生できません"));
      }
    }
  }

  Future<void> export() async {
    final t = home.t;
    final recorder = ui.PictureRecorder(), c = Canvas(recorder);
    // 只缩放地图。标题、材料和署名保持可读，整张 PNG 不超过 1600 万像素。
    const maxEdge = 16384, pixels = 16000000, header = 184;
    final boardWidth = map.cols * 24 + 72, boardHeight = map.rows * 24 + 72;
    final aspect = boardWidth / boardHeight;
    final w = math.min(boardWidth * 2, math.sqrt(pixels * aspect).floor()).clamp(900, maxEdge);
    final maxHeight = math.min(maxEdge, pixels ~/ w) - header;
    final ratio = math.min(w / boardWidth, maxHeight / boardHeight).clamp(0.0, 2.0);
    final h = (boardHeight * ratio).ceil();
    c.drawColor(cream, BlendMode.src);
    _drawLabel(c, song.title, w / 2, 31, 24, ink, maxWidth: w - 32);
    _drawLabel(
      c,
      "${snake ? t('折返', 'Zigzag', '折り返し') : t('直线', 'Straight', '直線')} · $details",
      w / 2,
      66,
      18,
      ink,
    );
    _drawLabel(c, materials, w / 2, 96, 16, ink);
    _drawLabel(
      c,
      [
        song.author,
        "布谷小调",
        if (!song.local && song.id != 'draft') "$site/song?id=${song.id}",
      ].where((v) => v.isNotEmpty).toSet().join("  ·  "),
      w / 2,
      h + 152,
      15,
      ink,
      maxWidth: w - 24,
    );
    c.save();
    c.translate(0, 120);
    final size = Size(w.toDouble(), h.toDouble());
    c.clipRect(Offset.zero & size);
    _BoardPainter(
      map,
      -1,
      start,
      end,
      scale: ratio,
      origin: Offset((w - boardWidth * ratio) / 2, 0),
    ).paint(c, size);
    c.restore();
    final picture = recorder.endRecording();
    final image = await picture.toImage(w, h + header);
    picture.dispose();
    final data = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    if (!mounted) return;
    try {
      final bytes = data!.buffer.asUint8List();
      final saved = await controls.invokeMethod<bool>(
        "saveLayout",
        isWindowsPlatform
            ? {
                'bytes': bytes,
                'filename': sanitizeExportFilename(song.title, 'png'),
                'ext': 'png',
              }
            : bytes,
      );
      if (saved == true && mounted) {
        home.notice(t("摆放图已保存", "Layout saved", "保存しました"));
      }
    } on PlatformException {
      if (mounted) home.notice(t("保存失败", "Save failed", "保存できませんでした"));
    }
  }

  double get boardHeight => map.rows * 24.0 + 72;

  Future<void> audition(List<int> keys, {bool hold = false}) async {
    final duration = hold ? 60 : 450;
    try {
      await _tapTiles(home.audio, keys, duration, hold: hold);
    } on PlatformException {
      if (mounted) {
        home.notice(home.t("无法试听", "Playback unavailable", "再生できません"));
      }
    }
  }

  Future<void> tryTiles() async {
    releaseTiles();
    await home.audio.stop();
    if (!mounted) return;
    if (!widget.fullscreen && !isDesktopPlatform) {
      SystemChrome.setPreferredOrientations([
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]);
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    }
    await Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => _TileGame(home, map, song.title)),
    );
    home.audio.stop();
    if (!widget.fullscreen && !isDesktopPlatform) {
      SystemChrome.setPreferredOrientations([]);
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    }
  }

  Widget board(double progress) => LayoutBuilder(
    builder: (context, box) {
      final step = progress.floor();
      final boardWidth = map.cols * 24 + 72;
      final fit = math
          .min(box.maxWidth / boardWidth, box.maxHeight / boardHeight)
          .clamp(.54, 1.5);
      final size = Size(
        math.max(box.maxWidth, boardWidth * fit),
        math.max(box.maxHeight, boardHeight * fit),
      );
      final origin = Offset(
        (size.width - boardWidth * fit) / 2,
        (size.height - boardHeight * fit) / 2,
      );
      final painter = _BoardPainter(
        map,
        step,
        start,
        end,
        scale: fit,
        origin: origin,
        press: press,
      );
      if (step >= 0 || alignStart) {
        final focus = step >= 0 ? step : 0;
        alignStart = false;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (!mounted || score) return;
          final pos = map.position(focus);
          final scale = transform.value.getMaxScaleOnAxis();
          final tr = transform.value.getTranslation();
          final x = (origin.dx + (36 + pos.x * 24) * fit) * scale,
              y = (origin.dy + (36 + pos.y * 24) * fit) * scale;
          double follow(
            double p,
            double translation,
            double viewport,
            double extent,
          ) {
            if (p + translation > viewport - 24 || p + translation < 24) {
              return (viewport / 2 - p).clamp(
                math.min(0.0, viewport - extent * scale),
                0.0,
              );
            }
            return translation;
          }

          transform.value = transform.value.clone()
            ..setTranslationRaw(
              follow(x, tr.x, box.maxWidth, size.width),
              follow(y, tr.y, box.maxHeight, size.height),
              0,
            );
        });
      }
      return ClipRRect(
        borderRadius: BorderRadius.circular(18),
        child: ColoredBox(
          color: const Color(0xfff4edf9),
          child: InteractiveViewer(
            transformationController: transform,
            constrained: false,
            minScale: 1,
            maxScale: 4,
            child: Listener(
              behavior: HitTestBehavior.opaque,
              onPointerDown: (e) {
                fingers.add(e.pointer);
                if (fingers.length > 1) {
                  releaseTiles();
                  return;
                }
                final hit = painter.hit(e.localPosition);
                if (hit == null) return;
                down = e.position;
                setState(() => press = (step: hit.step, side: hit.side));
                audition(hit.keys, hold: true);
              },
              onPointerMove: (e) {
                if (press != null && (e.position - down!).distance >= 6) {
                  releaseTiles();
                }
              },
              onPointerUp: lift,
              onPointerCancel: lift,
              onPointerSignal: (_) => releaseTiles(),
              child: Stack(
                children: [
                  CustomPaint(size: size, painter: painter),
                  if (step >= 0)
                    _yuno(
                      origin +
                          (const Offset(36, 36) + map.pointAt(progress) * 24) *
                              fit,
                      44 * fit,
                      progress,
                    ),
                ],
              ),
            ),
          ),
        ),
      );
    },
  );
  void settings() {
    final t = home.t;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (context) => StatefulBuilder(
        builder: (context, refresh) {
          void apply(VoidCallback change) {
            update(change);
            refresh(() {});
          }

          return SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    t("摆放设置", "Layout settings", "配置設定"),
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final m in Movement.values)
                        ChoiceChip(
                          label: Text(mode(m)),
                          selected: movement == m,
                          onSelected: (_) => apply(() => movement = m),
                        ),
                    ],
                  ),
                  Row(
                    children: [
                      Text("$speed BPM"),
                      Expanded(
                        child: Slider(
                          value: speed.toDouble(),
                          min: math.min(20, song.bpm).toDouble(),
                          max: math.max(400, song.bpm).toDouble(),
                          onChanged: (v) => apply(() => speed = v.round()),
                        ),
                      ),
                    ],
                  ),
                  _SheetSwitch(
                    labels: [
                      t("直线", "Straight", "直線"),
                      t("折返", "Zigzag", "折り返し"),
                    ],
                    second: snake,
                    onChanged: (v) => apply(() => snake = v),
                  ),
                  if (snake)
                    Row(
                      children: [
                        Text(
                          "${t('目标列长', 'Column', '列の長さ')} ${width ?? tileSpan}",
                        ),
                        Expanded(
                          child: Slider(
                            value: (width ?? tileSpan).toDouble(),
                            min: 8,
                            max: 48,
                            divisions: 40,
                            onChanged: (v) => apply(() => width = v.round()),
                          ),
                        ),
                        TextButton(
                          onPressed: width == null
                              ? null
                              : () => apply(() => width = null),
                          child: Text(mode(Movement.auto)),
                        ),
                      ],
                    ),

                  Text(
                    details,
                    style: const TextStyle(color: softInk, fontSize: 13),
                  ),
                  if (plan.bpm < speed - .001)
                    Text(
                      t(
                        "音符较密，已降低试听速度。",
                        "Tempo reduced to fit every note.",
                        "全音を配置するためテンポを下げました。",
                      ),
                    ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Widget get layout => ValueListenableBuilder(
    valueListenable: home.audio.position,
    builder: (_, int ms, child) => board(
      ms < 0 || ms >= plan.length * plan.ms
          ? -1
          : math.min(ms / plan.ms, plan.length - 1.0),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final t = home.t;
    final count = song.notes.length;
    final trial =
        !score &&
        (defaultTargetPlatform == TargetPlatform.android || isWindowsPlatform);
    final narrow = trial && MediaQuery.sizeOf(context).width < 500;
    final buttons = <Widget>[
      if (trial) ...[
        FilledButton.icon(
          style: FilledButton.styleFrom(
            backgroundColor: ink,
            foregroundColor: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 12),
          ),
          onPressed: tryTiles,
          icon: const Icon(Icons.sports_esports_outlined),
          label: Text(t('试玩', 'Try', '試遊')),
        ),
        const SizedBox(width: 8),
      ],
      ValueListenableBuilder(
        valueListenable: home.audio.position,
        builder: (_, int ms, child) => FilledButton.icon(
          style: FilledButton.styleFrom(
            backgroundColor: peach,
            foregroundColor: ink,
            padding: const EdgeInsets.symmetric(horizontal: 12),
          ),
          icon: Icon(ms < 0 ? Icons.play_arrow_rounded : Icons.stop_rounded),
          label: Text(
            ms >= 0 ? t("停止", "Stop", "停止") : t("试听", "Listen", "試聴"),
          ),
          onPressed: ms >= 0 ? home.audio.stop : play,
        ),
      ),
    ];
    return Column(
      children: [
        Row(
          children: [
            if (widget.fullscreen) ...[
              IconButton(
                tooltip: t("退出全屏", "Exit fullscreen", "全画面を終了"),
                onPressed: () => Navigator.pop(context),
                icon: const Icon(Icons.arrow_back_rounded),
              ),
              Expanded(
                child: Text(
                  song.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontWeight: FontWeight.w900),
                ),
              ),
            ] else
              Expanded(
                child: _SheetSwitch(
                  labels: [t("摆放图", "Layout", "配置図"), t("曲谱", "Score", "楽譜")],
                  second: score,
                  onChanged: (next) => update(() => score = next),
                ),
              ),
            if (!score && widget.recorderPlan == null)
              IconButton(
                tooltip: t("摆放设置", "Layout settings", "配置設定"),
                onPressed: settings,
                icon: const Icon(Icons.tune_rounded),
              ),
            if (!widget.fullscreen && widget.onFullscreen != null)
              IconButton(
                tooltip: t("全屏", "Fullscreen", "全画面"),
                onPressed: widget.onFullscreen,
                icon: const Icon(Icons.fullscreen_rounded),
              ),
            if (!narrow) ...buttons,
          ],
        ),
        if (narrow)
          Row(mainAxisAlignment: MainAxisAlignment.end, children: buttons),
        const SizedBox(height: 8),
        if (widget.fullscreen && !score)
          Expanded(child: layout)
        else
          Expanded(
            child: CustomScrollView(
              slivers: [
                if (!score)
                  SliverList.list(
                    children: [
                      SizedBox(
                        height: math.min(
                          math.min(
                            345.0,
                            MediaQuery.sizeOf(context).height * .5,
                          ),
                          boardHeight * 1.3,
                        ),
                        child: layout,
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              t("$count 块地砖", "$count tiles", "タイル $count 枚"),
                              style: const TextStyle(
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                          ),
                          TextButton.icon(
                            icon: const Icon(Icons.file_download_outlined),
                            label: Text(t("保存", "Save", "保存")),
                            onPressed: export,
                          ),
                        ],
                      ),

                      Wrap(
                        spacing: 14,
                        runSpacing: 6,
                        children: [
                          for (int i = 0; i < 8; i++)
                            if (plan.counts[i] > 0)
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  CustomPaint(
                                    size: const Size.square(36),
                                    painter: _TileFace(i),
                                  ),
                                  Text(
                                    " × ${plan.counts[i]}",
                                    style: const TextStyle(
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ],
                              ),
                        ],
                      ),
                      const SizedBox(height: 12),
                    ],
                  )
                else
                  SliverList.builder(
                    itemCount: song.measures.length,
                    itemBuilder: (context, i) {
                      final beats = song.measures[i];
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: ValueListenableBuilder(
                          valueListenable: home.audio.position,
                          builder: (_, int ms, child) {
                            final beat = ms * song.bpm / 60000,
                                from = song.bars[i];
                            final active =
                                beat >= from && beat < from + beats.length
                                ? song.notes.indexWhere(
                                    (n) => beat >= n[1] && beat < n[2],
                                  )
                                : -1;
                            return _Bar(
                              beats: beats,
                              letters: false,
                              instrument: song.instrument,
                              index: i,
                              selected: false,
                              activeNote: active < 0 ? null : active,
                              instantHighlight: true,
                              compact: false,
                              onTap: null,
                              onTilePress: (step) {
                                final index = step.noteIndex!;
                                audition([
                                  song.notes[index][0].toInt(),
                                  if (step.symbol.startsWith('('))
                                    song.notes[index + 1][0].toInt(),
                                ]);
                              },
                            );
                          },
                        ),
                      );
                    },
                  ),
                if (!widget.fullscreen)
                  if (song.data['blueprint_codes'] case final List codes)
                    SliverList.list(
                      children: [
                        Text(
                          t("蓝图码", "Blueprints", "設計図コード"),
                          style: const TextStyle(fontWeight: FontWeight.w900),
                        ),
                        for (final code in codes)
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: Text(code),
                            trailing: const Icon(Icons.copy),
                            onTap: () async {
                              await Clipboard.setData(
                                ClipboardData(text: code),
                              );
                              if (mounted) {
                                home.notice(t("已复制", "Copied", "コピーしました"));
                              }
                            },
                          ),
                      ],
                    ),
              ],
            ),
          ),
      ],
    );
  }
}
