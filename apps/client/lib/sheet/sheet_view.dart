part of '../main.dart';

class _Bar extends StatelessWidget {
  const _Bar({
    required this.beats,
    required this.index,
    required this.letters,
    required this.selected,
    required this.activeNote,
    required this.compact,
    required this.onTap,
  });

  final List<List<SheetStep>> beats;
  final int index;
  final bool letters, selected, compact;
  final int? activeNote;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final active = activeNote != null;
    // 超长小节只在完整的两拍之间换行。
    final perRow = beats.length > 8 ? 6 : beats.length;
    return Material(
      color: active || selected
          ? const Color(0xe6ffffff)
          : const Color(0x8cffffff),
      shape: RoundedRectangleBorder(
        side: BorderSide(
          color: selected
              ? peach
              : active
              ? const Color(0xffffcda7)
              : Colors.white,
          width: selected ? 2 : 1,
        ),
        borderRadius: BorderRadius.circular(compact ? 12 : 16),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: EdgeInsets.all(compact ? 5 : 9),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(left: 4, bottom: 3),
                child: Text(
                  '${index + 1}',
                  key: ValueKey('bar-$index'),
                  style: TextStyle(
                    fontSize: compact ? 10 : 11,
                    height: 1.15,
                    fontWeight: FontWeight.w800,
                    color: active || selected
                        ? orange
                        : const Color(0x804b3a55),
                  ),
                ),
              ),
              for (int i = 0; i < beats.length; i += perRow) ...[
                if (i > 0) const SizedBox(height: 4),
                Row(
                  spacing: compact ? 4 : 6,
                  children: [
                    for (final beat in beats.skip(i).take(perRow))
                      Expanded(
                        child: Row(
                          spacing: compact ? 1 : 2,
                          children: [
                            for (final step in beat)
                              Expanded(child: cell(step)),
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
    );
  }

  Widget cell(SheetStep step) {
    final active = activeNote != null && step.noteIndex == activeNote;
    final symbol = step.symbol;
    final key = noteLetters.indexOf(symbol);
    return Container(
      height: compact ? 36 : 52,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: active
            ? (symbol == '-'
                  ? const Color(0x59ff9f68)
                  : const Color(0xffff9f68))
            : const Color(0xe6fff8ef),
        borderRadius: BorderRadius.circular(compact ? 6 : 10),
      ),
      child: switch (symbol) {
        '-' => FractionallySizedBox(
          widthFactor: .6,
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
        _ => FittedBox(
          fit: BoxFit.scaleDown,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                letters ? symbol : '${key + 1}',
                style: TextStyle(
                  fontSize: compact ? 14 : 18,
                  height: 1.1,
                  fontWeight: FontWeight.w900,
                  color: active ? Colors.white : ink,
                ),
              ),
              if (!compact)
                Text(
                  letters
                      ? '${key + 1}'
                      : const ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti'][key],
                  style: TextStyle(
                    fontSize: 10,
                    color: active ? Colors.white : softInk,
                    fontWeight: FontWeight.w700,
                  ),
                ),
            ],
          ),
        ),
      },
    );
  }
}
