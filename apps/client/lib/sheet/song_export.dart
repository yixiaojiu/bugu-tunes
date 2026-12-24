import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:material_ui/material_ui.dart';

import '../songs.dart';

const int _midiTicksPerBeat = 480;
const int _midiRecorderProgram = 74;
const int _midiGuitarProgram = 25;
const int _midiTileProgram = 10;
const int _midiVelocity = 96;
const int _guitarStrumStepTicks = 12;

const List<int> _recorderMidiNotes = [72, 74, 76, 77, 79, 81, 83];
const List<int> _tileMidiNotes = [60, 62, 64, 65, 67, 69, 71, 72];
const List<List<int>> _guitarChordMidiNotes = [
  [60, 64, 67],
  [62, 65, 69],
  [64, 67, 71],
  [65, 69, 72],
  [67, 71, 74],
  [69, 72, 76],
  [67, 71, 74, 77],
];

const List<Color> _exportNoteColors = [
  Color(0xffff8fb1),
  Color(0xffff9f68),
  Color(0xffffd25e),
  Color(0xff7fd6a4),
  Color(0xff7cc2ff),
  Color(0xffb9a6f2),
  Color(0xfff497da),
];

const List<String> _exportSolfege = [
  'do',
  're',
  'mi',
  'fa',
  'so',
  'la',
  'ti',
];

const List<String> _exportTileNames = [
  'do',
  're',
  'mi',
  'fa',
  'so',
  'la',
  'ti',
  "do'",
];

