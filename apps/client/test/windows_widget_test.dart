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
    for (var i = 0; i < 60 && find.byType(BuntingBar).evaluate().isEmpty; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
    await tester.pumpAndSettle();
  }

  testWidgets(
    'Windows 桌面布局：顶部导航、彩旗装饰、卡片网格，无管理员入口',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
    await openDesktop(tester);

    expect(find.byType(BuntingBar), findsOneWidget);
    expect(find.text('曲库'), findsOneWidget);
    expect(find.text('自动演奏'), findsOneWidget);
    expect(find.text('创作'), findsOneWidget);
    expect(find.text('我的'), findsOneWidget);
    // 明确无管理员审核入口
    expect(find.textContaining('管理员'), findsNothing);
    expect(find.textContaining('审核台'), findsNothing);

    // 桌面曲库展示内联乐器筛选芯片和最新上架分区
    expect(find.text('全部乐器'), findsOneWidget);
    expect(find.text('最新上架'), findsOneWidget);

    // 打开设置页：Windows 展示「打开数据目录」并调用 openDataDir
    await tester.tap(find.byTooltip('设置'));
    await tester.pumpAndSettle();
    expect(find.text('打开数据目录'), findsOneWidget);
    await tester.tap(find.text('打开数据目录'));
    await tester.pump();
    expect(calls, contains('openDataDir'));
  });

  testWidgets(
    'Windows 自动演奏页：权限不匹配拦截提示、风险弹窗启用热键、切回后开始与本机演示',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
    await openDesktop(tester);

    await tester.tap(find.text('自动演奏'));
    await tester.pumpAndSettle();

    expect(find.text('Windows 游戏内自动演奏'), findsOneWidget);
    // 客户端 0x2000 < 游戏 0x3000，展示权限不匹配提示与管理员重启按钮
    expect(find.text('权限不匹配，已拦截'), findsOneWidget);
    expect(find.text('以管理员身份重启客户端'), findsOneWidget);

    // 开启游戏输入弹出风险确认弹窗
    await tester.tap(find.byType(Switch).first);
    await tester.pumpAndSettle();
    expect(find.text('启用 Windows 游戏输入？'), findsOneWidget);

    await tester.tap(find.text('了解风险，启用'));
    await tester.pumpAndSettle();
    expect(calls, contains('winSetTrack'));
    expect(calls, contains('winEnableInput'));

    // 点击切回后开始
    await tester.tap(find.text('切回后开始（15 秒）'));
    await tester.pumpAndSettle();
    expect(calls, contains('winArmStart'));
    expect(find.text('等待切回游戏（15 秒）'), findsOneWidget);

    // 停止
    await tester.tap(find.text('立即停止'));
    await tester.pumpAndSettle();
    expect(calls, contains('winStop'));

    // 打开 Windows 自动演奏指南（不含 Android 无障碍说明）
    await tester.tap(find.byTooltip('自动演奏指南'));
    await tester.pumpAndSettle();
    expect(find.text('Windows 自动演奏指南'), findsOneWidget);
    expect(find.textContaining('PetitPlanet.exe'), findsWidgets);
    expect(find.textContaining('无障碍服务'), findsNothing);
  });

  testWidgets(
    'Windows 歌曲详情页：默认 ASD 标注、桌面 7 键试奏键盘与物理按键触发试听',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openDesktop(tester);

      await tester.tap(find.text('小星星').first);
      for (var i = 0; i < 40 && find.byType(RoundKey).evaluate().isEmpty; i++) {
        await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 10)),
        );
        await tester.pump();
      }
      await tester.pumpAndSettle();

    // 桌面端展示 7 个可点击/按键的 RoundKey
    expect(find.byType(RoundKey), findsNWidgets(7));
    calls.clear();

    // 按物理键 A 应触发单音试听
    await tester.sendKeyDownEvent(LogicalKeyboardKey.keyA);
    await tester.pump();
    await tester.sendKeyUpEvent(LogicalKeyboardKey.keyA);
    await tester.pump();
    expect(calls, contains('preview'));

    // 切换到看谱并进入专注看谱（不调用移动端方向锁定）
    await tester.tap(find.text('看谱'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('专注看谱'), findsOneWidget);
  });

  testWidgets(
    'Windows 歌曲详情页：跟弹与节奏模式（按错提示、按对推进、重来、节奏预备拍与停止）',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openDesktop(tester);

      await tester.tap(find.text('小星星').first);
      for (var i = 0; i < 40 && find.byType(RoundKey).evaluate().isEmpty; i++) {
        await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 10)),
        );
        await tester.pump();
      }
      await tester.pumpAndSettle();

      // 桌面端显示 4 种练习模式
      expect(find.text('试听'), findsOneWidget);
      expect(find.text('跟弹'), findsOneWidget);
      expect(find.text('节奏'), findsOneWidget);
      expect(find.text('看谱'), findsOneWidget);

      // 进入「跟弹」模式（小星星前两个音为 A A）
      await tester.tap(find.text('跟弹'));
      await tester.pumpAndSettle();
      expect(find.textContaining('进度 0 /'), findsOneWidget);
      expect(find.textContaining('按错 0'), findsOneWidget);

      // 按错键 S -> 错误次数 +1 并提示应按 A
      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyS);
      await tester.pump();
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyS);
      await tester.pumpAndSettle();
      expect(find.textContaining('按错 1'), findsOneWidget);
      expect(find.textContaining('按了 S（re），应按 A（do）'), findsOneWidget);

      // 按对键 A -> 进度推进到 1，错键提示清除
      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyA);
      await tester.pump();
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyA);
      await tester.pumpAndSettle();
      expect(find.textContaining('进度 1 /'), findsOneWidget);
      expect(find.textContaining('按了 S（re）'), findsNothing);

      // 点击「重来」归零
      await tester.tap(find.text('重来'));
      await tester.pumpAndSettle();
      expect(find.textContaining('进度 0 /'), findsOneWidget);
      expect(find.textContaining('按错 0'), findsOneWidget);

      // 进入「节奏」模式
      await tester.tap(find.text('节奏'));
      await tester.pumpAndSettle();
      expect(find.text('开始'), findsOneWidget);
      expect(find.text('准 0'), findsOneWidget);
      expect(find.text('还行 0'), findsOneWidget);
      expect(find.text('漏 0'), findsOneWidget);

      // 点击开始 -> 展示 4 拍倒计时覆盖层，并可停止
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
