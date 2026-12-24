import 'dart:convert';
import 'dart:io';

import 'package:bugu_tunes/songs.dart';
import 'package:bugu_tunes/music_tiles/plan.dart';
import 'package:bugu_tunes/main.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('地砖转换按密度、单次和累计节奏偏差判定', () {
    Song sample(String sheet, int bpm) => Song({
      'id': 'test', 'published_at': '', 'title': 'test', 'sheet': sheet, 'bpm': bpm,
    });
    expect(tileBpmLimit(sample('1 | [1234]', 278)), (bpm: 208, bar: 2));
    expect(planRecorderTiles(sample('[1234]', 278)).error, ConversionError.tooDense);
    expect(planRecorderTiles(sample('[1234]', 162)).error, ConversionError.timing);
    expect(planRecorderTiles(sample('[12] [34] [56] [71]', 180)).error, ConversionError.timing);
    expect(planRecorderTiles(sample('1 2 3 4', 278)).plan!.mode, Movement.sprint);
    expect(tileVelocity(const Offset(.1, 0), false), Offset.zero);
    expect(tileVelocity(const Offset(.02, .4), false), Offset(0, 1 / 346));
    expect(tileVelocity(const Offset(1, 1), true).distance, closeTo(1 / 72, 1e-9));
  });

  final songs = readSongs(
    jsonDecode(File('test/fixtures/songs.json').readAsStringSync()),
  );
  test('地砖均分一拍，保留蓝图和八度，按绝对拍放置', () {
    final input = {
      'instrument': 'music_tiles',
      'bpm': 144,
      'sheet': "0 [L1'] - | 1",
      'title': 'T',
      'blueprint_codes': [' A ', 'B'],
    };
    Song read(Map<String, dynamic> data) =>
        Song(parseImport(jsonEncode(data), DateTime.utc(2026)));
    final song = read(input);
    expect(song.payload['sheet'], "0 [71'] - | 1");
    expect(song.payload['blueprint_codes'], ['A', 'B']);
    final plan = TilePlan(song, 144, Movement.auto);
    expect(plan.cells, {
      4: [6],
      6: [7],
      12: [0],
    });
    final pair = read({...input, 'sheet': "(15) [(31')(26)] - 0"});
    final pairedPlan = TilePlan(pair, 144, Movement.auto);
    final pairBoard = TileBoard(pairedPlan, tileSpan);
    final start = pairBoard.pointAt(0);
    expect(pairBoard.tilesUnderfoot(start).values, [0, 4]);
    expect(pairBoard.tilesUnderfoot(start + const Offset(-1, 0)).values, [0]);
    expect(pairBoard.tilesUnderfoot(start + const Offset(0, 3)), isEmpty);
    expect(pair.notes, [
      [0, 0, 1],
      [4, 0, 1],
      [2, 1, 1.5],
      [7, 1, 1.5],
      [1, 1.5, 3],
      [5, 1.5, 3],
    ]);
    expect(pairedPlan.cells, {
      0: [0, 4],
      4: [2, 7],
      6: [1, 5],
    });
    expect(pairedPlan.notes.take(2), [
      [0, 0, 208],
      [4, 0, 208],
    ]);
    expect(pairedPlan.length, 16);
    expect(pairedPlan.ms, 104);
    final star = TilePlan(
      read({
        ...input,
        'sheet':
            "(15) [1234] 5 [71'] | 6 5 (31') - | 4 6 5 2 | [(35)(24)] 2 1 -",
      }),
      144,
      Movement.auto,
    );
    final board = TileBoard(star, 18);
    expect(board.path.length, greaterThan(2));
    final occupied = <(int, int)>{};
    for (final p in board.spots) {
      for (int x = p.x; x < p.x + (p.across ? p.tiles.length * 2 : 2); x++) {
        for (int y = p.y; y < p.y + (p.across ? 2 : p.tiles.length * 2); y++) {
          expect(occupied.add((x, y)), isTrue);
        }
      }
    }
    expect(occupied.length, 92);
    expect(pairedPlan.counts, [1, 1, 1, 0, 1, 1, 0, 1]);
    for (final inst in ['recorder', 'guitar']) {
      expect(
        () => Song({...pair.data, 'instrument': inst}),
        throwsFormatException,
      );
    }
    expect(plan.length, 16);
    final fast = TilePlan(
      read({...input, 'sheet': "[12345671']"}),
      240,
      Movement.auto,
    );
    expect(fast.ms, 72);
    expect(TileBoard(fast, null).spots.map((p) => p.x), [
      0,
      2,
      0,
      2,
      0,
      2,
      0,
      2,
    ]);
    expect(fast.cells.values.expand((v) => v), [0, 1, 2, 3, 4, 5, 6, 7]);
    for (final bad in [
      "()",
      "(123)",
      "(10)",
      "[(12)(3-)]",
      "(12')",
      "2'",
      "1''",
      "[1,2]",
      "0'",
      "[1']'",
      "[1'']",
    ]) {
      expect(() => read({...input, 'sheet': bad}), throwsFormatException);
    }
    expect(
      () => read({
        ...input,
        'blueprint_codes': [1],
      }),
      throwsFormatException,
    );
    expect(
      () => read({...input, 'instrument': 'recorder', 'blueprint_codes': []}),
      throwsFormatException,
    );
  });
  test('测试曲目可按原速演奏，ID 唯一，分拍之间不重叠', () {
    expect(songs, isNotEmpty);
    expect(songs.map((s) => s.id).toSet(), hasLength(songs.length));
    for (final song in songs) {
      expect(song.notes, isNotEmpty);
      num end = 0;
      for (final n in song.notes) {
        expect(n[0], inInclusiveRange(0, 6));
        expect(n[1], greaterThanOrEqualTo(end));
        expect(
          (n[2] - n[1]) * 60000 / song.bpm,
          greaterThanOrEqualTo(60),
          reason: song.title,
        );
        end = n[2];
      }
      expect(end, lessThanOrEqualTo(song.beats));
    }
  });
  test('休止与延长跨小节，数字和字母共用同一套节拍', () {
    final song = Song(
      parseImport(
        '{"title":"T","bpm":120,"sheet":"|0 A||[-s] [304] - |"}',
        DateTime.utc(2026),
      ),
    );
    expect(song.bars, [0, 2]);
    expect(song.local, isTrue);
    expect(song.notes, [
      [0, 1, 2.5],
      [1, 2.5, 3],
      [2, 3, 3 + 1 / 3],
      [3, 3 + 2 / 3, 5],
    ]);
  });
  test('按拍拆分音格，延音继承音符，休止切断延音，编辑文本原样保留', () {
    const source = '[aS] [21] [-40] 6 | [-s] [J-KK--] 0 -';
    final song = Song({...songs.first.data, 'sheet': source, 'bpm': 120});
    expect(song.duration, '0:04');
    expect(song.payload['sheet'], source);
    expect(song.beats, 8);
    expect(song.measures.first.map((beat) => beat.length), [2, 2, 3, 1]);
    expect(
      song.measures.first.expand((beat) => beat).map((s) => s.symbol).join(),
      'ASSA-F0K',
    );
    expect(song.measures.first.expand((beat) => beat).map((s) => s.noteIndex), [
      0,
      1,
      2,
      3,
      3,
      4,
      null,
      5,
    ]);
    expect(song.measures.last.expand((beat) => beat).map((s) => s.noteIndex), [
      5,
      6,
      7,
      7,
      8,
      9,
      9,
      9,
      null,
      null,
    ]);
  });
  test('拒绝无效导入、未知字段和全休止的谱面', () {
    for (final sheet in ['0 -', '[A8]', 'AS', '[]', 'C']) {
      expect(
        () => parseImport(
          '{"title":"X","bpm":120,"sheet":"$sheet"}',
          DateTime.now(),
        ),
        throwsFormatException,
      );
    }
    for (final field in [
      '"extra":0',
      '"instrument":"piano"',
      '"tags":[1]',
      '"id":"public"',
    ]) {
      expect(
        () => parseImport(
          '{"title":"X","bpm":120,"sheet":"A",$field}',
          DateTime.now(),
        ),
        throwsFormatException,
      );
    }
  });
  test('与网页一样按照北京时间每天轮换，始终保留最新三首', () {
    final pool = List.generate(
      18,
      (index) =>
          Song({...songs.first.data, 'id': index.toString().padLeft(8, '0')}),
    );
    final before = dailySongs(pool, DateTime.utc(2026, 12, 13, 15, 59));
    final after = dailySongs(pool, DateTime.utc(2026, 12, 13, 16));
    expect(before.take(3), pool.take(3));
    expect(after.take(3), pool.take(3));
    expect(after[3], before[12]);
    expect(after.toSet(), pool.toSet());
  });
  test('关键词跨字段匹配，曲名优先，保留原始谱面并剔除发布信息', () {
    final a = Song({
      ...songs.first.data,
      'title': 'AB',
      'author': 'K',
      'difficulty': 1,
      'tags': ['Vocaloid'],
      'subtitle': '千本桜',
    });
    final b = Song({...songs.first.data, 'title': 'K', 'author': 'AB'});
    expect(searchSongs([a, b], 'K'), [b, a]);
    expect(searchSongs([a, b], 'AB K Easy vocaloid 千本桜'), [a]);
    expect(a.payload.containsKey('sheet'), true);
    expect(a.payload.containsKey('published_at'), false);
    expect(a.payload.containsKey('id'), false);
  });
  test('吉他和弦键位、分拍、跨小节延音与共享协议一致', () {
    final song = Song({
      ...songs.first.data,
      'sheet': 'a - | - 0 [23] F | J K L -',
      'instrument': 'guitar',
    });
    expect(song.matches('吉他'), isTrue);
    expect(song.matches('竖笛'), isFalse);
    expect(song.toJson()['instrument'], 'guitar');
    expect(song.payload['instrument'], 'guitar');
    expect(song.notes.map((n) => guitarChords[n.first.toInt()]), [
      'C',
      'Dm',
      'Em',
      'F',
      'G',
      'Am',
      'G7',
    ]);
    expect(song.bars, [0, 2, 6]);
    expect(song.notes, [
      [0, 0, 3],
      [1, 4, 4.5],
      [2, 4.5, 5],
      [3, 5, 6],
      [4, 6, 7],
      [5, 7, 8],
      [6, 8, 10],
    ]);
    expect(previewNotes(song, 120, 0, 5000).first, [0, 0, 2000]);
    expect(previewNotes(song, 120, 1000, 3000), [
      [1, 1000, 1250],
      [2, 1250, 1500],
      [3, 1500, 2000],
    ]);
    expect(previewNotes(song, 60, 0, 5000).first, [0, 0, 2800]);
    expect(
      () => Song({...song.data, 'instrument': 'ukulele'}),
      throwsFormatException,
    );
  });

  test('吉他 PCM 和 Web 共用七个 2.8 秒单声道采样', () {
    final wav = File('assets/guitar.wav').readAsBytesSync();
    expect(wav.length, 44 + 7 * 67200 * 2);
    expect(
      wav,
      orderedEquals(File('../web/public/audio/guitar.wav').readAsBytesSync()),
    );
  });
  test('试听片段裁剪跨小节延音，保留休止与分拍时间', () {
    final song = Song({...songs.first.data, 'sheet': '1 - | - 0 [23] -'});
    expect(previewNotes(song, 120, 1000, 3000), [
      [0, 0, 500],
      [1, 1000, 1250],
      [2, 1250, 2000],
    ]);
    expect(previewNotes(song, 120, 1500, 2000), isEmpty);
  });
}
