import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

// 事件只传入固定名称和诊断字段。异常消息、完整路径和请求内容不写入日志。
void Function(String event)? diagnostic;

String diagnosticError(Object error, StackTrace? stack) {
  final frames = RegExp(
    r'package:bugu_tunes/[\w/.-]+\.dart:\d+:\d+|\bvirt [\da-fA-F]+\b',
  ).allMatches(stack.toString()).take(6).map((match) => match[0]).join(' ');
  return 'error=${error.runtimeType}${frames.isEmpty ? "" : " $frames"}';
}

class RequestLog {
  RequestLog(this.operation);
  final String operation;
  final _elapsed = Stopwatch()..start();
  int? status;

  void finish([Object? error, StackTrace? stack]) {
    diagnostic?.call(
      'http $operation status=${status ?? "-"} ms=${_elapsed.elapsedMilliseconds}'
      '${error == null ? "" : " ${diagnosticError(error, stack)}"}',
    );
  }
}

// Windows 由 Flutter 写文件。Android 的同一份日志由原生服务和 Flutter 共用。
class WindowsDiagnostics {
  WindowsDiagnostics(Directory data) : dir = Directory('${data.path}/logs');
  final Directory dir;
  Future<void> _pending = Future.value();
  String? _day;

  Future<List<File>> _files(DateTime now) async {
    await dir.create(recursive: true);
    final days = {
      for (var i = 0; i < 3; i++)
        DateTime(
          now.year,
          now.month,
          now.day - i,
        ).toIso8601String().substring(0, 10),
    };
    final files = <File>[];
    await for (final file in dir.list(followLinks: false)) {
      if (file is! File) continue;
      final name = file.uri.pathSegments.last;
      if (!RegExp(r'^\d{4}-\d\d-\d\d\.[01]\.log$').hasMatch(name)) continue;
      if (days.contains(name.substring(0, 10))) {
        files.add(file);
      } else {
        await file.delete();
      }
    }
    return files..sort((a, b) => a.path.compareTo(b.path));
  }

  void write(String event, {DateTime? at}) {
    final now = at ?? DateTime.now();
    _pending = _pending
        .then((_) async {
          final stamp = now.toIso8601String();
          final day = stamp.substring(0, 10);
          if (_day != day) {
            await _files(now);
            _day = day;
          }
          final bytes = utf8.encode(
            '$stamp ${event.substring(0, event.length.clamp(0, 4096))}\n',
          );
          final file = File('${dir.path}/$day.1.log');
          if (await file.exists() &&
              await file.length() + bytes.length > 500000) {
            await file.rename('${dir.path}/$day.0.log');
          }
          await file.writeAsBytes(bytes, mode: FileMode.append);
        })
        .onError<FileSystemException>((_, _) {
          // 磁盘不可写时不打断正常操作，导出时单独报告错误。
        });
  }

  Future<Uint8List> export({DateTime? at}) async {
    final bytes = BytesBuilder();
    _pending = _pending.then((_) async {
      for (final file in await _files(at ?? DateTime.now())) {
        bytes.add(await file.readAsBytes());
      }
    });
    final snapshot = _pending;
    _pending = snapshot.onError<FileSystemException>((_, _) {});
    await snapshot;
    if (bytes.isEmpty) throw const FileSystemException('No logs');
    return bytes.takeBytes();
  }
}
