import 'dart:convert';
import 'dart:io';

import 'package:bugu_tunes/songs.dart';
import 'package:bugu_tunes/main.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final songs = readSongs(
    jsonDecode(File('test/fixtures/songs.json').readAsStringSync()),
  );
  test('测试曲目可按原速演奏，ID 唯一，分拍之间不重叠', () {
    expect(songs.length, 2);
    expect(songs.map((s) => s.id).toSet(), hasLength(songs.length));
    for (final song in songs) {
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
  test('试奏曲保留原网站 ID、起拍和完整音序', () {
    final tiny = songs.firstWhere((s) => s.id == 'plgvcyls');
    expect(tiny.notes, hasLength(42));
    expect(tiny.beats, 48);
    expect(tiny.duration, '0:32');
    final fast = songs.firstWhere((s) => s.id == 'm4g9s2k7');
    expect(fast.notes, hasLength(319));
    expect(fast.bars, hasLength(27));
    expect(fast.beats, 376);
    expect(fast.matches('米糕mgggg'), isTrue);
    expect(fast.matches('vocaloid'), isTrue);
    expect(fast.matches('千本桜'), isTrue);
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
    final song = Song({...songs.first.data, 'sheet': source});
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
    });
    final b = Song({...songs.first.data, 'title': 'K', 'author': 'AB'});
    expect(searchSongs([a, b], 'K'), [b, a]);
    expect(searchSongs([a, b], 'AB K Easy'), [a]);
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
