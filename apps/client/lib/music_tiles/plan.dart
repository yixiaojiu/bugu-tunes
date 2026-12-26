import 'dart:math' as math;
import 'dart:ui' show Offset;

import '../songs.dart';

const tileSymbols = ['1', '2', '3', '4', '5', '6', '7', "1'"];

enum Movement { auto, walk, run, sprint }

const stepTime = {Movement.walk: 346, Movement.run: 104, Movement.sprint: 72};

({
  List<({double beat, List<int> keys})> groups,
  double density,
  double denseBeat,
})
_groupTiles(Song song) {
  final groups = <({double beat, List<int> keys})>[];
  for (final note in song.notes) {
    final beat = note[1].toDouble(), key = note[0].toInt();
    if (groups.isEmpty || groups.last.beat != beat) {
      groups.add((beat: beat, keys: [key]));
    } else {
      groups.last.keys.add(key);
    }
  }
  double density = 0, denseBeat = 0;
  for (int i = 1; i < groups.length; i++) {
    final a = groups[i - 1], b = groups[i];
    final required = math.max(a.keys.length, b.keys.length) / (b.beat - a.beat);
    if (required > density) {
      density = required;
      denseBeat = b.beat;
    }
  }
  return (groups: groups, density: density, denseBeat: denseBeat);
}

({int bpm, int bar})? tileBpmLimit(Song song) {
  final grouped = _groupTiles(song);
  if (grouped.density == 0) return null;
  final max = 60000 / (grouped.density * stepTime[Movement.sprint]!);
  return (
    bpm: double.parse(max.toStringAsFixed(8)).floor(),
    bar: song.bars.lastIndexWhere((start) => start <= grouped.denseBeat) + 1,
  );
}

class TilePlan {
  final counts = List<int>.filled(8, 0);
  final cells = <int, List<int>>{};
  final bars = <int>{};
  late final Movement mode;
  late final int ms, length;
  late final double bpm;
  TilePlan(Song song, int tempo, Movement movement) {
    final (:groups, :density, denseBeat: _) = _groupTiles(song);
    for (final note in song.notes) {
      counts[note.first.toInt()]++;
    }
    final beat = 60000 / tempo;
    var selected = movement;
    if (movement == Movement.auto) {
      // 保持原速时比较起音误差，同分选短路线，都放不下时用冲刺降速。
      selected = Movement.sprint;
      var bestError = double.infinity;
      for (final candidate in stepTime.entries) {
        final step = candidate.value;
        if (beat < density * step) continue;
        final stepsPerBeat = beat / step;
        var error = 0.0;
        for (final g in groups) {
          final offset = (g.beat * stepsPerBeat).round() * step - g.beat * beat;
          error += offset * offset;
        }
        if (error < bestError) {
          bestError = error;
          selected = candidate.key;
        }
      }
    }
    mode = selected;
    ms = stepTime[mode]!;
    final scale = math.max(beat / ms, density);
    bpm = 60000 / (scale * ms);
    int bar = 0;
    for (final g in groups) {
      final step = (g.beat * scale).round();
      cells[step] = g.keys;
      while (bar < song.bars.length && song.bars[bar] <= g.beat) {
        bars.add(step);
        bar++;
      }
    }
    length = math.max(cells.keys.last + 2, (song.beats * scale).round());
  }
  List<List<int>> get notes => [
    for (final e in cells.entries)
      for (final tile in e.value) [tile, e.key * ms, (e.key + 2) * ms],
  ];
}