String sanitizeExportFilename(String title, String ext) {
  final cleaned = title
      .replaceAll(RegExp(r'[\\/:*?"<>|\x00-\x1f]+'), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
  return '${cleaned.isEmpty ? 'bugu-tunes' : cleaned}.$ext';
}

String formatSheetForExport(Song song, bool letters) {
  final raw = (song.data['sheet'] as String).trim();
  if (song.instrument == Instrument.musicTiles) return raw;
  return displaySheet(raw, letters);
}

String buildSongExportJson(Song song) {
  final rawSheet = (song.data['sheet'] as String).trim();
  final payload = <String, dynamic>{
    'title': song.title,
    'bpm': song.bpm,
    'sheet': song.instrument == Instrument.musicTiles
        ? rawSheet
        : displaySheet(rawSheet, false),
  };
  if (song.data['instrument'] != null) {
    payload['instrument'] = song.data['instrument'];
  }
  if (song.data['subtitle'] != null) {
    payload['subtitle'] = song.data['subtitle'];
  }
  if (song.data['author'] != null) {
    payload['author'] = song.data['author'];
  }
  if (song.data['author_url'] != null) {
    payload['author_url'] = song.data['author_url'];
  }
  if (song.data['notes'] != null) {
    payload['notes'] = song.data['notes'];
  }
  if (song.tags.isNotEmpty) {
    payload['tags'] = song.tags;
  }
  if (song.data['difficulty'] != null) {
    payload['difficulty'] = song.data['difficulty'];
  }
  if (song.data['blueprint_codes'] != null) {
    payload['blueprint_codes'] = song.data['blueprint_codes'];
  }
  return const JsonEncoder.withIndent('  ').convert(payload);
}

List<int> _encodeVlq(int value) {
  final safe = math.max(0, value);
  final out = <int>[safe & 0x7f];
  var remaining = safe >> 7;
  while (remaining > 0) {
    out.insert(0, (remaining & 0x7f) | 0x80);
    remaining >>= 7;
  }
  return out;
}

void _pushUint16(List<int> target, int value) {
  target
    ..add((value >> 8) & 0xff)
    ..add(value & 0xff);
}

void _pushUint32(List<int> target, int value) {
  target
    ..add((value >> 24) & 0xff)
    ..add((value >> 16) & 0xff)
    ..add((value >> 8) & 0xff)
    ..add(value & 0xff);
}

Uint8List buildMidiBytes(
  Song song, {
  String? creditText,
  String? sourceUrl,
}) {
  final safeBpm = song.bpm > 0 ? song.bpm : 120;
  final usPerBeat = (60000000 / safeBpm).round().clamp(1, 0xffffff);
  final program = switch (song.instrument) {
    Instrument.musicTiles => _midiTileProgram,
    Instrument.guitar => _midiGuitarProgram,
    Instrument.recorder => _midiRecorderProgram,
  };

  final track = <int>[];
  final title = song.title.trim();
  if (title.isNotEmpty) {
    final titleBytes = utf8.encode(title);
    track
      ..addAll([0x00, 0xff, 0x03])
      ..addAll(_encodeVlq(titleBytes.length))
      ..addAll(titleBytes);
  }
  final metaText = [
    if (creditText != null && creditText.trim().isNotEmpty) creditText.trim(),
    if (song.data['author_url'] is String &&
        (song.data['author_url'] as String).trim().isNotEmpty)
      (song.data['author_url'] as String).trim(),
    if (sourceUrl != null && sourceUrl.trim().isNotEmpty) sourceUrl.trim(),
  ].join('\n');
  if (metaText.isNotEmpty) {
    final textBytes = utf8.encode(metaText);
    track
      ..addAll([0x00, 0xff, 0x01])
      ..addAll(_encodeVlq(textBytes.length))
      ..addAll(textBytes);
  }

  track
    ..addAll([
      0x00,
      0xff,
      0x51,
      0x03,
      (usPerBeat >> 16) & 0xff,
      (usPerBeat >> 8) & 0xff,
      usPerBeat & 0xff,
    ])
    ..addAll([0x00, 0xc0, program]);

  final events = <({int tick, int order, List<int> bytes})>[];
  for (final note in song.notes) {
    final key = note[0].toInt();
    final startBeat = note[1].toDouble();
    final endBeat = note[2].toDouble();
    final startTick = math.max(0, (startBeat * _midiTicksPerBeat).round());
    final endTick = math.max(
      startTick + 1,
      (endBeat * _midiTicksPerBeat).round(),
    );

    if (song.instrument == Instrument.guitar) {
      final pitches = _guitarChordMidiNotes[key.clamp(0, 6)];
      for (var i = 0; i < pitches.length; i++) {
        final strumStart = math.min(
          endTick - 1,
          startTick + i * _guitarStrumStepTicks,
        );
        events
          ..add((
            tick: strumStart,
            order: 1,
            bytes: [0x90, pitches[i], _midiVelocity],
          ))
          ..add((tick: endTick, order: 0, bytes: [0x80, pitches[i], 0x00]));
      }
    } else if (song.instrument == Instrument.musicTiles) {
      final pitch = _tileMidiNotes[key.clamp(0, 7)];
      events
        ..add((tick: startTick, order: 1, bytes: [0x90, pitch, _midiVelocity]))
        ..add((tick: endTick, order: 0, bytes: [0x80, pitch, 0x00]));
    } else {
      final pitch = _recorderMidiNotes[key.clamp(0, 6)];
      events
        ..add((tick: startTick, order: 1, bytes: [0x90, pitch, _midiVelocity]))
        ..add((tick: endTick, order: 0, bytes: [0x80, pitch, 0x00]));
    }
  }

  events.sort((a, b) {
    final byTick = a.tick.compareTo(b.tick);
    return byTick != 0 ? byTick : a.order.compareTo(b.order);
  });

  var prevTick = 0;
  for (final event in events) {
    final delta = event.tick - prevTick;
    prevTick = event.tick;
    track
      ..addAll(_encodeVlq(delta))
      ..addAll(event.bytes);
  }
  track.addAll([0x00, 0xff, 0x2f, 0x00]);

  final out = <int>[];
  out.addAll(ascii.encode('MThd'));
  _pushUint32(out, 6);
  _pushUint16(out, 0);
  _pushUint16(out, 1);
  _pushUint16(out, _midiTicksPerBeat);

  out.addAll(ascii.encode('MTrk'));
  _pushUint32(out, track.length);
  out.addAll(track);

  return Uint8List.fromList(out);
}

List<List<List<SheetStep>>> _splitBarRows(List<List<SheetStep>> bar) {
  const maxBeatsPerRow = 8;
  if (bar.length <= maxBeatsPerRow) return [bar];
  final rows = <List<List<SheetStep>>>[];
  for (var i = 0; i < bar.length; i += maxBeatsPerRow) {
    rows.add(bar.sublist(i, math.min(i + maxBeatsPerRow, bar.length)));
  }
  return rows;
}

TextPainter _layoutText(
  String text,
  TextStyle style, {
  double maxWidth = double.infinity,
  int? maxLines,
}) {
  return TextPainter(
    text: TextSpan(text: text, style: style),
    textDirection: TextDirection.ltr,
    maxLines: maxLines,
    ellipsis: maxLines == null ? null : '…',
  )..layout(maxWidth: maxWidth);
}

/// Renders a crisp 2x cream-style full score PNG matching Web render-sheet-image.ts.
Future<Uint8List> renderSheetPngBytes(
  Song song, {
  required bool letters,
  required String metaLine,
  required String keyModeTag,
  required String notesPrefix,
  required String footerBrand,
  String? sourceUrl,
}) async {
  const canvasWidth = 960.0;
  const scale = 2.0;
  const padX = 44.0;
  const padTop = 44.0;
  const padBottom = 36.0;
  const contentWidth = canvasWidth - padX * 2;
  const colGap = 16.0;
  const halfColWidth = (contentWidth - colGap) / 2;
  const stepHeight = 56.0;
  const beatRowGap = 8.0;
  const barPadX = 12.0;
  const barPadTop = 26.0;
  const barPadBottom = 12.0;
  const barRowGap = 14.0;
  const inkColor = Color(0xff4b3a55);
  const softInkColor = Color(0xff7d6b86);
  const creamColor = Color(0xfffff8ef);

  double cursorY = padTop;
  final titleTp = _layoutText(
    song.title,
    const TextStyle(
      fontFamily: 'Nunito',
      fontSize: 34,
      fontWeight: FontWeight.w900,
      height: 1.25,
      color: inkColor,
    ),
    maxWidth: contentWidth - 110,
  );
  final titleTop = cursorY;
  cursorY += titleTp.height;

  TextPainter? subtitleTp;
  double subtitleTop = 0;
  if (song.subtitle.isNotEmpty) {
    cursorY += 4;
    subtitleTp = _layoutText(
      song.subtitle,
      const TextStyle(
        fontFamily: 'Nunito',
        fontSize: 16,
        fontWeight: FontWeight.w600,
        height: 1.4,
        color: softInkColor,
      ),
      maxWidth: contentWidth,
    );
    subtitleTop = cursorY;
    cursorY += subtitleTp.height;
  }

  cursorY += 12;
  final metaY = cursorY;
  cursorY += 28;

  TextPainter? notesTp;
  double notesBoxTop = 0;
  double notesBoxHeight = 0;
  final notesRaw = song.data['notes'] as String?;
  if (notesRaw != null && notesRaw.trim().isNotEmpty) {
    cursorY += 10;
    notesTp = _layoutText(
      '$notesPrefix${notesRaw.trim()}',
      const TextStyle(
        fontFamily: 'Nunito',
        fontSize: 14,
        fontWeight: FontWeight.w600,
        height: 1.5,
        color: Color(0xff6b5973),
      ),
      maxWidth: contentWidth - 32,
    );
    notesBoxTop = cursorY;
    notesBoxHeight = notesTp.height + 20;
    cursorY += notesBoxHeight;
  }

  cursorY += 24;

  final bars =
      <
        ({
          int index,
          List<List<List<SheetStep>>> rows,
          double x,
          double y,
          double width,
          double height,
        })
      >[];
  var col = 0;
  var rowTop = cursorY;
  var rowMaxH = 0.0;
  for (var i = 0; i < song.measures.length; i++) {
    final measure = song.measures[i];
    final fullSpan = measure.length > 6;
    final rows = _splitBarRows(measure);
    final h =
        barPadTop +
        rows.length * stepHeight +
        math.max(0, rows.length - 1) * beatRowGap +
        barPadBottom;
    if (fullSpan && col != 0) {
      rowTop += rowMaxH + barRowGap;
      col = 0;
      rowMaxH = 0;
    }
    final x = fullSpan ? padX : padX + col * (halfColWidth + colGap);
    final w = fullSpan ? contentWidth : halfColWidth;
    bars.add((index: i, rows: rows, x: x, y: rowTop, width: w, height: h));
    rowMaxH = math.max(rowMaxH, h);
    if (fullSpan || col == 1) {
      rowTop += rowMaxH + barRowGap;
      col = 0;
      rowMaxH = 0;
    } else {
      col = 1;
    }
  }
  if (col != 0) {
    rowTop += rowMaxH + barRowGap;
  }

  final footerTop = rowTop + 14;
  final totalHeight = footerTop + 34 + padBottom;

  final recorder = ui.PictureRecorder();
  final c = Canvas(recorder);
  c.scale(scale);

  // Cream gradient background.
  c.drawRect(
    Rect.fromLTWH(0, 0, canvasWidth, totalHeight),
    Paint()..color = creamColor,
  );
  c.drawRect(
    Rect.fromLTWH(0, 0, canvasWidth, totalHeight),
    Paint()
      ..shader = const LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [Color(0xfffff2e4), Color(0xffffebf2), Color(0xfff3ecff)],
      ).createShader(Rect.fromLTWH(0, 0, canvasWidth, totalHeight)),
  );

  // Title & badge.
  titleTp.paint(c, Offset(padX, titleTop));
  final badgeTp = _layoutText(
    keyModeTag,
    const TextStyle(
      fontFamily: 'Nunito',
      fontSize: 13,
      fontWeight: FontWeight.w900,
      color: inkColor,
    ),
  );
  final badgeRect = RRect.fromRectAndRadius(
    Rect.fromLTWH(
      canvasWidth - padX - badgeTp.width - 24,
      titleTop + 6,
      badgeTp.width + 24,
      28,
    ),
    const Radius.circular(14),
  );
  c.drawRRect(badgeRect, Paint()..color = Colors.white);
  badgeTp.paint(
    c,
    Offset(badgeRect.left + 12, badgeRect.top + (28 - badgeTp.height) / 2),
  );

  if (subtitleTp != null) {
    subtitleTp.paint(c, Offset(padX, subtitleTop));
  }

  final metaTp = _layoutText(
    metaLine,
    const TextStyle(
      fontFamily: 'Nunito',
      fontSize: 14,
      fontWeight: FontWeight.w800,
      color: softInkColor,
    ),
    maxWidth: contentWidth,
  );
  metaTp.paint(c, Offset(padX, metaY));

  if (notesTp != null) {
    final box = RRect.fromRectAndRadius(
      Rect.fromLTWH(padX, notesBoxTop, contentWidth, notesBoxHeight),
      const Radius.circular(16),
    );
    c.drawRRect(box, Paint()..color = Colors.white.withValues(alpha: .72));
    notesTp.paint(c, Offset(padX + 16, notesBoxTop + 10));
  }

  // Draw bar cards.
  for (final bar in bars) {
    final card = RRect.fromRectAndRadius(
      Rect.fromLTWH(bar.x, bar.y, bar.width, bar.height),
      const Radius.circular(18),
    );
    c.drawRRect(
      card.shift(const Offset(0, 3)),
      Paint()..color = const Color(0x14694465),
    );
    c.drawRRect(card, Paint()..color = Colors.white.withValues(alpha: .94));

    final numTp = _layoutText(
      '${bar.index + 1}',
      const TextStyle(
        fontFamily: 'Nunito',
        fontSize: 12,
        fontWeight: FontWeight.w900,
        color: Color(0xff9b8aa5),
      ),
    );
    numTp.paint(c, Offset(bar.x + 12, bar.y + 7));

    final innerW = bar.width - barPadX * 2;
    for (var r = 0; r < bar.rows.length; r++) {
      final row = bar.rows[r];
      final y = bar.y + barPadTop + r * (stepHeight + beatRowGap);
      const beatGap = 6.0;
      final beatW = (innerW - beatGap * math.max(0, row.length - 1)) / row.length;
      for (var b = 0; b < row.length; b++) {
        final steps = row[b];
        final bx = bar.x + barPadX + b * (beatW + beatGap);
        final stepGap = steps.length > 1 ? 3.0 : 0.0;
        final stepW =
            (beatW - stepGap * math.max(0, steps.length - 1)) / steps.length;
        for (var s = 0; s < steps.length; s++) {
          final step = steps[s];
          final sx = bx + s * (stepW + stepGap);
          final tileRect = RRect.fromRectAndRadius(
            Rect.fromLTWH(sx, y, stepW, stepHeight),
            const Radius.circular(12),
          );
          if (step.symbol == '0' || step.symbol == '-') {
            c.drawRRect(
              tileRect,
              Paint()
                ..color = step.symbol == '0'
                    ? const Color(0xfff4eff6)
                    : const Color(0xfffff2e5),
            );
            final symTp = _layoutText(
              step.symbol,
              const TextStyle(
                fontFamily: 'Nunito',
                fontSize: 18,
                fontWeight: FontWeight.w900,
                color: softInkColor,
              ),
            );
            symTp.paint(
              c,
              Offset(
                sx + (stepW - symTp.width) / 2,
                y + (stepHeight - symTp.height) / 2,
              ),
            );
            continue;
          }

          final noteIdx = step.noteIndex;
          final keyIdx = noteIdx != null && noteIdx < song.notes.length
              ? song.notes[noteIdx][0].toInt()
              : 0;
          final bg = _exportNoteColors[keyIdx % _exportNoteColors.length];
          c.drawRRect(
            tileRect.shift(const Offset(0, 2)),
            Paint()..color = Color.lerp(bg, inkColor, 0.25)!,
          );
          c.drawRRect(tileRect, Paint()..color = bg);

          String mainLabel;
          String subLabel;
          if (song.instrument == Instrument.musicTiles) {
            mainLabel = step.symbol;
            subLabel = step.symbol.startsWith('(')
                ? ''
                : _exportTileNames[keyIdx.clamp(0, 7)];
          } else {
            mainLabel = letters ? noteLetters[keyIdx] : noteDigits[keyIdx];
            subLabel = song.instrument == Instrument.guitar
                ? guitarChords[keyIdx]
                : _exportSolfege[keyIdx];
          }
          final mainTp = _layoutText(
            mainLabel,
            TextStyle(
              fontFamily: 'Nunito',
              fontSize: mainLabel.length > 2 ? 12 : 17,
              fontWeight: FontWeight.w900,
              color: Colors.white,
            ),
            maxLines: 1,
          );
          final hasSub = subLabel.isNotEmpty;
          mainTp.paint(
            c,
            Offset(
              sx + (stepW - mainTp.width) / 2,
              y + (hasSub ? 10 : (stepHeight - mainTp.height) / 2),
            ),
          );
          if (hasSub) {
            final subTp = _layoutText(
              subLabel,
              const TextStyle(
                fontFamily: 'Nunito',
                fontSize: 11,
                fontWeight: FontWeight.w800,
                color: Color(0xe6ffffff),
              ),
              maxLines: 1,
            );
            subTp.paint(
              c,
              Offset(sx + (stepW - subTp.width) / 2, y + 32),
            );
          }
        }
      }
    }
  }

  // Footer.
  final footerTp = _layoutText(
    [
      footerBrand,
      if (sourceUrl != null && sourceUrl.isNotEmpty) sourceUrl,
    ].join('  ·  '),
    const TextStyle(
      fontFamily: 'Nunito',
      fontSize: 13,
      fontWeight: FontWeight.w700,
      color: softInkColor,
    ),
    maxWidth: contentWidth,
    maxLines: 1,
  );
  footerTp.paint(
    c,
    Offset((canvasWidth - footerTp.width) / 2, footerTop),
  );

  final picture = recorder.endRecording();
  final image = await picture.toImage(
    (canvasWidth * scale).ceil(),
    (totalHeight * scale).ceil(),
  );
  picture.dispose();
  final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
  image.dispose();
  return bytes!.buffer.asUint8List();
}
