import 'dart:math' as math;

import '../songs.dart';

enum EnsembleGroup { station, linked, reverse, sameTitle, library }

typedef EnsemblePartner = ({
  Song song,
  EnsembleGroup group,
  double offset,
  int bpm,
});

// 只索引明确搭配的谱面。站长配对可双向进入，作者的单向关联不代表对方也推荐。
Map<String, Map<String, EnsemblePartner>> ensemblePartners(
  List<Song> songs,
  List<Map<String, dynamic>> picks,
) {
  final available = {
    for (final s in songs)
      if (!s.local && s.instrument != Instrument.musicTiles) s.id: s,
  };
  final result = <String, Map<String, EnsemblePartner>>{};
  for (final pick in picks) {
    final a = available[pick['base_id']];
    final b = available[pick['song_id']];
    if (a == null || b == null) continue;
    final offset = (pick['offset_beats'] as num?)?.toDouble() ?? 0.0;
    (result[a.id] ??= {})[b.id] = (
      song: b,
      group: EnsembleGroup.station,
      offset: offset,
      bpm: a.bpm,
    );
    (result[b.id] ??= {})[a.id] = (
      song: a,
      group: EnsembleGroup.station,
      offset: offset == 0 ? 0.0 : -offset,
      bpm: a.bpm,
    );
  }
  for (final song in songs) {
    for (final entry in song.ensemble.entries) {
      final b = available[entry.key];
      if (b == null) continue;
      (result[song.id] ??= {})[b.id] ??= (
        song: b,
        group: EnsembleGroup.linked,
        offset: entry.value,
        bpm: song.bpm,
      );
    }
  }
  return result;
}

// 选曲时写谱页可能还没有音符或标题，不需要构造一份临时曲谱。
typedef EnsembleSource = ({
  String? id,
  String title,
  Instrument instrument,
  int? bpm,
  Map<String, double> links,
});

EnsembleSource ensembleSource(Song song) => (
  id: song.id,
  title: song.title,
  instrument: song.instrument,
  bpm: song.bpm,
  links: song.ensemble,
);

double ensembleOffset(EnsembleSource first, Song second) {
  if (first.links.containsKey(second.id)) return first.links[second.id]!;
  final reverse = second.ensemble[first.id];
  return reverse == null || reverse == 0 ? 0 : -reverse;
}

String _titleStem(String title) => title
    .toLowerCase()
    .replaceAll(RegExp(r'\s+'), '')
    .replaceFirst(RegExp(r'[(（][^()（）]+[)）]$'), '');

Map<EnsembleGroup, List<Song>> ensembleChoices(
  List<Song> songs, {
  required EnsembleSource? base,
  required Set<String> excluded,
  required bool publicOnly,
  Map<String, EnsemblePartner>? partners,
  String query = '',
  Instrument? filter,
}) {
  final groups = {for (final group in EnsembleGroup.values) group: <Song>[]};
  final title = base == null ? '' : _titleStem(base.title);
  for (final song in searchSongs(songs, query)) {
    if (song.instrument == Instrument.musicTiles ||
        filter != null && song.instrument != filter ||
        publicOnly && song.local ||
        song.id == base?.id ||
        excluded.contains(song.id)) {
      continue;
    }
    final group = partners?[song.id]?.group == EnsembleGroup.station
        ? EnsembleGroup.station
        : base != null && base.links.containsKey(song.id)
        ? EnsembleGroup.linked
        : base != null && song.ensemble.containsKey(base.id)
        ? EnsembleGroup.reverse
        : title.isNotEmpty && title == _titleStem(song.title)
        ? EnsembleGroup.sameTitle
        : EnsembleGroup.library;
    groups[group]!.add(song);
  }
  if (base != null) {
    groups[EnsembleGroup.sameTitle]!.sort((a, b) {
      if (a.instrument != b.instrument) {
        return a.instrument == base.instrument ? 1 : -1;
      }
      final bpm = base.bpm;
      return bpm == null
          ? 0
          : (a.bpm - bpm).abs().compareTo((b.bpm - bpm).abs());
    });
  }
  return groups;
}

typedef EnsemblePart = ({Song song, double start});

List<EnsemblePart> alignParts(Song a, Song b, double offset) => [
  (song: a, start: math.max(0.0, -offset)),
  (song: b, start: math.max(0.0, offset)),
];

typedef EnsembleCell = ({String symbol, double start, double end, int? bar});

// 两份谱面的小节长度可以不同。按拍位换行，跨行的音只在起音处标一次键。
List<List<EnsembleCell>> ensembleLines(EnsemblePart part, int beatsPerLine) {
  final lines = List.generate(
    ((part.start + part.song.beats) / beatsPerLine).ceil(),
    (_) => <EnsembleCell>[],
  );
  var beat = part.start;
  for (final (barIndex, bar) in part.song.measures.indexed) {
    for (final (beatIndex, steps) in bar.indexed) {
      for (final (i, step) in steps.indexed) {
        final start = beat + i / steps.length;
        final end = beat + (i + 1) / steps.length;
        final row = start ~/ beatsPerLine;
        final boundary = ((row + 1) * beatsPerLine).toDouble();
        lines[row].add((
          symbol: step.symbol,
          start: start,
          end: math.min(end, boundary),
          bar: beatIndex == 0 && i == 0 ? barIndex + 1 : null,
        ));
        if (end > boundary) {
          lines[row + 1].add((
            symbol: step.symbol == '0' ? '0' : '-',
            start: boundary,
            end: end,
            bar: null,
          ));
        }
      }
      beat++;
    }
  }
  return lines;
}