class TileBoard {
  final path = <({int step, int x, int y})>[];
  final spots = <({int step, int x, int y, bool across, List<int> tiles})>[];
  late final int cols, rows, gridX, gridY;
  TileBoard(TilePlan plan, int? span) {
    final cells = plan.cells, last = plan.length - 1;
    bool split(int i) =>
        cells.containsKey(i) &&
        (cells[i]!.length == 2 ||
            cells.containsKey(i - 1) ||
            cells.containsKey(i + 1));
    bool clear(int i) {
      if (split(i - 1) || split(i) || split(i + 1)) return false;
      return !((cells.containsKey(i - 1) || split(i - 2)) &&
          (cells.containsKey(i + 1) || split(i + 2)));
    }

    int start = 0, x = 0, y = 0, dir = -1, low = 0, high = 0;
    path.add((step: 0, x: 0, y: 0));
    while (span != null && last - start > span + 4) {
      final target = start + math.max<int>(6, dir < 0 ? y + span : -y);
      int bend = last;
      var cost = double.infinity;
      for (
        int i = math.max(start + 6, target - 6);
        i <= last - 10 && i <= target + cost;
        i++
      ) {
        if (!clear(i) || !clear(i + 6)) continue;
        int penalty = (i - target).abs();
        for (int j = i; j <= i + 6; j++) {
          if (cells.containsKey(j)) penalty += j == i || j == i + 6 ? 4 : 1;
          if (plan.bars.contains(j)) penalty--;
        }
        if (penalty < cost) {
          bend = i;
          cost = penalty.toDouble();
        }
      }
      if (bend == last) break;
      y += dir * (bend - start);
      low = math.min(low, y);
      high = math.max(high, y);
      path.add((step: bend, x: x, y: y));
      start = bend + 6;
      x += 6;
      dir = -dir;
      path.add((step: start, x: x, y: y));
    }
    y += dir * (last - start);
    low = math.min(low, y);
    high = math.max(high, y);
    path.add((step: last, x: x, y: y));
    for (int i = 0; i < path.length; i++) {
      final p = path[i];
      path[i] = (step: p.step, x: p.x + 2, y: p.y + 2 - low);
    }
    int side = 0;
    // 粗网格有四种起点。只统计居中单音，不为对齐改变落点和节奏。
    final aligned = [0, 0, 0, 0];
    for (final e in cells.entries) {
      final step = e.key, p = position(step);
      side = e.value.length == 2
          ? -1
          : cells.containsKey(step - 1)
          ? -side
          : cells.containsKey(step + 1)
          ? -1
          : 0;
      final x = p.x - 1 + (p.across ? side : 0);
      final y = p.y - 1 + (p.across ? 0 : side);
      if (side == 0) aligned[x % 2 + 2 * (y % 2)]++;
      spots.add((step: step, x: x, y: y, across: p.across, tiles: e.value));
    }
    final origin = aligned.indexOf(aligned.reduce(math.max));
    gridX = origin % 2;
    gridY = origin ~/ 2;
    cols = x + 4;
    rows = high - low + 4;
  }

  Offset pointAt(double step) {
    final index = step.floor();
    final a = position(index), b = position(index + 1);
    return Offset(
      a.x + (b.x - a.x) * (step - index),
      a.y + (b.y - a.y) * (step - index),
    );
  }

  Map<int, int> tilesUnderfoot(Offset foot) {
    final hits = <int, int>{};
    for (final spot in spots) {
      final along = spot.across ? foot.dy - spot.y : foot.dx - spot.x;
      if (along < 0 || along >= 2) continue;
      // 只在横向留脚掌宽度，走在砖缝上可同时踩中两块砖。
      final across = spot.across ? foot.dx - spot.x : foot.dy - spot.y;
      for (final (side, key) in spot.tiles.indexed) {
        if ((across - (side * 2 + 1)).abs() < 1.4) {
          hits[spot.step * 2 + side] = key;
        }
      }
    }
    return hits;
  }

  ({int x, int y, bool across}) position(int step) {
    int lo = 0, hi = path.length - 1;
    while (hi - lo > 1) {
      final mid = (lo + hi) ~/ 2;
      if (path[mid].step <= step) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    final a = path[lo], b = path[hi];
    return (
      x: a.x + (b.x - a.x).sign * (step - a.step),
      y: a.y + (b.y - a.y).sign * (step - a.step),
      across: a.x == b.x,
    );
  }
}

Offset tileVelocity(Offset stick, bool sprint) {
  final length = stick.distance;
  if (length < .14) return Offset.zero;
  final mode = sprint
      ? Movement.sprint
      : length < .65
      ? Movement.walk
      : Movement.run;
  final direction = Offset(
    stick.dx.abs() < length * .15 ? 0 : stick.dx,
    stick.dy.abs() < length * .15 ? 0 : stick.dy,
  );
  return direction / (direction.distance * stepTime[mode]!);
}

const tileSpan = 12;

enum ConversionError { tooDense, timing, overlap }

({TilePlan? plan, ConversionError? error}) planRecorderTiles(Song song) {
  final limit = tileBpmLimit(song);
  if (limit != null && song.bpm > limit.bpm) {
    return (plan: null, error: ConversionError.tooDense);
  }
  final plan = TilePlan(song, song.bpm, Movement.auto);
  final beatMs = 60000 / song.bpm;
  final steps = plan.cells.keys.toList();
  double total = 0;
  const timing = (plan: null, error: ConversionError.timing);
  // 同时检查每个起音和相邻间隔，避免短音一早一晚。
  for (final (i, step) in steps.indexed) {
    final beat = song.notes[i][1];
    if ((step * plan.ms - beat * beatMs).abs() > 40) return timing;
    if (i == 0) continue;
    final interval = (beat - song.notes[i - 1][1]) * beatMs;
    final error = ((step - steps[i - 1]) * plan.ms - interval).abs() / interval;
    if (error > .35) return timing;
    total += error;
  }
  if (total > (song.notes.length - 1) * .12) return timing;
  final board = TileBoard(plan, tileSpan);
  final occupied = <int>{};
  for (final spot in board.spots) {
    final cell = spot.y * board.cols + spot.x;
    occupied.addAll([cell, cell + 1, cell + board.cols, cell + board.cols + 1]);
  }
  if (occupied.length != song.notes.length * 4) {
    return (plan: null, error: ConversionError.overlap);
  }
  return (plan: plan, error: null);
}
