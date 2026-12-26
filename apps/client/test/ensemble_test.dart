import 'dart:convert';

import 'package:bugu_tunes/ensemble/ensemble.dart';
import 'package:bugu_tunes/main.dart';
import 'package:bugu_tunes/sheet/song_export.dart';
import 'package:bugu_tunes/songs.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  Song score(
    String id, {
    String title = '练习',
    String instrument = 'recorder',
    String sheet = '1',
    int bpm = 120,
    List<Map<String, dynamic>>? links,
  }) => Song({
    'id': id,
    'published_at': '2026-01-01',
    'title': title,
    'sheet': sheet,
    'bpm': bpm,
    'instrument': instrument,
    'ensemble': ?links,
  });

  test('合奏推荐双向保留基准速度，去重并忽略下架、地砖和仅同名的谱面', () {
    final a = score(
      'part0001',
      links: [
        {'song_id': 'part0002'},
        {'song_id': 'part0003'},
        {'song_id': 'part0004'},
        {'song_id': 'part0005'},
      ],
    );
    final b = score('part0002', bpm: 80);
    final c = score('part0003');
    final tiles = score('part0004', instrument: 'music_tiles');
    final sameTitle = score('part0006');
    final matches = ensemblePartners(
      [a, b, c, tiles, sameTitle],
      [
        {'base_id': 'part0001', 'song_id': 'part0002', 'offset_beats': .5},
        {'base_id': 'part0005', 'song_id': 'part0006'},
      ],
    );
    expect(matches.keys, ['part0001', 'part0002']);
    expect(matches[a.id]!.keys, [b.id, c.id]);
    expect(matches[a.id]![b.id]!.offset, .5);
    expect(matches[a.id]![c.id]!.group, EnsembleGroup.linked);
    expect(matches[b.id]![a.id], (
      song: a,
      group: EnsembleGroup.station,
      offset: -.5,
      bpm: 120,
    ));
  });

  test('以第一份谱的关联为准，反向推荐取相反拍差，不修改原谱', () {
    final a = score(
      'part0001',
      links: [
        {'song_id': 'part0002', 'offset_beats': -1.5},
      ],
    );
    final b = score('part0002');
    final c = score(
      'part0002',
      links: [
        {'song_id': 'part0001'},
      ],
    );
    expect(ensembleOffset(ensembleSource(a), b), -1.5);
    expect(ensembleOffset(ensembleSource(b), a), 1.5);
    expect(ensembleOffset(ensembleSource(c), a), 0);
    expect(b.payload, isNot(contains('ensemble')));
    expect(jsonDecode(buildSongExportJson(a)), isNot(contains('ensemble')));
    expect(
      parseImport(jsonEncode(a.payload), DateTime.utc(2026))['ensemble'],
      a.data['ensemble'],
    );
    expect(a.toJson(), isNot(contains('ensemble')));
  });

  test('合奏选曲排除自己、已选曲和地砖，按关联、同名异乐器及速度分组', () {
    final a = score(
      'part0001',
      links: [
        {'song_id': 'part0002'},
      ],
    );
    final b = score('part0002', title: '搭档');
    final c = score(
      'part0003',
      links: [
        {'song_id': 'part0001'},
      ],
    );
    final d = score(
      'part0004',
      title: '练 习（吉他）',
      instrument: 'guitar',
      bpm: 70,
    );
    final e = score(
      'part0005',
      title: '练习 (伴奏)',
      instrument: 'guitar',
      bpm: 105,
    );
    final f = score('part0006');
    final local = score('local-42', title: '本机');
    final songs = [
      a,
      b,
      c,
      f,
      d,
      e,
      score('part0007', instrument: 'music_tiles'),
      score('part0008'),
      local,
    ];
    final choices = ensembleChoices(
      songs,
      base: ensembleSource(a),
      excluded: {'part0008'},
      publicOnly: false,
    );
    expect(choices[EnsembleGroup.linked], [b]);
    expect(choices[EnsembleGroup.reverse], [c]);
    expect(choices[EnsembleGroup.sameTitle], [e, d, f]);
    expect(choices[EnsembleGroup.library], [local]);
    expect(
      ensembleChoices(
        songs,
        base: null,
        excluded: {},
        publicOnly: true,
        filter: Instrument.guitar,
        query: '伴奏',
      ).values.expand((list) => list),
      [e],
    );
    expect(
      ensembleChoices(
        songs,
        base: null,
        excluded: {},
        publicOnly: true,
        query: '本机',
      ).values.expand((list) => list),
      isEmpty,
    );
  });

  test('起拍为负时推迟第一份谱，跨行只续音，分拍和小节号按各自位置显示', () {
    final a = score('part0001', sheet: '0 0 0 | 1 [01] -');
    final b = score('part0002', instrument: 'guitar');
    final parts = alignParts(a, b, -.5);
    expect(parts.map((p) => p.start), [.5, 0]);
    final rows = ensembleLines(parts.first, 4);
    expect(rows.first.last, (symbol: 'A', start: 3.5, end: 4.0, bar: 2));
    expect(rows.last.first, (symbol: '-', start: 4.0, end: 4.5, bar: null));
    expect(rows.last[2], (symbol: 'A', start: 5.0, end: 5.5, bar: null));
    expect(previewNotes(a, 120, 0, 3250, delayBeats: parts.first.start), [
      [0, 1750, 2250],
      [0, 2500, 3250],
    ]);
    expect(previewNotes(b, 120, 0, 3250), [
      [0, 0, 2800],
    ]);
    expect(ensembleLines(alignParts(a, b, 64).last, 8)[8].first.start, 64);
  });

  test('关联协议仅允许公开 ID、至多八份且不重复、半拍步长和正负 64 拍', () {
    final valid = {'song_id': 'part0002', 'offset_beats': 64};
    expect(score('part0001', links: [valid]).ensemble['part0002'], 64);
    for (final links in [
      [valid, valid],
      [
        {'song_id': 'part0001'},
      ],
      [
        {'song_id': 'local-32'},
      ],
      [
        {...valid, 'offset_beats': .25},
      ],
      [
        {...valid, 'offset_beats': -64.5},
      ],
      List.generate(9, (i) => {'song_id': 'another$i'}),
    ]) {
      expect(() => score('part0001', links: links), throwsFormatException);
    }
    expect(
      () => score('part0001', instrument: 'music_tiles', links: [valid]),
      throwsFormatException,
    );
  });
}
