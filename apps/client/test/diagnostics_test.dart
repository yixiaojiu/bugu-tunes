import 'dart:convert';
import 'dart:io';

import 'package:bugu_tunes/diagnostics.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late Directory dir;
  setUp(() => dir = Directory.systemTemp.createTempSync('bugu-log'));
  tearDown(() => dir.deleteSync(recursive: true));

  test('跨年、重启及导出只保留当前日期和前两个自然日', () async {
    final log = WindowsDiagnostics(dir);
    for (var i = 0; i < 4; i++) {
      log.write('event$i', at: DateTime(2026, 12, 30 + i, 23, 59));
    }
    final text = utf8.decode(
      await log.export(at: DateTime(2027, 1, 2, 23, 59)),
    );
    expect(text, isNot(contains('event0')));
    expect(text, stringContainsInOrder(['event1', 'event2', 'event3']));
    final reopened = WindowsDiagnostics(dir);
    reopened.write('new', at: DateTime(2027, 1, 3));
    final snapshot = utf8.decode(
      await reopened.export(at: DateTime(2027, 1, 4)),
    );
    expect(snapshot, isNot(contains('event2')));
    expect(snapshot, stringContainsInOrder(['event3', 'new']));
    expect(log.dir.listSync(), hasLength(2));
  });

  test('按 UTF-8 字节轮换，导出会等待写入且保留最后一次错误', () async {
    final log = WindowsDiagnostics(dir);
    final line = '测' * 3000;
    final date = DateTime(2026, 12, 25);
    for (var i = 0; i < 4; i++) {
      final at = date.add(Duration(days: i));
      log.write('first', at: at);
      for (var j = 0; j < 130; j++) {
        log.write(line, at: at);
      }
      log.write('failed day$i', at: at);
    }
    final bytes = await log.export(at: DateTime(2026, 12, 28));
    final text = utf8.decode(bytes);
    expect(bytes.length, lessThanOrEqualTo(3000000));
    expect(text, isNot(contains('first')));
    expect(text, isNot(contains('day0')));
    expect(text, stringContainsInOrder(['day1', 'day2', 'day3']));
    expect(log.dir.listSync(), hasLength(6));
    for (final f in log.dir.listSync().whereType<File>()) {
      expect(f.lengthSync(), lessThanOrEqualTo(500000));
    }
  });

  test('错误只记录异常类型和项目内的堆栈位置', () {
    final stack = StackTrace.fromString(
      '#0 load (package:bugu_tunes/catalog.dart:14:27)\n'
      '#1 read (file:///Users/private/profile.dart:5:8)',
    );
    expect(
      diagnosticError(
        StateError('private'),
        StackTrace.fromString(
          '#00 abs 0000ffff virt 000abcd /home/private/libapp.so',
        ),
      ),
      'error=StateError virt 000abcd',
    );
    expect(
      diagnosticError(const FormatException('private'), stack),
      'error=FormatException package:bugu_tunes/catalog.dart:14:27',
    );
  });
}
