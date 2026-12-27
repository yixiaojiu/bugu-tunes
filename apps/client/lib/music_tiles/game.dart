part of '../main.dart';

Widget _yuno(Offset foot, double size, double distance, {double tilt = 0}) {
  final bounce = math.sin(distance * 2.4).abs() * size * .09;
  return Positioned(
    left: foot.dx - size / 2,
    top: foot.dy - size,
    width: size,
    height: size * 1.1,
    child: IgnorePointer(
      child: Stack(
        alignment: Alignment.bottomCenter,
        children: [
          Container(
            width: size * .65,
            height: size * .2,
            decoration: BoxDecoration(
              color: const Color(0x46463359),
              borderRadius: BorderRadius.circular(size),
            ),
          ),
          Positioned(
            bottom: size * .1 + bounce,
            child: Transform.rotate(
              angle: tilt,
              child: Image.asset(
                'assets/yuno/player.webp',
                width: size,
                height: size,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

class _TileGame extends StatefulWidget {
  const _TileGame(this.home, this.board, this.title);
  final _RecorderPageState home;
  final TileBoard board;
  final String title;

  @override
  State<_TileGame> createState() => _TileGameState();
}

class _TileGameState extends State<_TileGame>
    with SingleTickerProviderStateMixin {
  static const radius = 56.0;
  static final _handledKeys = <LogicalKeyboardKey>{
    LogicalKeyboardKey.keyW,
    LogicalKeyboardKey.keyA,
    LogicalKeyboardKey.keyS,
    LogicalKeyboardKey.keyD,
    LogicalKeyboardKey.arrowUp,
    LogicalKeyboardKey.arrowDown,
    LogicalKeyboardKey.arrowLeft,
    LogicalKeyboardKey.arrowRight,
    LogicalKeyboardKey.shiftLeft,
    LogicalKeyboardKey.shiftRight,
    LogicalKeyboardKey.space,
    LogicalKeyboardKey.controlLeft,
    LogicalKeyboardKey.controlRight,
  };
  late final Ticker ticker;
  late final AppLifecycleListener lifecycle;
  late Offset foot;
  Offset axis = Offset.zero;
  double distance = 0;
  Duration last = Duration.zero;
  int? stick, dash;
  final pressedKeys = <LogicalKeyboardKey>{};
  Map<int, int> hits = {};
  Offset get spawn => widget.board.pointAt(0) + const Offset(0, 3);

  bool get _keySprint =>
      pressedKeys.contains(LogicalKeyboardKey.shiftLeft) ||
      pressedKeys.contains(LogicalKeyboardKey.shiftRight);

  bool get _keyWalk =>
      pressedKeys.contains(LogicalKeyboardKey.space) ||
      pressedKeys.contains(LogicalKeyboardKey.controlLeft) ||
      pressedKeys.contains(LogicalKeyboardKey.controlRight);

  Offset get _keyAxis {
    var dx = 0.0, dy = 0.0;
    if (pressedKeys.contains(LogicalKeyboardKey.keyA) ||
        pressedKeys.contains(LogicalKeyboardKey.arrowLeft)) {
      dx -= 1;
    }
    if (pressedKeys.contains(LogicalKeyboardKey.keyD) ||
        pressedKeys.contains(LogicalKeyboardKey.arrowRight)) {
      dx += 1;
    }
    if (pressedKeys.contains(LogicalKeyboardKey.keyW) ||
        pressedKeys.contains(LogicalKeyboardKey.arrowUp)) {
      dy -= 1;
    }
    if (pressedKeys.contains(LogicalKeyboardKey.keyS) ||
        pressedKeys.contains(LogicalKeyboardKey.arrowDown)) {
      dy += 1;
    }
    if (dx == 0 && dy == 0) return Offset.zero;
    final dir = Offset(dx, dy);
    final mag = _keyWalk && !_keySprint ? 0.45 : 1.0;
    return (dir / dir.distance) * mag;
  }

  Offset get _activeAxis => stick != null ? axis : _keyAxis;
  bool get _isSprinting => dash != null || _keySprint;

  void _syncTicker() {
    if (_activeAxis.distance < .14) {
      ticker.stop();
      distance = 0;
    } else if (!ticker.isActive) {
      last = Duration.zero;
      ticker.start();
    }
  }

  KeyEventResult _handleKey(FocusNode node, KeyEvent event) {
    final key = event.logicalKey;
    if (event is KeyDownEvent) {
      if (key == LogicalKeyboardKey.escape) {
        Navigator.maybePop(context);
        return KeyEventResult.handled;
      }
      if (key == LogicalKeyboardKey.keyR) {
        reset();
        return KeyEventResult.handled;
      }
      if (!_handledKeys.contains(key)) return KeyEventResult.ignored;
      pressedKeys.add(key);
      _syncTicker();
      setState(() {});
      return KeyEventResult.handled;
    }
    if (event is KeyUpEvent) {
      if (!_handledKeys.contains(key)) return KeyEventResult.ignored;
      pressedKeys.remove(key);
      _syncTicker();
      setState(() {});
      return KeyEventResult.handled;
    }
    return _handledKeys.contains(key)
        ? KeyEventResult.handled
        : KeyEventResult.ignored;
  }

  @override
  void initState() {
    super.initState();
    foot = spawn;
    ticker = createTicker(tick);
    lifecycle = AppLifecycleListener(onInactive: reset);
  }

  @override
  void dispose() {
    lifecycle.dispose();
    ticker.dispose();
    super.dispose();
  }

  void reset() {
    ticker.stop();
    if (hits.isNotEmpty) {
      controls.invokeMethod<void>('stepOnTiles', const <int, int>{});
    }
    setState(() {
      hits = {};
      stick = dash = null;
      pressedKeys.clear();
      axis = Offset.zero;
      distance = 0;
      foot = spawn;
    });
  }

  void tick(Duration now) {
    final ms = math.min(64.0, (now - last).inMicroseconds / 1000);
    last = now;
    final delta = tileVelocity(_activeAxis, _isSprinting) * ms;
    final board = widget.board;
    final next = Offset(
      (foot.dx + delta.dx).clamp(-1.0, board.cols + 1.0),
      (foot.dy + delta.dy).clamp(-1.0, board.rows + 1.0),
    );
    if (next == foot) return;
    final pressed = board.tilesUnderfoot(next);
    if (!mapEquals(pressed, hits)) {
      controls.invokeMethod<void>('stepOnTiles', pressed);
    }
    setState(() {
      distance += (next - foot).distance;
      foot = next;
      hits = pressed;
    });
  }

  void steer(PointerEvent event) {
    if (stick != event.pointer) return;
    final raw = (event.localPosition - const Offset(radius, radius)) / radius;
    setState(() => axis = raw / math.max(1, raw.distance));
    _syncTicker();
  }

  void lift(PointerEvent event) {
    if (event.pointer == dash) setState(() => dash = null);
    if (event.pointer != stick) return;
    setState(() {
      stick = null;
      axis = Offset.zero;
    });
    _syncTicker();
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.home.t;
    final board = widget.board;
    final activeAxis = _activeAxis;
    final control = IconButton.styleFrom(
      backgroundColor: Colors.white.withValues(alpha: .88),
      foregroundColor: ink,
      side: const BorderSide(color: Colors.white, width: 2),
      fixedSize: const Size.square(44),
      elevation: 2,
      shadowColor: const Color(0x3362496c),
    );
    return Focus(
      autofocus: true,
      includeSemantics: false,
      onKeyEvent: _handleKey,
      child: Scaffold(
      body: SafeArea(
        child: LayoutBuilder(
          builder: (_, box) {
            final size = box.biggest;
            final scale = (size.shortestSide / 300).clamp(1.0, 1.65);
            final reach = math.min(
              size.width * .2,
              math.max(0.0, (size.width - 420) / 2),
            );
            final center =
                size.center(Offset.zero) +
                Offset(
                  ((foot.dx - board.cols / 2) * 24 * scale).clamp(
                    -reach,
                    reach,
                  ),
                  ((foot.dy - board.rows / 2) * 24 * scale).clamp(
                    -size.height * .1,
                    size.height * .2,
                  ),
                );
            return Stack(
              children: [
                CustomPaint(
                  size: size,
                  painter: _BoardPainter(
                    board,
                    -1,
                    null,
                    t('终点', '終點', 'End', 'ゴール'),
                    scale: scale,
                    origin: center - (const Offset(36, 36) + foot * 24) * scale,
                    feet: hits.keys.toSet(),
                  ),
                ),
                _yuno(center, 44 * scale, distance, tilt: activeAxis.dx * .12),
                Positioned(
                  top: 12,
                  left: 12,
                  right: 12,
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      IconButton(
                        style: control,
                        tooltip: t('退出试玩', '退出試玩', 'Exit trial', '試遊を終了'),
                        icon: const Icon(Icons.arrow_back_rounded),
                        onPressed: () => Navigator.pop(context),
                      ),
                      Flexible(
                        child: Container(
                          margin: const EdgeInsets.symmetric(horizontal: 12),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 20,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: .88),
                            borderRadius: BorderRadius.circular(24),
                            boxShadow: const [
                              BoxShadow(
                                color: Color(0x1762496c),
                                blurRadius: 6,
                                offset: Offset(0, 2),
                              ),
                            ],
                          ),
                          child: Text(
                            widget.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: ink,
                              fontWeight: FontWeight.w800,
                              fontSize: 14,
                            ),
                          ),
                        ),
                      ),
                      IconButton(
                        style: control,
                        tooltip: t('回到起点', '回到起點', 'Restart', 'スタートに戻る'),
                        icon: const Icon(Icons.restart_alt_rounded),
                        onPressed: reset,
                      ),
                    ],
                  ),
                ),
                if (isDesktopPlatform)
                  Positioned(
                    bottom: 18,
                    left: 16,
                    right: 16,
                    child: Center(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 8,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: .88),
                          borderRadius: BorderRadius.circular(20),
                          boxShadow: const [
                            BoxShadow(
                              color: Color(0x1f62496c),
                              blurRadius: 8,
                              offset: Offset(0, 2),
                            ),
                          ],
                        ),
                        child: Text(
                          t(
                            'WASD / 方向键移动 · Shift 冲刺 · Space 慢走 · R 重来 · Esc 退出',
                            'WASD / 方向鍵移動 · Shift 衝刺 · Space 慢走 · R 重來 · Esc 退出',
                            'WASD / Arrows move · Shift sprint · Space walk · R restart · Esc exit',
                            'WASD / 矢印で移動 · Shift ダッシュ · Space 歩く · R リセット · Esc 終了',
                          ),
                          style: const TextStyle(
                            color: softInk,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  )
                else ...[
                  Positioned(
                    bottom: 24,
                    left: size.width * .06,
                    child: Semantics(
                      label: t('移动摇杆', '移動搖桿', 'Joystick', 'スティック'),
                      child: Listener(
                        behavior: HitTestBehavior.opaque,
                        onPointerDown: (e) {
                          stick ??= e.pointer;
                          steer(e);
                        },
                        onPointerMove: steer,
                        onPointerUp: lift,
                        onPointerCancel: lift,
                        child: Container(
                          alignment: Alignment.center,
                          height: radius * 2,
                          width: radius * 2,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: ink.withValues(alpha: .1),
                            border: Border.all(color: Colors.white, width: 2),
                          ),
                          child: Transform.translate(
                            offset: axis * 34,
                            child: Container(
                              width: 44,
                              height: 44,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: cream,
                                border: Border.all(
                                  color: Colors.white,
                                  width: 3,
                                ),
                                boxShadow: const [
                                  BoxShadow(
                                    color: Color(0x4d62496c),
                                    blurRadius: 9,
                                    offset: Offset(0, 3),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    bottom: 36,
                    right: size.width * .06,
                    child: Semantics(
                      label: t('冲刺', '衝刺', 'Sprint', 'ダッシュ'),
                      child: Listener(
                        onPointerDown: (e) => setState(() => dash ??= e.pointer),
                        onPointerUp: lift,
                        onPointerCancel: lift,
                        child: Transform.scale(
                          scale: dash == null ? 1 : .95,
                          child: Container(
                            width: 80,
                            height: 80,
                            decoration: BoxDecoration(
                              color: dash == null
                                  ? const Color(0xd9ffffff)
                                  : peach,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 3),
                              boxShadow: const [
                                BoxShadow(
                                  color: Color(0x3062496c),
                                  blurRadius: 10,
                                  offset: Offset(0, 4),
                                ),
                              ],
                            ),
                            child: Icon(
                              Icons.keyboard_double_arrow_right_rounded,
                              size: 42,
                              color: dash == null ? ink : Colors.white,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            );
          },
        ),
      ),
    ),
    );
  }
}
