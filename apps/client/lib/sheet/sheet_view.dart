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
    this.dimmed = false,
    this.landscape = false,
    this.wrapCount = 6,
    this.marks,
    this.onTilePress,
  });

  final List<List<SheetStep>> beats;
  final int index;
  final bool selected, compact, letters, dimmed, landscape;
  final int wrapCount;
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
    final perRow = beats.length > 8 ? wrapCount : beats.length;
    final radius = BorderRadius.circular(compact ? 12 : 16);
    final decoration = BoxDecoration(
      color: Colors.white.withValues(
        alpha: active
            ? (selected ? .95 : .9)
            : selected
            ? .8
            : dimmed
            ? .4
            : .55,
      ),
      borderRadius: radius,
      border: Border.all(
        color: selected
            ? peach.withValues(alpha: active ? 1 : .65)
            : active
            ? peach.withValues(alpha: .4)
            : dimmed
            ? Colors.white70
            : Colors.white,
        width: selected ? 2 : 1,
        strokeAlign: BorderSide.strokeAlignOutside,
      ),
    );
    return Opacity(
      opacity: dimmed ? .45 : 1,
      child: Container(
        decoration: decoration,
        child: Material(
          type: MaterialType.transparency,
          borderRadius: radius,
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: EdgeInsets.all(
                landscape
                    ? 6
                    : compact
                    ? 4
                    : 8,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: EdgeInsets.only(left: 4, bottom: compact ? 2 : 4),
                    child: Text(
                      '${index + 1}',
                      key: ValueKey('bar-$index'),
                      style: TextStyle(
                        fontSize: compact ? 9 : 10,
                        height: compact ? 12 / 9 : 1.5,
                        fontWeight: FontWeight.w700,
                        color: selected ? peach : ink.withValues(alpha: .35),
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
                              spacing: compact ? 1 : 2,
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
      ),
    );
  }

  /// 只有当前音和已判定的音符着色。
  Widget cell(SheetStep step) {
    final active = activeNote != null && step.noteIndex == activeNote;
    final mark = step.noteIndex == null ? null : marks?[step.noteIndex!];
    final symbol = step.symbol;
    final key = noteLetters.indexOf(symbol);
    final Color bg;
    final Color textColor;
    if (active) {
      bg = key < 0 ? peach.withValues(alpha: .35) : peach;
      textColor = key < 0 ? ink : Colors.white;
    } else {
      (bg, textColor) = switch (mark) {
        NoteMark.done => (const Color(0x66ffffff), ink.withValues(alpha: .32)),
        NoteMark.perfect => (sunny.withValues(alpha: .70), ink),
        NoteMark.good => (mint.withValues(alpha: .55), ink),
        NoteMark.miss => (const Color(0xfff6d6de), ink.withValues(alpha: .38)),
        null => (const Color(0xe6fff8ef), ink),
      };
    }
    final duration = instantHighlight
        ? Duration.zero
        : const Duration(milliseconds: 100);
    // 转屏后立即按新行高定位小节，只有高亮颜色和按下效果参与动画。
    final cell = SizedBox(
      height: landscape
          ? 40
          : compact
          ? 36
          : 56,
      child: AnimatedContainer(
        duration: duration,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(
            compact && !landscape
                ? 6
                : compact
                ? 8
                : 12,
          ),
          boxShadow: active && key >= 0
              ? const [BoxShadow(color: peachDeep, offset: Offset(0, 3))]
              : null,
        ),
        child: switch (symbol) {
          '-' => FractionallySizedBox(
            widthFactor: .6,
            child: Container(
              height: !compact ? 6 : 4,
              decoration: const ShapeDecoration(
                shape: StadiumBorder(),
                color: Color(0x554b3a55),
              ),
            ),
          ),
          '0' => Container(
            width: compact ? 6 : 10,
            height: compact ? 6 : 10,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(
                color: const Color(0x554b3a55),
                width: compact ? 1 : 2,
              ),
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
                    fontSize: compact ? 14 : 18,
                    height: 1,
                    fontWeight: FontWeight.w900,
                    color: textColor,
                  ),
                ),
                if (!compact) const SizedBox(height: 4),
                if (!compact)
                  Text(
                    instrument == Instrument.guitar
                        ? guitarChords[key]
                        : symbol == "1'"
                        ? "do"
                        : letters
                        ? noteDigits[key]
                        : solfege[key],
                    style: TextStyle(
                      fontSize: 10,
                      height: 1,
                      color: textColor.withValues(alpha: textColor.a * .55),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
              ],
            ),
          ),
        },
      ),
    );
    if (key < 0) return cell;
    return AnimatedScale(
      scale: active ? 1.05 : 1,
      duration: duration,
      child: cell,
    );
  }
}
