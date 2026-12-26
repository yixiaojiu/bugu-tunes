import 'dart:convert';
import 'dart:io';

import 'package:bugu_tunes/catalog.dart' show site;
import 'package:bugu_tunes/main.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  late Directory dir;
  Map? savedLogs;
  String? openedSong, openedUrl;
  late List<String> calls;
  late Map preview;
  late Map<String, dynamic> mockWinStatus;

  setUp(() async {
    openedUrl = null;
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
        'path': '/api/v3/builtin-songs',
        'data': fixture,
        'expires': farFuture,
      }),
    );
    await File('${dir.path}/community.json').writeAsString(
      jsonEncode({
        'path': '/api/v3/songs',
        'data': {'songs': []},
        'expires': farFuture,
      }),
    );
    await File('${dir.path}/integrations.json').writeAsString(
      jsonEncode({
        'path': '/client/integrations.json',
        'data': [
          {
            'id': 'demo',
            'name': 'Player',
            'homepage': 'https://example.com',
            'instruments': ['recorder', 'music_tiles'],
            'targets': {'windows': 'bugu-demo://import'},
          },
          {
            'id': 'multi',
            'name': 'Multi',
            'homepage': 'https://multi.example',
            'instruments': ['recorder'],
            'targets': {
              'web': 'https://multi.example/import',
              'android': 'bugu-multi://import',
              'windows': 'bugu-multi://import',
            },
          },
        ],
        'expires': farFuture,
      }),
    );
    await File('${dir.path}/announcements.json').writeAsString(
      jsonEncode({
        'path': '/announcements.json',
        'data': [],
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
                'version': '0.3.0',
                'code': 6,
                'link': null,
              };
            case 'readSession':
              return null;
            case 'preview':
              preview = call.arguments as Map;
              return null;
            case 'previewVolumes':
            case 'writeSession':
            case 'audioReady':
            case 'click':
            case 'silence':
            case 'awake':
            case 'share':
            case 'tapTiles':
            case 'stepOnTiles':
            case 'releaseTiles':
              return null;
            case 'saveFile':
              savedLogs = call.arguments as Map;
              return true;
            case 'openSongApp':
              openedSong = call.arguments as String;
              return true;
            case 'openUrl':
              openedUrl = call.arguments as String;
              return true;
            case 'saveLayout':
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
    await Future<void>.delayed(const Duration(milliseconds: 80));
    if (await dir.exists()) {
      try {
        await dir.delete(recursive: true);
      } catch (_) {}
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

  testWidgets(
    'Windows 曲库排序、标签和 ID 搜索',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openDesktop(tester);
      expect(find.text('全部标签'), findsNothing);
      for (final order in ['最新发布', '最近更新', '速度从慢到快', '难度从低到高']) {
        await tester.tap(find.byTooltip('排序'));
        await tester.pumpAndSettle();
        await tester.tap(find.text(order).last);
        await tester.pumpAndSettle();
        expect(find.text(order), findsOneWidget);
      }
      expect(
        tester.getTopLeft(find.text('小星星')).dx,
        lessThan(tester.getTopLeft(find.text('千本樱（完整版）')).dx),
      );
      await tester.tap(find.text('童谣'));
      await tester.pumpAndSettle();
      expect(find.text('#童谣 ×'), findsOneWidget);
      await tester.tap(find.text('清空筛选'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, 'PLGVCYLS');
      await tester.pumpAndSettle();
      expect(find.text('相关度'), findsOneWidget);
      expect(find.text('1 首'), findsOneWidget);
      expect(find.text('小星星'), findsOneWidget);
    },
  );

  Future<void> openSong(WidgetTester tester) async {
    await openDesktop(tester);
    await tester.tap(find.text('小星星').first);
    for (
      var i = 0;
      i < 40 && find.byKey(const ValueKey('practice-key-0')).evaluate().isEmpty;
      i++
    ) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
    await tester.pumpAndSettle();
  }

  testWidgets(
    'Windows 首页按当前版本展示公告，点击可看详情',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      File('${dir.path}/announcements.json').writeAsStringSync(
        jsonEncode({
          'path': '/announcements.json',
          'expires': DateTime.now()
              .add(const Duration(days: 1))
              .millisecondsSinceEpoch,
          'data': [
            for (final version in [7, 6])
              {
                'id': 'win-$version',
                'type': 'update',
                'priority': 'normal',
                'title': '适用版本 $version',
                'content': '功能介绍',
                'publishedAt': '2020-01-0${version}T00:00:00Z',
                'targets': [
                  {'platform': 'windows', 'minVersionCode': version},
                ],
              },
          ],
        }),
      );
      await openDesktop(tester);
      expect(find.text('适用版本 7'), findsNothing);
      await tester.tap(find.text('适用版本 6'));
      await tester.pumpAndSettle();
      expect(find.byType(Dialog), findsOneWidget);
      expect(find.text('功能介绍', findRichText: true), findsOneWidget);
    },
  );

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
      await tester.ensureVisible(find.text('导出诊断日志'));
      await tester.tap(find.text('导出诊断日志'));
      for (var i = 0; i < 40 && !calls.contains('saveFile'); i++) {
        await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 10)),
        );
        await tester.pump();
      }
      expect(calls, contains('saveFile'));
      expect(savedLogs!['ext'], 'txt');
      final text = utf8.decode(savedLogs!['bytes'] as List<int>);
      expect(text, contains('app.start version=0.3.0+6'));
      expect(text, contains('playback phase=idle'));
      expect(text, isNot(contains('gamePid')));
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
    'Windows 合奏选曲、空格播放、全屏返回和 Esc 停止互不干扰',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      final file = File('${dir.path}/builtin.json');
      final cache = jsonDecode(file.readAsStringSync());
      final songs = cache['data']['songs'] as List;
      final melody = songs.firstWhere((item) => item['title'] == '小星星');
      melody['sheet'] = '1 - 0 0';
      cache['data']['ensemble_picks'] = [
        {'base_id': 'other002', 'song_id': melody['id'], 'offset_beats': .5},
      ];
      songs.add({
        'id': 'other002',
        'published_at': '2026-01-01',
        'title': '推荐搭档',
        'instrument': 'guitar',
        'bpm': 140,
        'sheet': '0 1',
      });
      songs.add({...songs.last, 'id': 'other003', 'title': '测试搭档'});
      file.writeAsStringSync(jsonEncode(cache));
      await openSong(tester);
      await tester.tap(find.text('合奏'));
      await tester.pumpAndSettle();
      expect(find.text('站长推荐'), findsOneWidget);
      expect(find.text('推荐搭档'), findsOneWidget);
      expect(find.text('140 BPM'), findsOneWidget);
      expect(find.text('B · 提前 0.5 拍'), findsOneWidget);
      await tester.tap(find.text('更换搭配'));
      await tester.pumpAndSettle();
      expect(find.byType(Dialog), findsOneWidget);
      await tester.enterText(find.byType(TextField), '搭档');
      await tester.pumpAndSettle();
      await tester.tap(find.text('测试搭档'));
      await tester.pumpAndSettle();
      calls.clear();
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      await tester.pumpAndSettle();
      expect(calls, ['preview']);
      expect(preview['tracks'], hasLength(2));
      expect(find.text('暂停'), findsOneWidget);
      await tester.tap(find.byTooltip('全屏看谱'));
      await tester.pumpAndSettle();
      expect(find.text('← 返回曲谱'), findsNothing);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(find.text('暂停'), findsOneWidget);
      expect(find.byTooltip('全屏看谱'), findsOneWidget);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(calls.last, 'silence');
      expect(find.text('播放'), findsOneWidget);
      expect(find.text('测试搭档'), findsOneWidget);
    },
  );

  testWidgets(
    'Windows 空格试听、Esc 停止、物理按键发声，切换看谱后可进入专注模式',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openSong(tester);
      for (var i = 0; i < 7; i++) {
        expect(find.byKey(ValueKey('practice-key-$i')), findsOneWidget);
      }
      expect(calls, isNot(contains('openPractice')));
      calls.clear();

      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      await tester.pump();
      expect(calls, contains('preview'));
      await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
        controls.name,
        controls.codec.encodeMethodCall(const MethodCall('position', 0)),
        null,
      );
      await tester.pump();
      calls.clear();
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(calls, contains('silence'));
      expect(find.text('看谱'), findsOneWidget);
      calls.clear();

      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyA);
      await tester.pump();
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyA);
      await tester.pump();
      expect(calls, contains('preview'));

      await tester.tap(find.text('看谱'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('专注看谱'));
      await tester.pumpAndSettle();
      expect(find.text('退出'), findsOneWidget);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(find.text('专注看谱'), findsOneWidget);
    },
  );

  testWidgets(
    'Windows 跟弹按错不推进、按对推进、重来、节奏预备拍与停止',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openSong(tester);

      final mistakes = find
          .ancestor(of: find.text('按错'), matching: find.byType(Row))
          .first;
      await tester.tap(find.text('跟弹'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 350));
      expect(find.textContaining('0 /'), findsOneWidget);
      expect(
        find.descendant(of: mistakes, matching: find.text('0')),
        findsOneWidget,
      );

      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyS);
      await tester.pump();
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyS);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 350));
      expect(
        find.descendant(of: mistakes, matching: find.text('1')),
        findsOneWidget,
      );
      expect(find.textContaining('0 /'), findsOneWidget);

      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyA);
      await tester.pump();
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyA);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 350));
      expect(find.textContaining('1 /'), findsOneWidget);

      await tester.tap(find.text('重来'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 350));
      expect(find.textContaining('0 /'), findsOneWidget);
      expect(
        find.descendant(of: mistakes, matching: find.text('0')),
        findsOneWidget,
      );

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

  // 与 Web 共用同一组节奏用例：120 BPM 的 [1223]，每音间隔 125 ms。
  final notes = [
    for (final (i, key) in [0, 1, 1, 2].indexed)
      (originalIndex: i, key: key, start: i / 4, end: (i + 1) / 4, bar: 0),
  ];
  final initial = List<NoteMark?>.filled(notes.length, null);

  test('Windows 节奏保留提前容差，放宽晚按判定', () {
    for (final (ms, expected) in [
      (-201, null),
      (-200, NoteMark.good),
      (-101, NoteMark.good),
      (-100, NoteMark.perfect),
      (180, NoteMark.perfect),
      (181, NoteMark.good),
      (320, NoteMark.good),
      (321, NoteMark.miss),
    ]) {
      expect(judgeRhythm(notes, initial, ms / 1000, 0.5, key: 0), [
        expected,
        null,
        null,
        null,
      ], reason: '$ms ms');
    }
  });

  test('Windows 节奏漏音后接回，连续同键一次只计一音', () {
    expect(judgeRhythm(notes, initial, 0.1, 0.5, key: 1), same(initial));
    expect(judgeRhythm(notes, initial, 0.2, 0.5, key: 5), same(initial));
    final hit = judgeRhythm(notes, initial, 0.125, 0.5, key: 1);
    expect(hit, [NoteMark.miss, NoteMark.perfect, null, null]);
    expect(judgeRhythm(notes, hit, 0.25, 0.5, key: 1), [
      NoteMark.miss,
      NoteMark.perfect,
      NoteMark.perfect,
      null,
    ]);
    expect(judgeRhythm(notes, initial, 0.32, 0.5), same(initial));
    expect(judgeRhythm(notes, initial, 0.321, 0.5), [
      NoteMark.miss,
      null,
      null,
      null,
    ]);
    expect(judgeRhythm(notes, initial, 0.33, 0.5, key: 1), [
      NoteMark.miss,
      NoteMark.good,
      null,
      null,
    ]);
  });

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

  testWidgets(
    'Windows 顶部公告按钮、详情导出菜单、竖笛转地砖预览与设置中的开发者文档',
    variant: TargetPlatformVariant.only(TargetPlatform.windows),
    (tester) async {
      await openDesktop(tester);

      // 桌面顶部栏包含公告入口
      expect(find.byTooltip('公告'), findsOneWidget);

      // 设置页包含「开发者文档」，不包含「友链」
      await tester.tap(find.byTooltip('设置'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('开发者文档'));
      await tester.tap(find.text('开发者文档'));
      await tester.pumpAndSettle();
      expect(openedUrl, '$site/usage');
      expect(find.text('友链'), findsNothing);
      await tester.tap(find.byType(BackButton));
      await tester.pumpAndSettle();

      // 歌曲详情页包含导出菜单与「转成音乐地砖」，移除旧「转成地砖草稿」
      await tester.tap(find.text('小星星').first);
      for (var i = 0; i < 40 && find.byTooltip('导出').evaluate().isEmpty; i++) {
        await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 10)),
        );
        await tester.pump();
      }
      await tester.pumpAndSettle();

      await tester.tap(find.byTooltip('打开方式'));
      await tester.pumpAndSettle();
      expect(find.text('Multi'), findsOneWidget);
      expect(find.text('Android 客户端'), findsNothing);
      expect(
        tester.getCenter(find.text('Windows 客户端')).dx,
        lessThan(tester.getCenter(find.text('网页版')).dx),
      );
      await tester.tap(find.text('Windows 客户端'));
      await tester.pumpAndSettle();
      expect(
        openedSong,
        'bugu-multi://import?from=bugu-tunes&song_id=plgvcyls',
      );
      await tester.tap(find.byTooltip('打开方式'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Player'));
      await tester.pumpAndSettle();
      expect(openedSong, 'bugu-demo://import?from=bugu-tunes&song_id=plgvcyls');
      expect(find.byTooltip('导出'), findsOneWidget);
      await tester.tap(find.byTooltip('导出'));
      await tester.pumpAndSettle();
      expect(find.text('复制按键谱'), findsOneWidget);
      expect(find.text('导出 MIDI'), findsOneWidget);
      expect(find.text('导出谱面图片'), findsOneWidget);
      expect(find.text('复制 JSON'), findsOneWidget);
      expect(find.text('下载 JSON'), findsOneWidget);

      expect(find.text('分享'), findsOneWidget);
      await tester.tapAt(const Offset(10, 10));
      await tester.pumpAndSettle();
      expect(find.text('转成音乐地砖'), findsOneWidget);
      expect(find.text('转成地砖草稿'), findsNothing);

      // 回归测试：转成音乐地砖预览并进入「试玩」，确认正常渲染不卡死、可移动并 Esc 返回。
      await tester.tap(find.text('转成音乐地砖'));
      await tester.pumpAndSettle();
      expect(find.byTooltip('打开方式'), findsNothing);
      expect(find.text('试玩'), findsOneWidget);
      await tester.tap(find.text('试玩'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.textContaining('WASD'), findsOneWidget);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.keyW);
      await tester.pump(const Duration(milliseconds: 80));
      await tester.sendKeyUpEvent(LogicalKeyboardKey.keyW);
      await tester.pump(const Duration(milliseconds: 20));
      await tester.sendKeyDownEvent(LogicalKeyboardKey.escape);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(find.text('试玩'), findsOneWidget);
    },
  );
}
