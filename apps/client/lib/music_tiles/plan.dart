import 'dart:math' as math;

import '../songs.dart';

const tileSymbols = ['1', '2', '3', '4', '5', '6', '7', "1'"];

enum Movement { auto, walk, run, sprint }

const stepTime = {Movement.walk: 346, Movement.run: 104, Movement.sprint: 72};

class TilePlan {
  final counts = List<int>.filled(8, 0);
  final cells = <int, List<int>>{};
  final bars = <int>{};
  late final Movement mode;
  late final int ms, length;
  late final double bpm;
  TilePlan(Song song, int tempo, Movement movement) {
    final groups = <({double beat, List<int> keys})>[];
    for (final note in song.notes) {
      final beat = note[1].toDouble(), key = note[0].toInt();
      if (groups.isEmpty || groups.last.beat != beat) {
        groups.add((beat: beat, keys: [key]));
      } else {
        groups.last.keys.add(key);
      }
      counts[key]++;
    }
    // 单音最小间距为半砖，双音同时占两列，前后至少留整砖。
    double density = 0;
    for (int i = 1; i < groups.length; i++) {
      final a = groups[i - 1], b = groups[i];
      density = math.max(
        density,
        math.max(a.keys.length, b.keys.length) / (b.beat - a.beat),
      );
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
  late final int cols, rows;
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
    for (final e in cells.entries) {
      final step = e.key, p = position(step);
      side = e.value.length == 2
          ? -1
          : cells.containsKey(step - 1)
          ? -side
          : cells.containsKey(step + 1)
          ? -1
          : 0;
      spots.add((
        step: step,
        x: p.x - 1 + (p.across ? side : 0),
        y: p.y - 1 + (p.across ? 0 : side),
        across: p.across,
        tiles: e.value,
      ));
    }
    cols = x + 4;
    rows = high - low + 4;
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
