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

class BuntingBar extends StatelessWidget {
  const BuntingBar({super.key});

  @override
  Widget build(BuildContext context) =>
      const CustomPaint(size: Size.fromHeight(40), painter: _BuntingPainter());
}

/// 与网站 song-card.tsx 一致的乐器徽章配色。
Widget instrumentBadge(
  Instrument instrument,
  String label, {
  bool large = false,
}) {
  final (bg, fg) = switch (instrument) {
    Instrument.guitar => (const Color(0xffffefd6), const Color(0xff9b5518)),
    Instrument.musicTiles => (const Color(0xffdcf5e8), const Color(0xff226959)),
    Instrument.recorder => (const Color(0xffe3f2ff), const Color(0xff286399)),
  };
  return Container(
    padding: EdgeInsets.symmetric(horizontal: large ? 10 : 8, vertical: 2),
    decoration: ShapeDecoration(color: bg, shape: const StadiumBorder()),
    child: Text(
      label,
      style: TextStyle(
        fontSize: large ? 14 : 12,
        height: large ? 20 / 14 : 16 / 12,
        fontWeight: FontWeight.w700,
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

Widget stars(int level, {double size = 15}) => _scoreStars(level, size);

class Backdrop extends StatelessWidget {
  const Backdrop({super.key, required this.child, this.fullscreen = false});
  final Widget child;
  final bool fullscreen;
  @override
  Widget build(BuildContext context) =>
      CustomPaint(painter: _PageBackground(fullscreen), child: child);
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
      child: InkWell(
        customBorder: const StadiumBorder(),
        onHighlightChanged: (pressed) => setState(() => down = pressed),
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
      child: InkWell(
        customBorder: const CircleBorder(),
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

Widget _pageLink(
  String label,
  VoidCallback onTap, {
  IconData? icon,
  bool compact = false,
  bool highlight = false,
}) {
  final small = compact || highlight;
  final color = highlight ? const Color(0xffd46f38) : ink.withValues(alpha: .7);
  return Material(
    color: compact
        ? Colors.white
        : highlight
        ? const Color(0xbfffffff)
        : const Color(0x99ffffff),
    shape: StadiumBorder(
      side: BorderSide(
        strokeAlign: BorderSide.strokeAlignOutside,
        color: compact
            ? keyShadow
            : highlight
            ? peach.withValues(alpha: .45)
            : Colors.white,
      ),
    ),
    child: InkWell(
      customBorder: const StadiumBorder(),
      onTap: onTap,
      child: Padding(
        padding: EdgeInsets.symmetric(
          horizontal: compact ? 10 : 12,
          vertical: compact ? 4 : 6,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 4,
          children: [
            if (icon != null) Icon(icon, size: small ? 14 : 16, color: color),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                strutStyle: StrutStyle(
                  fontSize: small ? 12 : 14,
                  height: small ? 16 / 12 : 20 / 14,
                  forceStrutHeight: true,
                ),
                style: TextStyle(
                  fontSize: small ? 12 : 14,
                  height: small ? 16 / 12 : 20 / 14,
                  fontWeight: small ? FontWeight.w900 : FontWeight.w700,
                  color: color,
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

Widget _roundAction(
  IconData icon, {
  String? label,
  Color color = const Color(0xa64b3a55),
  Color background = const Color(0xccffffff),
  VoidCallback? onTap,
}) {
  final content = SizedBox(
    height: 40,
    child: Padding(
      padding: EdgeInsets.symmetric(horizontal: label == null ? 10 : 12),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: 6,
        children: [
          Icon(icon, size: label == null ? 20 : 16, color: color),
          if (label != null)
            Flexible(
              child: Text(
                label,
                style: TextStyle(
                  color: color,
                  fontSize: 12,
                  height: 16 / 12,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
        ],
      ),
    ),
  );
  return Material(
    color: background,
    shape: const StadiumBorder(),
    child: onTap == null
        ? content
        : InkWell(
            onTap: onTap,
            customBorder: const StadiumBorder(),
            child: content,
          ),
  );
}

Widget _sheetTag(
  String label,
  Color background, [
  Color color = const Color(0xb34b3a55),
]) => Container(
  decoration: ShapeDecoration(color: background, shape: const StadiumBorder()),
  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
  child: Text(label, style: TextStyle(color: color)),
);

/// 曲谱、输入方式和播放器共用的白色胶囊选择器。
class _PillTabs extends StatelessWidget {
  const _PillTabs({
    required this.labels,
    required this.selected,
    required this.onChanged,
    required this.compact,
    this.notation = false,
    this.hints,
  });
  final List<String> labels;
  final List<String>? hints;
  final int selected;
  final bool compact, notation;
  final ValueChanged<int>? onChanged;

  @override
  Widget build(BuildContext context) {
    final stretch = !compact && !notation;
    final size = compact ? (notation ? 11.0 : 12.0) : (notation ? 14.0 : 16.0);
    Widget item(int i) {
      final active = selected == i;
      final child = Semantics(
        selected: active,
        button: true,
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: onChanged == null ? null : () => onChanged!(i),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 150),
            padding: EdgeInsets.symmetric(
              horizontal: compact ? (notation ? 8 : 10) : (notation ? 12 : 8),
              vertical: compact ? 4 : (notation ? 6 : 8),
            ),
            decoration: BoxDecoration(
              color: active ? Colors.white : Colors.transparent,
              borderRadius: BorderRadius.circular(24),
              boxShadow: active
                  ? [
                      BoxShadow(
                        color: keyShadow,
                        offset: Offset(
                          0,
                          stretch
                              ? 3
                              : compact && notation
                              ? 1
                              : 2,
                        ),
                      ),
                    ]
                  : null,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    labels[i],
                    maxLines: 1,
                    style: TextStyle(
                      color: active
                          ? ink
                          : ink.withValues(
                              alpha: notation
                                  ? .45
                                  : compact
                                  ? .55
                                  : .60,
                            ),
                      fontSize: size,
                      letterSpacing: notation && !compact ? .7 : 0,
                      height:
                          (compact
                              ? 16
                              : notation
                              ? 20
                              : 24) /
                          size,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ),
                if (hints != null)
                  Text(
                    hints![i],
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: ink.withValues(alpha: .5),
                      fontSize: 12,
                      height: 16 / 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
              ],
            ),
          ),
        ),
      );
      return stretch ? Expanded(child: child) : child;
    }

    return Container(
      padding: EdgeInsets.all(
        compact
            ? 2
            : notation
            ? 4
            : 6,
      ),
      decoration: BoxDecoration(
        color: compact
            ? const Color(0xe6fff8ef)
            : Colors.white.withValues(alpha: .5),
        borderRadius: BorderRadius.circular(28),
        border: compact
            ? null
            : Border.all(
                color: Colors.white,
                strokeAlign: BorderSide.strokeAlignOutside,
              ),
      ),
      child: Row(
        mainAxisSize: stretch ? MainAxisSize.max : MainAxisSize.min,
        spacing: compact && notation
            ? 2
            : stretch
            ? 6
            : 4,
        children: [for (var i = 0; i < labels.length; i++) item(i)],
      ),
    );
  }
}

Widget _scoreStars(int count, double size) =>
    CustomPaint(size: Size(3 * size, size), painter: _ScoreStars(count));

class _ScoreStars extends CustomPainter {
  const _ScoreStars(this.count);
  final int count;
  @override
  void paint(Canvas canvas, Size size) {
    final star = Path()
      ..moveTo(12, 2.8)
      ..lineTo(14.6, 8.4)
      ..lineTo(20.7, 9.1)
      ..lineTo(16.2, 13.3)
      ..lineTo(17.4, 19.3)
      ..lineTo(12, 16.3)
      ..lineTo(6.6, 19.3)
      ..lineTo(7.8, 13.3)
      ..lineTo(3.3, 9.1)
      ..lineTo(9.4, 8.4)
      ..close();
    canvas.save();
    canvas.scale(size.height / 24);
    for (var i = 0; i < (size.width / size.height).round(); i++) {
      canvas.drawPath(
        star,
        Paint()..color = i < count ? sunny : const Color(0xfff3e3d6),
      );
      canvas.drawPath(
        star,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeJoin = StrokeJoin.round
          ..strokeWidth = 1.4
          ..color = i < count
              ? const Color(0xfff2a93b)
              : const Color(0xffe6cfbd),
      );
      canvas.translate(24, 0);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_ScoreStars oldDelegate) => count != oldDelegate.count;
}

class _BuntingPainter extends CustomPainter {
  const _BuntingPainter();
  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawLine(
      const Offset(0, 8.5),
      Offset(size.width, 8.5),
      Paint()..color = const Color(0xffc9a48f),
    );
    final unit = math.min(18.0, (size.width - 16) / 24);
    final flag = Path()
      ..moveTo(1, 0)
      ..lineTo(17, 0)
      ..lineTo(9, 20)
      ..close();
    for (var i = 0; i < 24; i++) {
      canvas.save();
      canvas.translate(8 + (size.width - 16 - unit) * i / 23 + unit / 2, 8);
      canvas.rotate(i.isEven ? .052 : -.052);
      canvas.scale(unit / 18);
      canvas.translate(-9, 0);
      canvas.drawPath(
        flag,
        Paint()..color = const [sakura, sunny, sky, mint, peach, lilac][i % 6],
      );
      canvas.drawPath(
        flag,
        Paint()
          ..color = const Color(0x99ffffff)
          ..style = PaintingStyle.stroke,
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_BuntingPainter oldDelegate) => false;
}

class _PageBackground extends CustomPainter {
  const _PageBackground(this.fullscreen);
  final bool fullscreen;
  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas.drawRect(
      rect,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xffffe9dc), Color(0xffffe1ea), Color(0xffece4ff)],
          stops: [0, .45, 1],
        ).createShader(rect),
    );
    if (fullscreen) return;
    // CSS circle 的半径以圆心到最远角的距离为准。
    final w = size.width, h = size.height;
    canvas.drawRect(
      rect,
      Paint()
        ..shader = ui.Gradient.radial(
          Offset(.9 * w, .2 * h),
          Offset(.9 * w, .8 * h).distance * .40,
          const [Color(0xccd6cdff), Color(0x00d6cdff)],
        ),
    );
    canvas.drawRect(
      rect,
      Paint()
        ..shader = ui.Gradient.radial(
          Offset(.15 * w, 0),
          Offset(.85 * w, h).distance * .45,
          const [Color(0xe6ffe9c8), Color(0x00ffe9c8)],
        ),
    );
    final sparkle = Path()
      ..moveTo(0, -1)
      ..quadraticBezierTo(.1, -.1, 1, 0)
      ..quadraticBezierTo(.1, .1, 0, 1)
      ..quadraticBezierTo(-.1, .1, -1, 0)
      ..quadraticBezierTo(-.1, -.1, 0, -1);
    for (final (x, y, r) in const [
      (.06, .18, 7.0),
      (.88, .12, 9.0),
      (.72, .38, 5.0),
      (.14, .62, 6.0),
      (.93, .70, 7.0),
      (.4, .08, 5.0),
    ]) {
      canvas.save();
      canvas.translate(x * w + r, y * h + r);
      canvas.scale(r);
      canvas.drawPath(sparkle, Paint()..color = Colors.white70);
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_PageBackground oldDelegate) =>
      fullscreen != oldDelegate.fullscreen;
}

/// 首页难度和「我的曲谱」使用同一组深色选中态。
class _FilterTabs extends StatelessWidget {
  const _FilterTabs({
    required this.labels,
    required this.selected,
    required this.onChanged,
  });
  final List<String> labels;
  final int selected;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final font = width < 390 ? 12.0 : 14.0;
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: const ShapeDecoration(
        color: Color(0x99ffffff),
        shape: StadiumBorder(
          side: BorderSide(
            color: Colors.white,
            strokeAlign: BorderSide.strokeAlignOutside,
          ),
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final (index, name) in labels.indexed)
            Semantics(
              button: true,
              selected: selected == index,
              child: InkWell(
                customBorder: const StadiumBorder(),
                onTap: () => onChanged(index),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 150),
                  decoration: ShapeDecoration(
                    color: selected == index ? ink : Colors.transparent,
                    shape: const StadiumBorder(),
                  ),
                  padding: EdgeInsets.symmetric(
                    horizontal: width < 360
                        ? 6
                        : width < 640
                        ? 8
                        : 16,
                    vertical: 6,
                  ),
                  child: Text(
                    name,
                    style: TextStyle(
                      color: selected == index
                          ? Colors.white
                          : const Color(0xb34b3a55),
                      fontSize: font,
                      height: (font == 12 ? 16 : 20) / font,
                      fontWeight: FontWeight.w900,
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

class _SelectPill extends StatelessWidget {
  const _SelectPill({
    required this.label,
    required this.value,
    required this.options,
    required this.onChanged,
    this.selectionLabel,
    this.icon,
    this.embedded = false,
  });
  final String label;
  final String value;
  final Map<String, String> options;
  final String? selectionLabel;
  final ValueChanged<String> onChanged;
  final IconData? icon;
  final bool embedded;

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final compact = width < 640;
    final iconOnly = icon != null && width < (isDesktopPlatform ? 920 : 365);
    return PopupMenuButton<String>(
      tooltip: label,
      position: PopupMenuPosition.under,
      offset: const Offset(0, 6),
      color: Colors.white,
      surfaceTintColor: Colors.transparent,
      borderRadius: BorderRadius.circular(24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      elevation: 5,
      shadowColor: ink.withValues(alpha: .25),
      onSelected: onChanged,
      itemBuilder: (_) => [
        for (final entry in options.entries)
          PopupMenuItem(
            value: entry.key,
            height: 44,
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    entry.value,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                if (entry.key == value)
                  const Icon(Icons.check_rounded, size: 18, color: peachDeep),
              ],
            ),
          ),
      ],
      child: Container(
        height: embedded || icon != null ? 34 : 40,
        constraints: BoxConstraints(maxWidth: embedded && compact ? 124 : 194),
        padding: EdgeInsets.symmetric(horizontal: compact || iconOnly ? 9 : 14),
        decoration: embedded
            ? null
            : const ShapeDecoration(
                color: Color(0xb3ffffff),
                shape: StadiumBorder(
                  side: BorderSide(
                    color: Colors.white,
                    strokeAlign: BorderSide.strokeAlignOutside,
                  ),
                ),
              ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 4,
          children: [
            if (icon != null)
              Icon(icon, size: 16, color: const Color(0xb34b3a55)),
            if (!iconOnly) ...[
              Flexible(
                child: Text(
                  selectionLabel ?? options[value]!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: compact ? 12 : 14,
                    fontWeight: FontWeight.w800,
                    color: const Color(0xcc4b3a55),
                  ),
                ),
              ),
              const Icon(
                Icons.keyboard_arrow_down_rounded,
                size: 16,
                color: Color(0xa64b3a55),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

Widget _softPanel(
  Widget child, {
  EdgeInsetsGeometry padding = const EdgeInsets.all(20),
}) => Container(
  padding: padding,
  decoration: BoxDecoration(
    color: const Color(0x99ffffff),
    borderRadius: BorderRadius.circular(24),
    border: Border.all(
      color: Colors.white,
      strokeAlign: BorderSide.strokeAlignOutside,
    ),
  ),
  child: child,
);

Widget _toolLink(
  String label,
  VoidCallback onTap, {
  IconData? icon,
  bool primary = false,
}) => Material(
  color: primary ? ink : const Color(0xb3ffffff),
  shape: StadiumBorder(
    side: primary
        ? BorderSide.none
        : const BorderSide(
            color: Colors.white,
            strokeAlign: BorderSide.strokeAlignOutside,
          ),
  ),
  child: InkWell(
    customBorder: const StadiumBorder(),
    onTap: onTap,
    child: Builder(
      builder: (context) {
        final width = MediaQuery.sizeOf(context).width;
        final color = primary ? Colors.white : ink;
        return Padding(
          padding: EdgeInsets.symmetric(
            horizontal: width < 640 ? 10 : 16,
            vertical: 8,
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: 6,
            children: [
              if (icon != null) Icon(icon, color: color, size: 16),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: width < 390 ? 12 : 14,
                    height: width < 390 ? 16 / 12 : 20 / 14,
                    color: color,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ],
          ),
        );
      },
    ),
  ),
);

const _subheading = TextStyle(
  fontSize: 16,
  height: 1.5,
  fontWeight: FontWeight.w900,
);
const _fieldLabel = TextStyle(
  fontSize: 12,
  height: 16 / 12,
  fontWeight: FontWeight.w800,
  color: Color(0xa64b3a55),
);

InputDecoration _textInput({
  String? hint,
  Widget? suffix,
  bool invalid = false,
}) {
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(16),
    borderSide: BorderSide(color: invalid ? danger : keyShadow),
  );
  return InputDecoration(
    isDense: true,
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
    fillColor: Colors.white,
    filled: true,
    hintText: hint,
    hintStyle: const TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.w600,
      color: Color(0x804b3a55),
    ),
    enabledBorder: border,
    border: border,
    focusedBorder: border.copyWith(
      borderSide: const BorderSide(color: peach, width: 2),
    ),
    suffixIcon: suffix,
  );
}

/// 二级页的彩旗与返回入口随页面一起滚动，正文保持与 Web 一致的留白。
class _PageIntro extends StatelessWidget {
  const _PageIntro({
    required this.title,
    required this.back,
    required this.onBack,
    this.description,
    this.action,
    this.badge,
  });
  final String title, back;
  final String? description;
  final VoidCallback onBack;
  final Widget? action, badge;

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= 640;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 8,
          runSpacing: 8,
          children: [_pageLink(back, onBack), ?action],
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 10,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              title,
              style: TextStyle(
                fontSize: wide ? 36 : 30,
                height: wide ? 40 / 36 : 1.2,
                fontWeight: FontWeight.w900,
              ),
            ),
            ?badge,
          ],
        ),
        if (description != null) ...[
          const SizedBox(height: 4),
          Text(
            description!,
            style: const TextStyle(
              fontSize: 16,
              height: 1.5,
              fontWeight: FontWeight.w700,
              color: Color(0x994b3a55),
            ),
          ),
        ],
        const SizedBox(height: 20),
      ],
    );
  }
}

Widget _stepHeading(int step, String title, {String? tag}) => Row(
  mainAxisSize: MainAxisSize.min,
  spacing: 8,
  children: [
    Container(
      width: 24,
      height: 24,
      alignment: Alignment.center,
      decoration: const BoxDecoration(shape: BoxShape.circle, color: peach),
      child: Text(
        '$step',
        style: const TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.w900,
          color: Colors.white,
        ),
      ),
    ),
    Flexible(
      child: Text(
        title,
        style: tag == null ? _subheading : _subheading.copyWith(fontSize: 18),
      ),
    ),
    if (tag != null) pill(tag, color: cream),
  ],
);

class _InstrumentPicker extends StatelessWidget {
  const _InstrumentPicker(
    this.home,
    this.value,
    this.onChanged, {
    this.importing = false,
  });
  final _RecorderPageState home;
  final Instrument value;
  final ValueChanged<Instrument> onChanged;
  final bool importing;

  @override
  Widget build(BuildContext context) => Container(
    padding: importing
        ? const EdgeInsets.only(bottom: 4)
        : const EdgeInsets.all(4),
    decoration: importing
        ? null
        : const ShapeDecoration(
            color: Color(0xe6fff8ef),
            shape: StadiumBorder(
              side: BorderSide(
                color: keyShadow,
                strokeAlign: BorderSide.strokeAlignOutside,
              ),
            ),
          ),
    child: Row(
      spacing: importing ? 6 : 0,
      children: [
        for (final item in Instrument.values)
          Expanded(
            child: Semantics(
              selected: value == item,
              button: true,
              child: InkWell(
                customBorder: const StadiumBorder(),
                onTap: () => onChanged(item),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 140),
                  height: importing ? 44 : 40,
                  alignment: Alignment.center,
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  decoration: ShapeDecoration(
                    shape: const StadiumBorder(),
                    color: importing && value == item
                        ? peach
                        : importing || value == item
                        ? Colors.white
                        : Colors.transparent,
                    shadows: importing || value == item
                        ? [
                            BoxShadow(
                              color: importing && value == item
                                  ? peachDeep
                                  : keyShadow,
                              offset: Offset(0, importing ? 4 : 1),
                            ),
                          ]
                        : null,
                  ),
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      home.instrumentName(item),
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w900,
                        color: importing && value == item
                            ? Colors.white
                            : value == item || importing
                            ? ink
                            : const Color(0x8c4b3a55),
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

Widget _scrollPage(List<Widget> children, {double maxWidth = 768}) => Backdrop(
  child: Scaffold(
    backgroundColor: Colors.transparent,
    body: SafeArea(
      child: SingleChildScrollView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        child: Column(
          children: [
            const BuntingBar(),
            ConstrainedBox(
              constraints: BoxConstraints(maxWidth: maxWidth),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 36),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: children,
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  ),
);

const _supportingText = TextStyle(
  fontSize: 14,
  height: 20 / 14,
  fontWeight: FontWeight.w700,
  color: Color(0x994b3a55),
);
