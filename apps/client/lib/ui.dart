part of 'main.dart';

// 与网站 globals.css 一致的配色。ink 只用于文字，主操作统一用 peach。
const ink = Color(0xff4b3a55);
const softInk = Color(0xff8a7790);
const cream = Color(0xfffff8ef);
const peach = Color(0xffff9f68);
const peachDeep = Color(0xffe07f4a);
// 浅底上的强调文字：peach 对比度不足，用更深的橙色。
const orange = Color(0xffc25a22);
const keyShadow = Color(0xfff0d9c8);
const sakura = Color(0xffff8fb1);
const sunny = Color(0xffffd25e);
const mint = Color(0xff7fd6a4);
const lilac = Color(0xffb9a6f2);
const danger = Color(0xffe0527b);
const sky = Color(0xff7cc2ff);

/// 与网站 song-card.tsx 一致的 6 种马卡龙柔和卡片底色。
const webCardTints = [
  Color(0xfffff0de),
  Color(0xffffe7ef),
  Color(0xffe6f3ff),
  Color(0xffe7f7ee),
  Color(0xfff0eaff),
  Color(0xfffff6d6),
];

bool get isWindowsPlatform => defaultTargetPlatform == TargetPlatform.windows;

bool get isDesktopPlatform =>
    defaultTargetPlatform == TargetPlatform.windows ||
    defaultTargetPlatform == TargetPlatform.macOS ||
    defaultTargetPlatform == TargetPlatform.linux;

/// 与网站 decorations.tsx 一致的顶部彩旗装饰条（用于桌面端宽屏顶部）。
class BuntingBar extends StatelessWidget {
  const BuntingBar({super.key});

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 18,
    width: double.infinity,
    child: CustomPaint(painter: _BuntingPainter()),
  );
}

class _BuntingPainter extends CustomPainter {
  static const _colors = [
    Color(0xffff8fb1),
    Color(0xffffd25e),
    Color(0xff7cc2ff),
    Color(0xff7fd6a4),
    Color(0xffff9f68),
    Color(0xffb9a6f2),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final linePaint = Paint()
      ..color = const Color(0x99c9a48f)
      ..strokeWidth = 1.4;
    canvas.drawLine(Offset(0, 1.5), Offset(size.width, 1.5), linePaint);

    const step = 42.0;
    const width = 18.0;
    const height = 14.0;
    var index = 0;
    for (var x = 14.0; x < size.width - 10; x += step) {
      final paint = Paint()
        ..color = _colors[index % _colors.length].withValues(alpha: .88);
      final path = Path()
        ..moveTo(x - width / 2, 2)
        ..lineTo(x + width / 2, 2)
        ..lineTo(x + (index.isEven ? 1.5 : -1.5), height + 2)
        ..close();
      canvas.drawPath(path, paint);
      index++;
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// 与网站 song-card.tsx 一致的乐器徽章配色。
Widget instrumentBadge(Instrument instrument, String label) {
  final (bg, fg) = switch (instrument) {
    Instrument.guitar => (const Color(0xffffefd6), const Color(0xff9b5518)),
    Instrument.musicTiles => (const Color(0xffdcf5e8), const Color(0xff226959)),
    Instrument.recorder => (const Color(0xffe3f2ff), const Color(0xff286399)),
  };
  return Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
    decoration: ShapeDecoration(color: bg, shape: const StadiumBorder()),
    child: Text(
      label,
      style: TextStyle(
        fontSize: 11,
        height: 1.25,
        fontWeight: FontWeight.w800,
        color: fg,
      ),
    ),
  );
}

/// 七个音各自的颜色，与网站按键飘出的音符一致。
const noteColors = [
  Color(0xffff8fb1),
  Color(0xffff9f68),
  Color(0xfff2b636),
  Color(0xff7fd6a4),
  Color(0xff7cc2ff),
  Color(0xff9b8cf0),
  Color(0xffe889d8),
];
const solfege = ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti'];

/// 难度 1–3 用三颗星表示，配色与网站 StarIcon 一致。
Widget stars(int level, {double size = 15}) => Row(
  mainAxisSize: MainAxisSize.min,
  children: [
    for (var i = 1; i <= 3; i++)
      Icon(
        Icons.star_rounded,
        size: size,
        color: i <= level ? sunny : const Color(0xfff3e3d6),
      ),
  ],
);

/// 与网站相同的暖色渐变底：左上奶油、右上淡紫，自上而下由桃粉过渡到淡紫。
class Backdrop extends StatelessWidget {
  const Backdrop({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      gradient: LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [Color(0xffffe9dc), Color(0xffffe1ea), Color(0xffece4ff)],
        stops: [0, .45, 1],
      ),
    ),
    child: DecoratedBox(
      decoration: const BoxDecoration(
        gradient: RadialGradient(
          center: Alignment(-.7, -1),
          radius: 1.1,
          colors: [Color(0xe6ffe9c8), Color(0x00ffe9c8)],
        ),
      ),
      child: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: RadialGradient(
            center: Alignment(.8, -.6),
            radius: .9,
            colors: [Color(0xccd6cdff), Color(0x00d6cdff)],
          ),
        ),
        child: child,
      ),
    ),
  );
}

enum Tone { peach, white, danger }

/// 带底部硬阴影的圆胶囊按钮，按下时下沉，与网站和游戏按键的手感一致。
class Chunky extends StatefulWidget {
  const Chunky({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.tone = Tone.peach,
    this.height = 52,
    this.fontSize = 16,
  });
  final String label;
  final IconData? icon;
  final VoidCallback? onPressed;
  final Tone tone;
  final double height, fontSize;

  @override
  State<Chunky> createState() => _ChunkyState();
}

