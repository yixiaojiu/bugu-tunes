import 'dart:convert';
import 'dart:io';

import 'package:bugu_tunes/main.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  late Directory dir;
  late List<String> calls;
  late Map<String, dynamic> mockWinStatus;

  setUp(() async {
    dir = await Directory.systemTemp.createTemp('bugu-win-test');
    calls = [];
    mockWinStatus = {
      'inputEnabled': false,
      'hotkeyRegistered': false,
      'phase': 'idle',
      'armSecondsLeft': 0,
      'sentEvents': 0,
      'totalEvents': 16,
      'maxDriftMs': 0,
      'activeNoteIndex': -1,
      'elapsedMs': 0,
      'stopReason': '',
      'gameRunning': true,
      'gamePid': 4321,
      'clientIntegrity': 0x2000,
      'gameIntegrity': 0x3000,
      'integrityOk': false,
      'integrityReason': 'integrity_low',
      'elevated': false,
    };

    final fixture = jsonDecode(
      File('test/fixtures/songs.json').readAsStringSync(),
    );
    final farFuture = DateTime.now()
        .add(const Duration(days: 1))
        .millisecondsSinceEpoch;
    await File('${dir.path}/builtin.json').writeAsString(
      jsonEncode({
        'path': '/api/v2/builtin-songs',
        'data': fixture,
        'expires': farFuture,
      }),
    );
    await File('${dir.path}/community.json').writeAsString(
      jsonEncode({
        'path': '/api/v2/songs',
        'data': {'songs': []},
        'expires': farFuture,
      }),
    );
    await File('${dir.path}/version.json').writeAsString(
      jsonEncode({
        'path': '/client/version.json',
        'data': {'windows': null, 'android': null},
        'expires': farFuture,
      }),
    );

    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(controls, (call) async {
          calls.add(call.method);
          switch (call.method) {
            case 'initialize':
              return {
                'dir': dir.path,
                'localDir': dir.path,
                'version': '0.2.0',
                'code': 5,
                'link': null,
              };
            case 'readSession':
              return null;
            case 'writeSession':
            case 'audioReady':
            case 'preview':
            case 'click':
            case 'silence':
            case 'awake':
            case 'share':
              return null;
            case 'openUrl':
            case 'openDataDir':
              return true;
            case 'winStatus':
              return Map<String, dynamic>.from(mockWinStatus);
            case 'winSetTrack':
              return Map<String, dynamic>.from(mockWinStatus);
            case 'winEnableInput':
              mockWinStatus['inputEnabled'] = true;
              mockWinStatus['hotkeyRegistered'] = true;
              return Map<String, dynamic>.from(mockWinStatus);
            case 'winDisableInput':
              mockWinStatus['inputEnabled'] = false;
              mockWinStatus['hotkeyRegistered'] = false;
              mockWinStatus['phase'] = 'idle';
              return Map<String, dynamic>.from(mockWinStatus);
            case 'winArmStart':
              mockWinStatus['phase'] = 'armed';
              mockWinStatus['armSecondsLeft'] = 15;
              return Map<String, dynamic>.from(mockWinStatus);
            case 'winStop':
              mockWinStatus['phase'] = 'idle';
              mockWinStatus['stopReason'] = 'user_stop';
              return Map<String, dynamic>.from(mockWinStatus);
            case 'winSetAlwaysOnTop':
              return call.arguments as bool;
            default:
              return null;
          }
        });
  });

  tearDown(() async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(controls, null);
    await Future<void>.delayed(const Duration(milliseconds: 20));
    if (await dir.exists()) {
      await dir.delete(recursive: true);
    }
  });

  Future<void> openDesktop(WidgetTester tester) async {
    tester.view.physicalSize = const Size(1280, 800);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(const BuguTunes());
    for (var i = 0; i < 60 && find.byTooltip('设置').evaluate().isEmpty; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
    await tester.pumpAndSettle();
  }

  Future<void> openSong(WidgetTester tester) async {
    await openDesktop(tester);
    await tester.tap(find.text('小星星').first);
    for (var i = 0; i < 40 && find.byType(RoundKey).evaluate().isEmpty; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
    await tester.pumpAndSettle();
  }

  testWidgets(
    'Windows 设置可打开数据目录，首页无审核入口',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openDesktop(tester);
      expect(find.textContaining('管理员'), findsNothing);
      expect(find.textContaining('审核台'), findsNothing);
      await tester.tap(find.byTooltip('设置'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('打开数据目录'));
      await tester.pump();
      expect(calls, contains('openDataDir'));
    },
  );

  testWidgets(
    'Windows 权限不匹配提示、确认风险后启用热键、切回后开始与停止',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openDesktop(tester);
      await tester.tap(find.text('自动演奏'));
      await tester.pumpAndSettle();
      expect(find.text('权限不匹配，已拦截'), findsOneWidget);
      expect(find.text('以管理员身份重启客户端'), findsOneWidget);

      await tester.tap(find.byType(Switch).first);
      await tester.pumpAndSettle();
      expect(calls, isNot(contains('winEnableInput')));
      await tester.tap(find.text('了解风险，启用'));
      await tester.pumpAndSettle();
      expect(calls, contains('winSetTrack'));
      expect(calls, contains('winEnableInput'));

      await tester.tap(find.text('切回后开始（15 秒）'));
      await tester.pumpAndSettle();
      expect(calls, contains('winArmStart'));
      expect(find.text('等待切回游戏（15 秒）'), findsOneWidget);

      await tester.tap(find.text('立即停止'));
      await tester.pumpAndSettle();
      expect(calls, contains('winStop'));

      await tester.tap(find.byTooltip('自动演奏指南'));
      await tester.pumpAndSettle();
      expect(find.textContaining('PetitPlanet.exe'), findsWidgets);
    },
  );

  testWidgets(
    'Windows 物理按键触发试听，切换看谱后可进入专注模式',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openSong(tester);
      expect(find.byType(RoundKey), findsNWidgets(7));
      calls.clear();

      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyA);
      await tester.pump();
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyA);
      await tester.pump();
      expect(calls, contains('preview'));

      await tester.tap(find.text('看谱'));
      await tester.pumpAndSettle();
      expect(find.byTooltip('专注看谱'), findsOneWidget);
    },
  );

  testWidgets(
    'Windows 跟弹按错不推进、按对推进、重来、节奏预备拍与停止',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openSong(tester);

      await tester.tap(find.text('跟弹'));
      await tester.pumpAndSettle();
      expect(find.textContaining('进度 0 /'), findsOneWidget);
      expect(find.textContaining('按错 0'), findsOneWidget);

      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyS);
      await tester.pump();
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyS);
      await tester.pumpAndSettle();
      expect(find.textContaining('按错 1'), findsOneWidget);
      expect(find.textContaining('进度 0 /'), findsOneWidget);

      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyA);
      await tester.pump();
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyA);
      await tester.pumpAndSettle();
      expect(find.textContaining('进度 1 /'), findsOneWidget);

      await tester.tap(find.text('重来'));
      await tester.pumpAndSettle();
      expect(find.textContaining('进度 0 /'), findsOneWidget);
      expect(find.textContaining('按错 0'), findsOneWidget);

      await tester.tap(find.text('节奏'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('开始'));
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.text('停止'), findsOneWidget);
      expect(find.text('4'), findsWidgets);

      await tester.tap(find.text('停止'));
      await tester.pumpAndSettle();
      expect(find.text('开始'), findsOneWidget);
    },
  );

  test('WindowsPlayerStore 持久化 state.json 与默认桌面设置', () async {
    final store = WindowsPlayerStore(dir);
    await store.load();
    expect(store.sheetLetters, isTrue);

    await store.handle('favorite', 'plgvcyls');
    await store.handle('view', 'plgvcyls');
    await store.handle('select', {
      'song': 'plgvcyls',
      'bpm': 105,
      'bar': 2,
      'repeat': true,
    });

    final reopened = WindowsPlayerStore(dir);
    await reopened.load();
    expect(reopened.favorites, ['plgvcyls']);
    expect(reopened.recent, ['plgvcyls']);
    expect(reopened.song, 'plgvcyls');
    expect(reopened.bpm, 105);
    expect(reopened.bar, 2);
    expect(reopened.repeat, isTrue);
  });
}
