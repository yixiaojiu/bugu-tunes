part of '../main.dart';

/// 练习模式下的音格标记：跟弹已弹过为 done，节奏模式为判定结果。
enum NoteMark { done, perfect, good, miss }

class _Bar extends StatelessWidget {
  const _Bar({
    required this.beats,
    required this.letters,
    required this.instrument,
    required this.index,
    required this.selected,
    required this.activeNote,
    required this.instantHighlight,
    required this.compact,
    required this.onTap,
    this.marks,
    this.onTilePress,
  });

  final List<List<SheetStep>> beats;
  final int index;
  final bool selected, compact, letters;
  final Instrument instrument;
  final int? activeNote;
  final bool instantHighlight;
  final VoidCallback? onTap;
  final ValueChanged<SheetStep>? onTilePress;
  final Map<int, NoteMark>? marks;

  @override
  Widget build(BuildContext context) {
    final active = activeNote != null;
    // 超长小节只在完整的两拍之间换行。
    final perRow = beats.length > 8 ? 6 : beats.length;
    final radius = BorderRadius.circular(compact ? 14 : 20);
    return Container(
      decoration: BoxDecoration(
        color: active || selected ? Colors.white : const Color(0xb3ffffff),
        borderRadius: radius,
        border: Border.all(
          color: selected
              ? peach
              : active
              ? const Color(0xffffcda7)
              : Colors.white,
          width: selected ? 2.5 : 1.5,
        ),
        boxShadow: const [
          BoxShadow(color: Color(0x12694465), offset: Offset(0, 3)),
        ],
      ),
      child: Material(
        type: MaterialType.transparency,
        borderRadius: radius,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: EdgeInsets.all(compact ? 6 : 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.only(left: 4, bottom: 4),
                  child: Text(
                    '${index + 1}',
                    key: ValueKey('bar-$index'),
                    style: TextStyle(
                      fontSize: compact ? 10 : 12,
                      height: 1.1,
                      fontWeight: FontWeight.w900,
                      color: active || selected
                          ? orange
                          : const Color(0x804b3a55),
                    ),
                  ),
                ),
                for (int i = 0; i < beats.length; i += perRow) ...[
                  if (i > 0) const SizedBox(height: 5),
                  Row(
                    spacing: compact ? 4 : 6,
                    children: [
                      for (final beat in beats.skip(i).take(perRow))
                        Expanded(
                          child: Row(
                            spacing: compact ? 2 : 3,
                            children: [
                              for (final step in beat)
                                Expanded(
                                  child:
                                      onTilePress != null &&
                                          step.noteIndex != null &&
                                          step.symbol != '-'
                                      ? InkWell(
                                          onTap: () => onTilePress!(step),
                                          child: cell(step),
                                        )
                                      : cell(step),
                                ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  /// 音格按音高染上对应颜色，正在发声的格子填满颜色；练习模式下按标记着色。
  Widget cell(SheetStep step) {
    final active = activeNote != null && step.noteIndex == activeNote;
    final mark = step.noteIndex == null ? null : marks?[step.noteIndex!];
    final symbol = step.symbol;
    final key = noteLetters.indexOf(symbol);
    final color = key < 0 ? peach : noteColors[key];

    Color bg;
    Color textColor;
    Color subColor;
    if (active) {
      bg = key < 0 ? color.withValues(alpha: .35) : color;
      textColor = Colors.white;
      subColor = Colors.white;
    } else if (mark != null) {
      (bg, textColor, subColor) = switch (mark) {
        NoteMark.done => (
          const Color(0x66ffffff),
          ink.withValues(alpha: .32),
          ink.withValues(alpha: .26),
        ),
        NoteMark.perfect => (
          sunny.withValues(alpha: .70),
          ink,
          ink.withValues(alpha: .65),
        ),
        NoteMark.good => (
          mint.withValues(alpha: .55),
          ink,
          ink.withValues(alpha: .65),
        ),
        NoteMark.miss => (
          const Color(0xfff6d6de),
          ink.withValues(alpha: .38),
          ink.withValues(alpha: .30),
        ),
      };
    } else {
      bg = key < 0 ? const Color(0x66fff8ef) : color.withValues(alpha: .16);
      textColor = ink;
      subColor = Color.lerp(color, ink, .45)!;
    }

    return AnimatedContainer(
      duration: instantHighlight
          ? Duration.zero
          : const Duration(milliseconds: 90),
      height: compact ? 38 : 54,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(compact ? 8 : 12),
      ),
      child: switch (symbol) {
        '-' => FractionallySizedBox(
          widthFactor: .55,
          child: Container(
            height: 4,
            decoration: const ShapeDecoration(
              shape: StadiumBorder(),
              color: Color(0x554b3a55),
            ),
          ),
        ),
        '0' => Container(
          width: compact ? 7 : 10,
          height: compact ? 7 : 10,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(color: const Color(0x554b3a55), width: 1.5),
          ),
        ),
        _ when symbol.startsWith('(') => FittedBox(
          fit: BoxFit.scaleDown,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final pitch in RegExp(r"1'|[1-7]").allMatches(symbol))
                Text(
                  pitch[0] == "1'" ? "1̇" : pitch[0]!,
                  style: TextStyle(
                    fontSize: compact ? 13 : 17,
                    height: 1.08,
                    fontWeight: FontWeight.w900,
                    color: textColor,
                  ),
                ),
            ],
          ),
        ),
        _ => FittedBox(
          fit: BoxFit.scaleDown,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                symbol == "1'"
                    ? "1̇"
                    : letters
                    ? symbol
                    : noteDigits[key],
                style: TextStyle(
                  fontSize: compact ? 15 : 20,
                  height: 1.05,
                  fontWeight: FontWeight.w900,
                  color: textColor,
                ),
              ),
              if (!compact || instrument == Instrument.guitar)
                Text(
                  instrument == Instrument.guitar
                      ? guitarChords[key]
                      : symbol == "1'"
                      ? "do"
                      : solfege[key],
                  style: TextStyle(
                    fontSize: 10,
                    height: 1.2,
                    color: subColor,
                    fontWeight: FontWeight.w800,
                  ),
                ),
            ],
          ),
        ),
      },
    );
  }
}
