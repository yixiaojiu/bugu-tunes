import 'package:bugu_tunes/catalog.dart';
import 'package:bugu_tunes/windows_updater.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('directZipSources filters direct HTTPS zip mirrors and skips pan links', () {
    final release = ClientRelease({
      'versionCode': 9,
      'versionName': '0.3.0',
      'publishedAt': '2026-12-20T00:00:00Z',
      'notes': 'Auto update test',
      'size': 13631488,
      'sha256': 'a' * 64,
      'sources': [
        {
          'name': 'GitHub 中国加速',
          'url':
              'https://gh-proxy.com/https://github.com/yixiaojiu/bugu-tunes/releases/download/v0.3.0/bugu-tunes-0.3.0-windows-x64.zip',
        },
        {
          'name': 'GitHub',
          'url':
              'https://github.com/yixiaojiu/bugu-tunes/releases/download/v0.3.0/bugu-tunes-0.3.0-windows-x64.zip',
        },
        {
          'name': '百度网盘',
          'url': 'https://pan.baidu.com/s/1example?pwd=abcd',
          'password': 'abcd',
        },
        {
          'name': 'Android APK',
          'url': 'https://example.com/bugu-tunes.apk',
        },
      ],
    });

    final direct = directZipSources(release);
    expect(direct.map((s) => s.name).toList(), ['GitHub 中国加速', 'GitHub']);
  });

  test('UpdateProgress computes clamped progress fraction', () {
    const half = UpdateProgress(
      phase: UpdatePhase.downloading,
      received: 50,
      total: 100,
    );
    expect(half.fraction, 0.5);

    const overflow = UpdateProgress(
      phase: UpdatePhase.downloading,
      received: 150,
      total: 100,
    );
    expect(overflow.fraction, 1.0);

    const unknown = UpdateProgress(phase: UpdatePhase.downloading);
    expect(unknown.fraction, isNull);
  });
}
