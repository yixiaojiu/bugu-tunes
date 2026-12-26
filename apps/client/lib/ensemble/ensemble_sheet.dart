part of '../main.dart';

Widget _partBadge(int part) => Container(
  width: 26,
  height: 26,
  alignment: Alignment.center,
  decoration: BoxDecoration(
    color: (part == 0 ? sky : peach).withValues(alpha: .35),
    shape: BoxShape.circle,
  ),
  child: Text(
    part == 0 ? 'A' : 'B',
    style: TextStyle(
      fontSize: 13,
      fontWeight: FontWeight.w900,
      color: part == 0 ? const Color(0xff2a649c) : const Color(0xffa45120),
    ),
  ),
);

Widget _ensembleNote(
  EnsembleCell cell,
  Instrument instrument,
  bool letters,
  bool compact,
) {
  if (cell.symbol == '-') {
    return FractionallySizedBox(
      widthFactor: .5,
      child: Container(
        height: 4,
        decoration: BoxDecoration(
          color: const Color(0x504b3a55),
          borderRadius: BorderRadius.circular(2),
        ),
      ),
    );
  }
  if (cell.symbol == '0') {
    return Container(
      width: 9,
      height: 9,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(width: 2, color: const Color(0x504b3a55)),
      ),
    );
  }
  final key = noteLetters.indexOf(cell.symbol);
  return FittedBox(
    fit: BoxFit.scaleDown,
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          letters ? cell.symbol : noteDigits[key],
          style: TextStyle(
            fontSize: compact ? 15 : 18,
            height: 1,
            fontWeight: FontWeight.w900,
          ),
        ),
        if (!compact) ...[
          const SizedBox(height: 4),
          Text(
            instrument == Instrument.guitar
                ? guitarChords[key]
                : letters
                ? noteDigits[key]
                : solfege[key],
            style: const TextStyle(fontSize: 10, height: 1, color: softInk),
          ),
        ],
      ],
    ),
  );
}

// 只重绘音格底色和游标。音符、乐器名、小节号不跟随音频进度重建。
class _EnsembleLanePaint extends CustomPainter {
  _EnsembleLanePaint(this.beat, this.cells, this.start, this.count, this.color)
    : super(repaint: beat);

  final ValueNotifier<double?> beat;
  final List<EnsembleCell> cells;
  final int start, count;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final unit = size.width / count;
    final paint = Paint()..color = const Color(0x094b3a55);
    const radius = Radius.circular(8);
    canvas.drawRRect(
      RRect.fromRectAndRadius(Offset.zero & size, radius),
      paint,
    );
    final cursor = beat.value;
    for (final cell in cells) {
      final active =
          cursor != null && cursor >= cell.start && cursor < cell.end;
      paint.color = active ? color : cream;
      final rect = Rect.fromLTRB(
        (cell.start - start) * unit,
        0,
        (cell.end - start) * unit,
        size.height,
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          rect.deflate(math.min(1, rect.width / 6)),
          radius,
        ),
        paint,
      );
    }
    if (cursor != null && cursor >= start && cursor < start + count) {
      final x = (cursor - start) * unit;
      paint
        ..color = const Color(0x664b3a55)
        ..strokeWidth = 2;
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
    }
  }

  @override
  bool shouldRepaint(_EnsembleLanePaint old) =>
      cells != old.cells ||
      count != old.count ||
      start != old.start ||
      color != old.color ||
      beat != old.beat;
}

class _EnsembleSheet extends StatelessWidget {
  const _EnsembleSheet({
    required this.home,
    required this.parts,
    required this.lines,
    required this.beat,
    required this.beatsPerLine,
    required this.extent,
    required this.compact,
  });

  final _RecorderPageState home;
  final List<EnsemblePart> parts;
  final List<List<List<EnsembleCell>>> lines;
  final ValueNotifier<double?> beat;
  final int beatsPerLine;
  final double extent;
  final bool compact;

  Widget lane(int part, int row) {
    final start = row * beatsPerLine;
    final cells = row < lines[part].length
        ? lines[part][row]
        : const <EnsembleCell>[];
    final instrument = parts[part].song.instrument;
    final showName = beatsPerLine == 8 && !compact;
    return Row(
      children: [
        SizedBox(
          width: showName ? 76 : 40,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _partBadge(part),
              if (showName)
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    home.instrumentName(instrument),
                    style: const TextStyle(fontSize: 11, color: softInk),
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: LayoutBuilder(
            builder: (context, constraints) {
              final unit = constraints.maxWidth / beatsPerLine;
              return Stack(
                children: [
                  Positioned.fill(
                    top: 15,
                    child: CustomPaint(
                      painter: _EnsembleLanePaint(
                        beat,
                        cells,
                        start,
                        beatsPerLine,
                        part == 0 ? sky : peach,
                      ),
                    ),
                  ),
                  for (final cell in cells) ...[
                    if (cell.bar != null)
                      Positioned(
                        left: (cell.start - start) * unit + 1,
                        top: 0,
                        height: 15,
                        child: Row(
                          spacing: 4,
                          children: [
                            Container(
                              width: 2,
                              height: 8,
                              color: const Color(0x658a7790),
                            ),
                            Text(
                              '${cell.bar}',
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w900,
                                color: softInk,
                              ),
                            ),
                          ],
                        ),
                      ),
                    Positioned(
                      left: (cell.start - start) * unit,
                      width: (cell.end - cell.start) * unit,
                      top: 15,
                      bottom: 0,
                      child: Center(
                        child: _ensembleNote(
                          cell,
                          instrument,
                          home.player['sheetLetters'] as bool,
                          compact || cell.end - cell.start < .5,
                        ),
                      ),
                    ),
                  ],
                ],
              );
            },
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => SliverFixedExtentList.builder(
    itemExtent: extent,
    itemCount: math.max(lines.first.length, lines.last.length),
    itemBuilder: (context, row) => Padding(
      padding: EdgeInsets.only(bottom: compact ? 6 : 10),
      child: _softPanel(
        Column(
          spacing: compact ? 2 : 4,
          children: [
            for (var part = 0; part < 2; part++)
              Expanded(child: lane(part, row)),
          ],
        ),
        padding: EdgeInsets.fromLTRB(1, compact ? 3 : 8, 10, compact ? 6 : 12),
      ),
    ),
  );
}