class _ChunkyState extends State<Chunky> {
  bool down = false;

  @override
  Widget build(BuildContext context) {
    final (fill, edge, text) = switch (widget.tone) {
      Tone.peach => (peach, peachDeep, Colors.white),
      Tone.white => (Colors.white, keyShadow, ink),
      Tone.danger => (danger, const Color(0xffb83a5f), Colors.white),
    };
    final enabled = widget.onPressed != null;
    final depth = widget.height > 44 ? 5.0 : 3.0;
    final sink = down ? depth - 1 : 0.0;
    return Semantics(
      button: true,
      enabled: enabled,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: enabled ? (_) => setState(() => down = true) : null,
        onTapUp: enabled ? (_) => setState(() => down = false) : null,
        onTapCancel: enabled ? () => setState(() => down = false) : null,
        onTap: widget.onPressed,
        child: Opacity(
          opacity: enabled ? 1 : .45,
          child: Padding(
            padding: EdgeInsets.only(top: sink, bottom: depth - sink),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 70),
              height: widget.height,
              padding: const EdgeInsets.symmetric(horizontal: 20),
              decoration: ShapeDecoration(
                color: fill,
                shape: const StadiumBorder(),
                shadows: [
                  BoxShadow(color: edge, offset: Offset(0, depth - sink)),
                ],
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (widget.icon != null) ...[
                    Icon(widget.icon, color: text, size: widget.fontSize + 4),
                    const SizedBox(width: 6),
                  ],
                  Flexible(
                    child: Text(
                      widget.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: text,
                        fontSize: widget.fontSize,
                        fontWeight: FontWeight.w900,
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
}

/// 白色圆角卡片，底部一道浅色硬阴影。底色由 Material 承担，列表项的水波纹才看得见。
Widget cushion(Widget child, {EdgeInsetsGeometry? padding, Color? color}) =>
    DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        boxShadow: const [
          BoxShadow(color: Color(0x1a694465), offset: Offset(0, 4)),
        ],
      ),
      child: Material(
        color: color ?? const Color(0xf2ffffff),
        borderRadius: BorderRadius.circular(24),
        clipBehavior: Clip.antiAlias,
        child: padding == null
            ? child
            : Padding(padding: padding, child: child),
      ),
    );

/// 页面大标题，右侧放少量图标按钮。
Widget heading(String title, [List<Widget> actions = const []]) => Padding(
  padding: const EdgeInsets.only(left: 4),
  child: Row(
    children: [
      Expanded(
        child: Text(
          title,
          style: const TextStyle(
            fontSize: 30,
            height: 1.1,
            fontWeight: FontWeight.w900,
            letterSpacing: -.5,
          ),
        ),
      ),
      ...actions,
    ],
  ),
);

/// 小节标题：前面一颗彩色圆点。
Widget sectionTitle(String text, Color dot, [Widget? trailing]) => Padding(
  padding: const EdgeInsets.fromLTRB(6, 22, 4, 10),
  child: Row(
    children: [
      Container(
        width: 10,
        height: 10,
        decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
      ),
      const SizedBox(width: 8),
      Expanded(
        child: Text(
          text,
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
        ),
      ),
      ?trailing,
    ],
  ),
);

/// 小号圆角标签。
Widget pill(String text, {Color color = const Color(0xbfffffff)}) => Container(
  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
  decoration: ShapeDecoration(color: color, shape: const StadiumBorder()),
  child: Text(
    text,
    style: const TextStyle(
      fontSize: 12,
      height: 1.3,
      fontWeight: FontWeight.w800,
      color: ink,
    ),
  ),
);

/// 竖笛显示唱名，吉他标注和弦对应的键位。
class RoundKey extends StatelessWidget {
  const RoundKey({
    super.key,
    required this.index,
    this.instrument = Instrument.recorder,
    this.letters = false,
    this.pressed = false,
    this.highlighted = false,
    this.onTap,
  });
  final int index;
  final bool letters;
  final bool pressed;
  final bool highlighted;
  final Instrument instrument;
  String get label => letters ? noteLetters[index] : noteDigits[index];
  String get caption =>
      instrument == Instrument.guitar ? guitarChords[index] : solfege[index];
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final active = pressed || highlighted;
    final fill = pressed
        ? const Color(0xfffff1e4)
        : highlighted
        ? peach
        : Colors.white;
    final textColor = highlighted && !pressed ? Colors.white : ink;
    final subColor = highlighted && !pressed
        ? Colors.white.withValues(alpha: .9)
        : softInk;
    return Semantics(
      button: true,
      label: '$label $caption',
      child: GestureDetector(
        onTap: onTap,
        child: AspectRatio(
          aspectRatio: 1,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 70),
            transform: Matrix4.translationValues(0, pressed ? 3 : 0, 0),
            decoration: BoxDecoration(
              color: fill,
              shape: BoxShape.circle,
              border: Border.all(
                color: active
                    ? peachDeep
                    : noteColors[index].withValues(alpha: .55),
                width: active ? 3 : 2.5,
              ),
              boxShadow: [
                BoxShadow(
                  color: active ? peachDeep.withValues(alpha: .45) : keyShadow,
                  offset: Offset(0, pressed ? 1 : 4),
                ),
              ],
            ),
            child: FittedBox(
              child: Padding(
                padding: const EdgeInsets.all(8),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      label,
                      style: TextStyle(
                        fontSize: 26,
                        height: 1,
                        fontWeight: FontWeight.w900,
                        color: textColor,
                      ),
                    ),
                    Text(
                      caption,
                      style: TextStyle(
                        fontSize: 11,
                        height: 1.2,
                        fontWeight: FontWeight.w800,
                        color: subColor,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
