import 'dart:convert';
import 'dart:io';

import 'package:bugu_tunes/main.dart';
import 'package:bugu_tunes/catalog.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  final channel =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  late Directory dir;
  late Map<String, dynamic> prefs;
  late List<String> calls;
  String? openedUrl;
  late int previewDuration;
  late List previewKeys;
  late Map pressed;
  late Size pngSize;
  String? link;
  setUp(() {
    dir = Directory.systemTemp.createTempSync('bugu-ui');
    for (final feed in Feed.values) {
      final data = switch (feed) {
        Feed.builtin => jsonDecode(
          File('test/fixtures/songs.json').readAsStringSync(),
        ),
        Feed.community => {'songs': []},
        Feed.version => {'android': null},
        Feed.announcements => [],
      };
      File('${dir.path}/${feed.name}.json').writeAsStringSync(
        jsonEncode({
          'data': data,
          'path': feed.path,
          'expires': DateTime.now()
              .add(const Duration(hours: 1))
              .millisecondsSinceEpoch,
        }),
      );
    }
    calls = [];
    openedUrl = null;
    link = null;
    prefs = {
      'song': null,
      'bpm': 0,
      'bar': 0,
      'repeat': false,
      'sheetLetters': false,
      'favorites': <String>[],
      'recent': <String>[],
      'language': 'zh',
      'connected': true,
      'floating': false,
    };
    channel.setMockMethodCallHandler(controls, (call) async {
      calls.add(call.method);
      final a = call.arguments;
      switch (call.method) {
        case 'openUrl':
          openedUrl = a as String;
          return true;
        case 'readSession':
        case 'accessibilityVideo':
        case 'panelVideo':
        case 'audioReady':
        case 'silence':
        case 'releaseTiles':
        case 'awake':
          return null;
        case 'saveLayout':
          final png = ByteData.sublistView(a as Uint8List);
          pngSize = Size(png.getUint32(16).toDouble(), png.getUint32(20).toDouble());
          return true;
        case 'tapTiles':
          previewKeys = a['keys'];
          previewDuration = a['duration'];
          return null;
        case 'stepOnTiles':
          pressed = a;
          return null;
        case 'preview':
          previewDuration = a['duration'];
          previewKeys = a['notes'];
          return null;
        case 'view':
          prefs['recent'] = [a];
        case 'initialize':
          return {'dir': dir.path, 'version': '0.2.0', 'code': 2, 'link': link};
        case 'status':
          break;
        case 'catalog':
          if (a['reset']) {
            prefs['song'] = a['song'];
            prefs['bpm'] = a['bpm'];
          }
        case 'select':
          prefs.addAll(Map<String, dynamic>.from(a));
        case 'favorite':
          prefs['favorites'] = [a];
        case 'language':
          prefs['language'] = a;
        case 'sheetLetters':
          prefs['sheetLetters'] = a;
        case 'enable':
          prefs['floating'] = true;
        case 'disable':
          prefs['floating'] = false;
        case 'settings':
          return null;
        default:
          throw UnsupportedError(call.method);
      }
      return prefs;
    });
  });
  tearDown(() async {
    channel.setMockMethodCallHandler(controls, null);
    if (Platform.isWindows) {
      await Future<void>.delayed(const Duration(milliseconds: 50));
    }
    if (dir.existsSync()) {
      try {
        dir.deleteSync(recursive: true);
      } catch (_) {}
    }
  });
  Future<void> open(
    WidgetTester tester, {
    Size size = const Size(390, 844),
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(const BuguTunes());
    for (
      var i = 0;
      i < 60 &&
          (!calls.contains('catalog') ||
              (link != null && !calls.contains('view')));
      i++
    ) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
    expect(calls, contains('catalog'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  }

  Future<void> tap(WidgetTester tester, String label) async {
    await tester.tap(find.text(label).last);
    await tester.pumpAndSettle();
  }

  testWidgets('首页仅提示一条重要公告，关闭后可在我的回看，过期活动不显示入口', (tester) async {
    final notice = {
      'id': 'event',
      'title': '活动预告',
      'content': '**活动详情**',
      'type': 'event',
      'priority': 'normal',
      'publishedAt': '2020-01-01T00:00:00Z',
      'action': {'label': '了解更多', 'url': 'https://example.org/'},
    };
    File('${dir.path}/announcements.json').writeAsStringSync(
      jsonEncode({
        'path': Feed.announcements.path,
        'expires': DateTime.now()
            .add(const Duration(hours: 1))
            .millisecondsSinceEpoch,
        'data': [
          notice,
          {
            ...notice,
            'id': 'maintenance',
            'title': '维护安排',
            'priority': 'important',
            'publishedAt': '2019-01-01T00:00:00Z',
          },
          {
            ...notice,
            'id': 'old',
            'title': '往期活动',
            'priority': 'important',
            'expiresAt': '2020-02-01T00:00:00Z',
          },
        ],
      }),
    );
    await open(tester);
    expect(find.text('维护安排'), findsOneWidget);
    await tester.tap(find.byTooltip('关闭公告'));
    await tester.pumpAndSettle();
    expect(find.text('维护安排'), findsNothing);
    expect(find.text('活动预告'), findsNothing);
    await tap(tester, '我的');
    await tester.tap(find.byTooltip('公告'));
    await tester.pumpAndSettle();
    expect(find.text('维护安排'), findsOneWidget);
    await tap(tester, '活动预告');
    expect(find.text('了解更多'), findsOneWidget);
    await tap(tester, '了解更多');
    expect(openedUrl, 'https://example.org/');
    await tester.tap(find.byTooltip('关闭'));
    await tester.pumpAndSettle();
    await tap(tester, '往期活动');
    expect(find.text('了解更多'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  test('自动识别优先中文，其余按顺序匹配', () {
    expect(
      preferredLocale([const Locale('en'), const Locale('zh', 'TW')])
          .languageCode,
      'zh',
    );
    expect(
      preferredLocale([const Locale('ja'), const Locale('en')]).languageCode,
      'ja',
    );
    expect(preferredLocale([const Locale('fr')]).languageCode, 'zh');
  });

  testWidgets('千首曲库展开与搜索时只创建视口附近的歌曲行', (tester) async {
    final file = File('${dir.path}/builtin.json');
    final cache = jsonDecode(file.readAsStringSync());
    cache['data']['songs'] = List.generate(
      1000,
      (i) => {
        'title': '长曲库 ${i.toString().padLeft(4, '0')}',
        'id': 'demo$i',
        'published_at': '2026-12-12T00:00:00.000Z',
        'author': 'A very long artist name for a very narrow screen',
        'sheet': '1 2 3 4',
        'difficulty': 2,
        'bpm': 108,
      },
    );
    file.writeAsStringSync(jsonEncode(cache));
    await open(tester, size: const Size(320, 640));
    final rows = find.textContaining('长曲库 ');
    expect(rows.evaluate().length, lessThanOrEqualTo(12));
    final showAll = find.text('查看全部 1000 首');
    await tester.scrollUntilVisible(
      showAll,
      300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    await tester.tap(showAll);
    await tester.pumpAndSettle();
    await tester.drag(
      find.byType(CustomScrollView).first,
      const Offset(0, -300),
    );
    await tester.pumpAndSettle();
    expect(rows.evaluate().length, inInclusiveRange(1, 30));
    await tester.drag(
      find.byType(CustomScrollView).first,
      const Offset(0, 2600),
    );
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '长曲库');
    await tester.pumpAndSettle();
    expect(find.text('共 1000 首'), findsOneWidget);
    expect(rows.evaluate().length, inInclusiveRange(1, 30));
    expect(find.text('长曲库 0999'), findsNothing);
    await tester.enterText(find.byType(TextField).first, '0999');
    await tester.pumpAndSettle();
    expect(find.text('长曲库 0999'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, '没有这首曲子');
    await tester.pumpAndSettle();
    expect(rows, findsNothing);
    await tester.enterText(find.byType(TextField).first, '');
    await tester.pumpAndSettle();
    expect(rows, findsWidgets);
  });

  testWidgets('看谱拍内均分，数字字母切换，竖屏两列横屏四列', (tester) async {
    final file = File('${dir.path}/builtin.json');
    final cache = jsonDecode(file.readAsStringSync());
    final song = cache['data']['songs'][0];
    song['sheet'] = '[AS] [SA] [AS] [SA] | [AS] [SS] [SD] [FJ] | D A K J | J [JK] [-F] [DA] | S 0 [SD] [FJ]';
    song['subtitle'] = '原曲信息';
    file.writeAsStringSync(jsonEncode(cache));
    link = song['id'];
    await open(tester, size: const Size(360, 800));
    await tap(tester, '看谱');
    expect(find.text('原曲信息'), findsOneWidget);
    expect(find.textContaining('['), findsNothing);
    expect(find.text('0'), findsNothing);
    expect(find.text('-'), findsNothing);
    double top(int bar) =>
        tester.getTopLeft(find.byKey(ValueKey('bar-$bar'))).dy;
    expect(top(0), top(1));
    expect(top(2), greaterThan(top(0)));
    expect(find.text('ASD'), findsOneWidget);
    expect(find.text('A'), findsNothing);
    final digits = tester
        .widgetList<Text>(find.byType(Text))
        // 带 key 的是小节编号，只统计音格。
        .where((e) => e.key == null)
        .map((e) => e.data)
        .where((e) => e != null && RegExp(r'^[1-7]$').hasMatch(e))
        .join();
    expect(digits, startsWith('12211221'));
    expect(digits, hasLength(31));
    await tap(tester, 'ASD');
    expect(find.text('A'), findsWidgets);
    expect(find.text('0'), findsNothing);
    expect(find.text('-'), findsNothing);
    expect(find.text('1'), findsOneWidget); // 只剩小节编号
    await tap(tester, '123');
    expect(find.text('A'), findsNothing);
    tester.view.physicalSize = const Size(800, 360);
    await tester.pumpAndSettle();
    expect(top(0), top(3));
    expect(top(4), greaterThan(top(3)));
  });

  testWidgets('横屏看谱保持阅读小节，返回和退出按钮都恢复系统方向', (tester) async {
    final file = File('${dir.path}/builtin.json');
    final cache = jsonDecode(file.readAsStringSync());
    final song = cache['data']['songs'][0];
    song['sheet'] = List.filled(80, 'A S D F').join(' | ');
    file.writeAsStringSync(jsonEncode(cache));
    link = song['id'];
    await open(tester, size: const Size(360, 800));
    expect(find.byTooltip('横屏看谱'), findsNothing);
    await tap(tester, '看谱');
    final platform = <MethodCall>[];
    channel.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      platform.add(call);
      return null;
    });
    addTearDown(
      () => channel.setMockMethodCallHandler(SystemChannels.platform, null),
    );
    final bar = find.byKey(const ValueKey('bar-32'));
    await Scrollable.ensureVisible(tester.element(bar));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('横屏看谱'));
    await tester.pumpAndSettle();
    tester.view.physicalSize = const Size(800, 360);
    await tester.pumpAndSettle();
    expect(find.text('试听'), findsNothing);
    expect(find.byTooltip('收藏'), findsNothing);
    expect(bar.hitTestable(), findsOneWidget);
    final top = tester.getTopLeft(bar).dy;
    await tap(tester, 'ASD');
    expect(find.text('A'), findsWidgets);
    expect(tester.getTopLeft(bar).dy, top);
    expect(
      platform.map((c) => c.arguments),
      contains('SystemUiMode.immersiveSticky'),
    );
    expect(
      platform
          .firstWhere(
            (c) => c.method == 'SystemChrome.setPreferredOrientations',
          )
          .arguments,
      ['DeviceOrientation.landscapeLeft', 'DeviceOrientation.landscapeRight'],
    );
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    tester.view.physicalSize = const Size(360, 800);
    await tester.pumpAndSettle();
    expect(bar.hitTestable(), findsOneWidget);
    expect(find.text('看谱'), findsOneWidget);
    expect(find.text('A'), findsWidgets);
    expect(
      platform
          .lastWhere((c) => c.method == 'SystemChrome.setPreferredOrientations')
          .arguments,
      isEmpty,
    );
    expect(
      platform.map((c) => c.arguments),
      contains('SystemUiMode.edgeToEdge'),
    );
    await tester.tap(find.byTooltip('横屏看谱'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('退出全屏'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('横屏看谱'), findsOneWidget);
  });

  testWidgets('试听速度可微调、取消和复原，自动演奏单独保存 BPM', (tester) async {
    await open(tester, size: const Size(320, 640));
    await tap(tester, '小星星');
    await tap(tester, '90 BPM');
    expect(find.text('试听速度'), findsOneWidget);
    await tap(tester, '0.5×');
    await tap(tester, '完成');
    await tap(tester, '播放');
    expect(previewDuration, 64000);
    await tap(tester, '45 BPM');
    await tap(tester, '0.75×');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('45 BPM'), findsOneWidget);
    await tap(tester, '45 BPM');
    tester.widget<Slider>(find.byType(Slider)).onChanged!(120);
    await tester.pumpAndSettle();
    await tap(tester, '完成');
    await tap(tester, '播放');
    expect(previewDuration, 24000);
    await tap(tester, '120 BPM');
    await tap(tester, '原速');
    await tap(tester, '完成');
    await tap(tester, '播放');
    expect(previewDuration, 32000);
    await tap(tester, '90 BPM');
    await tap(tester, '0.5×');
    await tap(tester, '完成');
    await tap(tester, '自动演奏');
    expect(prefs['bpm'], 90);
    // 窄屏下曲目卡片排在三步引导之后，需要先滚动到可见。
    await tester.ensureVisible(find.text('演奏设置'));
    await tester.pumpAndSettle();
    await tap(tester, '演奏设置');
    tester.widget<Slider>(find.byType(Slider).first).onChanged!(115);
    await tester.pumpAndSettle();
    await tap(tester, '选用此曲');
    expect(prefs['bpm'], 115);
    expect(find.textContaining('115 BPM'), findsOneWidget);
    await tap(tester, '曲库');
    await tap(tester, '小星星');
    expect(find.text('90 BPM'), findsOneWidget);
  });

  testWidgets('分段试听跨小节只刷新高亮，停止后可以清除选段', (tester) async {
    await open(tester);
    await tap(tester, '小星星');
    await tester.tap(find.byKey(const ValueKey('bar-0')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('bar-1')));
    await tester.pumpAndSettle();
    expect(find.text('1 – 2'), findsOneWidget);
    await tap(tester, '播放');
    expect(calls.last, 'preview');
    final otherBar = tester.widget<Text>(find.text('10'));
    for (final pos in [0, 2800]) {
      final current = find.byKey(ValueKey(pos == 0 ? 'bar-0' : 'bar-1'));
      final beforeHighlight = tester.widget<Text>(current);
      await channel.handlePlatformMessage(
        controls.name,
        controls.codec.encodeMethodCall(MethodCall('position', pos)),
        null,
      );
      await tester.pumpAndSettle();
      expect(tester.widget<Text>(current), isNot(same(beforeHighlight)));
      expect(tester.widget<Text>(find.text('10')), same(otherBar));
    }
    final before = calls.length;
    await tap(tester, 'ASD');
    expect(calls.skip(before), ['sheetLetters']);
    expect(find.text('1 – 2'), findsOneWidget);
    expect(find.text('A'), findsWidgets);
    await tap(tester, '停止');
    await tap(tester, '1 – 2');
    expect(find.text('1 – 2'), findsNothing);
    await tap(tester, '看谱');
    expect(find.text('播放'), findsNothing);
  });

  testWidgets('写谱页可直接打开使用说明，不触发投稿', (tester) async {
    await open(tester, size: const Size(320, 640));
    await tap(tester, '创作');
    await tap(tester, '自己写谱');
    final usage = find.textContaining('曲谱使用说明');
    expect(usage, findsOneWidget);
    expect(openedUrl, isNull);
    await tester.tap(usage);
    await tester.pumpAndSettle();
    expect(openedUrl, '$site/usage');
    expect(find.text('提交审核'), findsOneWidget);
  });

  testWidgets('写谱和歌曲共用标注，保留选区、分拍、休止和未闭合括号', (tester) async {
    await open(tester, size: const Size(320, 720));
    await tap(tester, '小星星');
    await tap(tester, 'ASD');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await tap(tester, '创作');
    await tap(tester, '自己写谱');
    await tap(tester, '填入示例');
    final input = find.byType(TextField).at(2);
    final sheet = tester.widget<TextField>(input).controller!;
    expect(sheet.text, startsWith('A A J J'));
    await tester.enterText(input, '1 [s3] - 0 |\n4 5 [67');
    expect(sheet.text, 'A [SD] - 0 |\nF J [KL');
    const selection = TextSelection(baseOffset: 3, extentOffset: 5);
    sheet.selection = selection;
    await tap(tester, '123');
    expect(sheet.text, '1 [23] - 0 |\n4 5 [67');
    expect(sheet.selection, selection);
    expect(prefs['sheetLetters'], false);
    await tap(tester, 'ASD');
    await tester.enterText(input, '');
    await tap(tester, 'L');
    await tap(tester, 'K');
    expect(sheet.text, 'L K');
    await tap(tester, '试听');
    expect(
      find.descendant(of: find.byType(BottomSheet), matching: find.text('L')),
      findsOneWidget,
    );
  });

  testWidgets('地砖超速禁投稿，减速恢复，蓝图码可逐项增删', (tester) async {
    await open(tester, size: const Size(400, 1600));
    for (final label in ['创作', '自己写谱', '音乐地砖']) {
      await tap(tester, label);
    }
    await tester.enterText(find.byType(TextField).at(2), '1 | [1234]');
    await tester.enterText(find.byType(TextField).at(1), '209');
    await tester.pumpAndSettle();
    expect(find.textContaining('第 2 小节附近音符太密'), findsOneWidget);
    final submit = find.widgetWithText(TextButton, '提交审核');
    expect(tester.widget<TextButton>(submit).onPressed, isNull);
    await tester.enterText(find.byType(TextField).at(1), '208');
    await tester.pumpAndSettle();
    expect(tester.widget<TextButton>(submit).onPressed, isNotNull);
    await tap(tester, '添加蓝图码');
    expect(find.byTooltip('删除蓝图码'), findsNWidgets(2));
    await tester.tap(find.byTooltip('删除蓝图码').first);
    await tester.pumpAndSettle();
    expect(find.byTooltip('删除蓝图码'), findsNothing);
    await tester.enterText(find.byType(TextField).first, '测试');
    final code = find.widgetWithText(TextField, '蓝图码 1（选填）');
    await tester.enterText(code, 'A B');
    await tap(tester, '保存到本机');
    expect(find.textContaining('蓝图码不能包含空格'), findsOneWidget);
    await tester.enterText(code, 'A');
    await tester.enterText(find.widgetWithText(TextField, '作者主页'), 'https://example.com');
    await tap(tester, '保存到本机');
    expect(find.textContaining('请同时填写作者名字'), findsOneWidget);
  });

  testWidgets('地砖写谱在分拍内连续录入双音，允许退格重选高音', (tester) async {
    await open(tester, size: const Size(360, 780));
    for (final label in [
      '创作',
      '自己写谱',
      '音乐地砖',
      '[ ]',
      '双音',
      '1',
      '5',
      '双音',
      '3',
      '6',
      '删除',
      '1̇',
      '[ ]',
    ]) {
      await tap(tester, label);
    }
    expect(calls.where((c) => c == 'tapTiles'), hasLength(5));
    expect(previewDuration, 680);
    expect(find.text("[(15)(31')]"), findsOneWidget);
    await tap(tester, '试听');
    expect(find.textContaining('4 块地砖'), findsOneWidget);
    await tap(tester, '试听');
    expect(previewDuration, 3 * 208 + 100);
  });

  testWidgets('吉他写谱与试听使用和弦键，分拍时键盘位置固定', (tester) async {
    await open(tester, size: const Size(360, 780));
    await tap(tester, '创作');
    await tap(tester, '自己写谱');
    await tap(tester, '吉他');
    expect(find.text('123'), findsOneWidget);
    final top = tester.getTopLeft(find.text('Dm')).dy;
    await tap(tester, 'C');
    expect(previewDuration, 2800);
    await tap(tester, '[ ]');
    expect(tester.getTopLeft(find.text('Dm')).dy, top);
    await tap(tester, 'Dm');
    await tap(tester, 'G7');
    await tap(tester, '[ ]');
    await tap(tester, 'ASD');
    expect(find.text('A [SL]'), findsOneWidget);
    await tap(tester, '123');
    expect(find.text('1 [27]'), findsOneWidget);
    await tap(tester, '试听');
    expect(
      find.descendant(of: find.byType(BottomSheet), matching: find.text('G7')),
      findsOneWidget,
    );
    await tap(tester, '播放');
    expect(previewDuration, 1200);
  });

  testWidgets('写谱页试听后回到编辑区，保留输入和数字键', (tester) async {
    await open(tester);
    await tap(tester, '创作');
    await tap(tester, '自己写谱');
    await tap(tester, '填入示例');
    expect(find.textContaining('1 1 5 5'), findsOneWidget);
    expect(find.text('填入示例'), findsNothing);
    await tester.enterText(find.byType(TextField).at(2), '');
    await tester.pumpAndSettle();
    await tap(tester, '1');
    await tap(tester, '2');
    await tap(tester, '3');
    expect(find.text('1 2 3'), findsOneWidget);
    await tap(tester, '试听');
    expect(find.byType(BottomSheet), findsOneWidget);
    await tap(tester, '播放');
    expect(calls.last, 'preview');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('1 2 3'), findsOneWidget);
    expect(calls.last, 'silence');
  });

  testWidgets('初次使用，窄屏点击授权仅打开设置', (tester) async {
    prefs['connected'] = false;
    await open(tester, size: const Size(320, 640));
    await tap(tester, '自动演奏');
    expect(find.text('无障碍设置').hitTestable(), findsOneWidget);
    await tester.tap(find.text('无障碍设置'));
    await tester.pumpAndSettle();
    expect(calls.last, 'settings');
    expect(calls, isNot(contains('enable')));
    prefs['connected'] = true;
    await channel.handlePlatformMessage(
      controls.name,
      controls.codec.encodeMethodCall(const MethodCall('connection')),
      null,
    );
    await tester.pumpAndSettle();
    expect(find.text('开启悬浮球'), findsOneWidget);
    expect(calls, isNot(contains('enable')));
  });

  for (final (language, tab, guide, button, risk) in [
    ('zh', '自动演奏', '自动演奏指南', '无障碍设置', '封号'),
    ('en', 'Auto-play', 'Auto-play guide', 'Accessibility', 'account ban'),
    ('ja', '自動演奏', '自動演奏ガイド', 'ユーザー補助', 'アカウントが停止'),
  ]) {
    testWidgets('窄屏 $language 先展示风险，指南能打开系统设置', (tester) async {
      prefs['connected'] = false;
      prefs['language'] = language;
      await open(tester, size: const Size(320, 640));
      await tap(tester, tab);
      expect(find.textContaining(risk).hitTestable(), findsOneWidget);
      expect(find.text(button).hitTestable(), findsOneWidget);
      expect(
        tester.getTopLeft(find.textContaining(risk)).dy,
        lessThan(tester.getTopLeft(find.text(button)).dy),
      );
      await tester.tap(find.byTooltip(guide));
      await tester.pumpAndSettle();
      expect(calls, isNot(contains('settings')));
      final action = find.byType(FilledButton);
      await tester.ensureVisible(action);
      await tester.pumpAndSettle();
      await tester.tap(action);
      await tester.pumpAndSettle();
      expect(calls.last, 'settings');
      expect(find.text(button), findsOneWidget);
      expect(calls, isNot(contains('enable')));
    });
  }

  testWidgets('演奏页图解每次只展开一个主题，查看教程不启动服务', (tester) async {
    prefs['connected'] = false;
    await open(tester, size: const Size(320, 640));
    await tap(tester, '自动演奏');
    await tester.ensureVisible(find.text('查看设置图解'));
    await tap(tester, '查看设置图解');
    expect(calls, isNot(contains('accessibilityVideo')));
    final play = find.byIcon(Icons.play_arrow_rounded);
    await tester.tap(play);
    await tester.pumpAndSettle();
    expect(calls.last, 'accessibilityVideo');
    await tester.ensureVisible(find.text('校准与演奏'));
    await tap(tester, '校准与演奏');
    expect(play, findsOneWidget);
    await tester.ensureVisible(play);
    await tester.pumpAndSettle();
    await tester.tap(play);
    await tester.pumpAndSettle();
    expect(calls.last, 'panelVideo');
    await tester.ensureVisible(find.text('服务经常断开？'));
    await tap(tester, '服务经常断开？');
    expect(play, findsNothing);
    expect(calls, isNot(contains('settings')));
    expect(calls, isNot(contains('enable')));
  });

  testWidgets('开启需确认风险，面板关闭时同步客户端', (tester) async {
    await open(tester);
    await tap(tester, '自动演奏');
    await tester.tap(find.text('开启悬浮球'));
    await tester.pumpAndSettle();
    expect(calls, isNot(contains('enable')));
    await tester.tap(find.text('取消'));
    await tester.pumpAndSettle();
    expect(calls, isNot(contains('enable')));
    await tester.tap(find.text('开启悬浮球'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('了解风险，继续'));
    await tester.pumpAndSettle();
    expect(find.text('关闭悬浮球'), findsOneWidget);
    prefs['floating'] = false;
    await channel.handlePlatformMessage(
      controls.name,
      controls.codec.encodeMethodCall(MethodCall('playerChanged', prefs)),
      null,
    );
    await tester.pumpAndSettle();
    expect(find.text('开启悬浮球'), findsOneWidget);
    expect(calls.where((v) => v == 'enable'), hasLength(1));
  });

  testWidgets('网页链接打开详情，试听看谱与演奏分离', (tester) async {
    link = 'm4g9s2k7';
    await open(tester);
    expect(calls, isNot(contains('select')));
    expect(prefs['recent'], [link]);
    expect(find.text('试听'), findsOneWidget);
    expect(find.text('跟弹'), findsNothing);
    await tap(tester, '播放');
    expect(calls.last, 'preview');
    await tap(tester, '看谱');
    expect(find.text('播放'), findsNothing);
    await tester.tap(find.byIcon(Icons.favorite_outline_rounded).first);
    await tester.pumpAndSettle();
    expect(prefs['favorites'], [link]);
    await tap(tester, '自动演奏');
    expect(find.text('游戏内自动演奏'), findsOneWidget);
    expect(calls, isNot(contains('enable')));
    expect(prefs['song'], link);
    await tester.tap(find.text('演奏设置'));
    await tester.pumpAndSettle();
    expect(find.textContaining('播放列表'), findsNothing);
    expect(
      tester.widget<SwitchListTile>(find.byType(SwitchListTile)).value,
      isFalse,
    );
    await tap(tester, '单曲循环');
    await tap(tester, '选用此曲');
    expect(prefs['repeat'], isTrue);
    await tap(tester, '换一首');
    await tap(tester, '小星星');
    expect(prefs['song'], isNot(link));
    expect(prefs['repeat'], isFalse);
    expect(calls, isNot(contains('enable')));
  });

  testWidgets('竖笛试转只打开地砖预览，返回保留原曲', (tester) async {
    final file = File('${dir.path}/builtin.json');
    final cache = jsonDecode(file.readAsStringSync());
    final song = cache['data']['songs'][0];
    song['sheet'] = '1 2 3 4';
    song['bpm'] = 278;
    file.writeAsStringSync(jsonEncode(cache));
    link = song['id'];
    await open(tester);
    await tester.tap(find.byTooltip('更多'));
    await tester.pumpAndSettle();
    await tap(tester, '转成音乐地砖');
    expect(find.textContaining('由竖笛转换'), findsOneWidget);
    expect(find.text('试玩'), findsOneWidget);
    expect(find.byTooltip('摆放设置'), findsNothing);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('看谱'), findsOneWidget);
    expect(find.text('试玩'), findsNothing);
  });

  testWidgets('长路线导出一张高清 PNG，保留像素预算', (tester) async {
    final file = File('${dir.path}/community.json');
    final cache = jsonDecode(file.readAsStringSync());
    cache['data']['songs'] = [
      {
        'id': 'tile1234',
        'published_at': '2030-01-01',
        'instrument': 'music_tiles',
        'title': '长图测试',
        'sheet': List.filled(100, '1 0 0 0').join(' | '),
        'bpm': 144,
      },
    ];
    file.writeAsStringSync(jsonEncode(cache));
    link = 'tile1234';
    await open(tester);
    final save = tester.widget<TextButton>(find.widgetWithText(TextButton, '保存'));
    await tester.runAsync(save.onPressed! as Future<void> Function());
    expect(calls.where((c) => c == 'saveLayout'), hasLength(1));
    expect(pngSize.longestSide, inInclusiveRange(8193, 16384));
    expect(pngSize.width * pngSize.height, lessThanOrEqualTo(16000000));
    await tester.pumpAndSettle();
  });

  testWidgets('地砖独立于演奏面板，支持蓝图、试听、数字谱和高音', (tester) async {
    final file = File('${dir.path}/community.json');
    final cache = jsonDecode(file.readAsStringSync());
    cache['data']['songs'] = [
      {
        'id': 'tile1234',
        'published_at': '2030-01-01',
        'instrument': 'music_tiles',
        'title': '地砖测试',
        'sheet': "0 [(75)1'] - | (13)",
        'bpm': 144,
        'blueprint_codes': ['CN-A', 'CN-B'],
      },
    ];
    file.writeAsStringSync(jsonEncode(cache));
    link = 'tile1234';
    await open(tester);
    expect(prefs['song'], isNot('tile1234'));
    expect(find.text('自动演奏'), findsNothing);
    expect(find.textContaining('5 块地砖'), findsOneWidget);
    await tap(tester, "试玩");
    final stick = await tester.startGesture(tester.getCenter(find.bySemanticsLabel('移动摇杆')));
    await stick.moveBy(const Offset(0, -50));
    await tester.pump();
    for (int i = 0; i < 14; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    await stick.up();
    expect(pressed.values, [6, 4]);
    expect(calls.where((c) => c == 'stepOnTiles'), hasLength(1));
    await tester.tap(find.byTooltip('回到起点'));
    await tester.pumpAndSettle();
    expect(pressed, isEmpty);
    await tester.tap(find.byTooltip('退出试玩'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('摆放设置'));
    await tester.pumpAndSettle();
    expect(find.text('冲刺'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('全屏'));
    tester.view.physicalSize = const Size(800, 360);
    await tester.pumpAndSettle();
    expect(find.textContaining('块地砖'), findsNothing);
    final bottom = tester.getBottomLeft(find.byType(InteractiveViewer));
    final center = tester.getCenter(find.byType(InteractiveViewer));
    final seam = Offset(
      center.dx,
      center.dy + 84 * (bottom.dy - center.dy) * 2 / 528,
    );
    final held = await tester.startGesture(seam);
    await tester.pump(const Duration(seconds: 2));
    expect(previewKeys, [6, 4]);
    expect(previewDuration, 0);
    expect(calls, isNot(contains('releaseTiles')));
    await held.up();
    await tester.pumpAndSettle();
    expect(calls.where((c) => c == 'releaseTiles'), hasLength(1));
    final drag = await tester.startGesture(seam + const Offset(16, 0));
    await drag.moveBy(const Offset(14, 0));
    await tester.pump();
    expect(previewKeys, [4]);
    expect(calls.where((c) => c == 'releaseTiles'), hasLength(2));
    await drag.up();
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('退出全屏'));
    tester.view.physicalSize = const Size(360, 800);
    await tester.pumpAndSettle();
    await tap(tester, '试听');
    expect(previewDuration, 8 * 208 + 100);
    await tap(tester, '曲谱');
    expect(find.text("1̇"), findsOneWidget);
    expect(find.text('CN-A'), findsOneWidget);
    expect(find.text('CN-B'), findsOneWidget);
    expect(calls, isNot(contains('enable')));
  });

  testWidgets('导入 JSON 先预览，明确保存后在创作页显示', (tester) async {
    await open(tester);
    await tap(tester, '创作');
    await tap(tester, 'AI 导入');
    await tap(tester, '音乐地砖');
    expect(find.textContaining("blueprint_codes"), findsOneWidget);
    await tap(tester, '吉他');
    expect(find.textContaining('7=G7'), findsOneWidget);
    await tester.enterText(
      find.byType(TextField).last,
      '{"title":"PrivateDemo","instrument":"guitar","bpm":90,"difficulty":2,"sheet":"1 - 3 [04] | 5 0 4 2"}',
    );
    await tester.ensureVisible(find.text('预览与编辑'));
    await tester.pumpAndSettle();
    await tap(tester, '预览与编辑');
    expect(find.text('PrivateDemo'), findsOneWidget);
    expect(File('${dir.path}/imports.json').existsSync(), isFalse);
    await tester.ensureVisible(find.byTooltip('★★'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('★★'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('保存到本机'));
    for (
      var i = 0;
      i < 60 && calls.where((c) => c == 'catalog').length < 2;
      i++
    ) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
    await tester.pumpAndSettle();
    expect(find.text('PrivateDemo'), findsOneWidget);
    final saved = jsonDecode(
      File('${dir.path}/imports.json').readAsStringSync(),
    );
    expect(saved.single.containsKey('difficulty'), isFalse);
    await tap(tester, 'PrivateDemo');
    expect(find.text('Dm'), findsOneWidget);
    await tap(tester, 'ASD');
    expect(find.text('A - D [0F] | J 0 F S'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await tap(tester, 'PrivateDemo');
    expect(find.text('A - D [0F] | J 0 F S'), findsOneWidget);
    expect(
      jsonDecode(File('${dir.path}/imports.json').readAsStringSync())
          .single['sheet'],
      '1 - 3 [04] | 5 0 4 2',
    );
    expect(calls, isNot(contains('enable')));
  });

  void cacheRelease(int code) {
    File('${dir.path}/version.json').writeAsStringSync(
      jsonEncode({
        'expires': DateTime.now()
            .add(const Duration(days: 1))
            .millisecondsSinceEpoch,
        'data': {
          'android': {
            'versionCode': code,
            'versionName': '0.$code.0',
            'publishedAt': '2026-12-13T10:00:00Z',
            'size': 19510939,
            'sha256': 'a' * 64,
            'notes': 'Update notes',
            'sources': [
              {'name': 'GitHub 中国加速', 'url': 'https://one.example/android.apk'},
              {'name': 'GitHub', 'url': 'https://two.example/android.apk'},
              {
                'name': '蓝奏云',
                'url': 'https://three.example/share',
                'password': '0023',
              },
            ],
          },
        },
      }),
    );
  }

  final dots = find.byWidgetPredicate((w) => w is Badge && w.isLabelVisible);
  testWidgets('更新提醒不弹窗，查看后红点消失，保留下载卡片并支持复制提取码', (tester) async {
    String? copied;
    channel.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') copied = call.arguments['text'];
      return null;
    });
    addTearDown(
      () => channel.setMockMethodCallHandler(SystemChannels.platform, null),
    );
    cacheRelease(3);
    await open(tester);
    expect(find.byType(BottomSheet), findsNothing);
    await tap(tester, '我的');
    expect(dots, findsNWidgets(2));
    await tap(tester, '发现新版本 v0.3.0');
    expect(find.textContaining('18.6 MB'), findsOneWidget);
    expect(find.text('one.example'), findsOneWidget);
    expect(find.text('two.example'), findsOneWidget);
    expect(find.text('three.example'), findsOneWidget);
    expect(find.byType(SelectableText), findsNothing);
    await tap(tester, '复制提取码  0023');
    expect(copied, '0023');
    await tap(tester, '文件校验');
    expect(
      tester.widget<SelectableText>(find.byType(SelectableText)).data,
      'SHA-256\n${'a' * 64}',
    );
    expect(calls, isNot(contains('openUrl')));
    await tap(tester, '蓝奏云');
    expect(openedUrl, 'https://three.example/share');
    await tester.ensureVisible(find.text('暂不更新'));
    await tap(tester, '暂不更新');
    expect(dots, findsNothing);
    expect(find.text('发现新版本 v0.3.0'), findsOneWidget);
    final seen = File('${dir.path}/seen-version.json');
    for (var i = 0; i < 60 && !seen.existsSync(); i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
    expect(seen.readAsStringSync(), '3');
  });

  testWidgets('已读版本不再提醒', (tester) async {
    File('${dir.path}/seen-version.json').writeAsStringSync('3');
    cacheRelease(3);
    await open(tester);
    await tap(tester, '我的');
    expect(dots, findsNothing);
    expect(find.text('发现新版本 v0.3.0'), findsOneWidget);
  });

  testWidgets('更高版本重新显示红点', (tester) async {
    File('${dir.path}/seen-version.json').writeAsStringSync('3');
    cacheRelease(4);
    await open(tester);
    await tap(tester, '我的');
    expect(dots, findsNWidgets(2));
    expect(find.text('发现新版本 v0.4.0'), findsOneWidget);
  });

  testWidgets('设置为独立页面，关闭指南后仍在设置，返回时保留曲库搜索', (tester) async {
    await open(tester);
    expect(find.text('播放列表'), findsNothing);
    await tester.enterText(find.byType(TextField), '千本樱');
    await tester.pumpAndSettle();
    await tap(tester, '我的');
    await tester.tap(find.byIcon(Icons.settings_outlined));
    await tester.pumpAndSettle();
    expect(find.byType(AppBar), findsOneWidget);
    expect(find.byType(BottomSheet), findsNothing);
    await tester.tap(find.text('使用指南'));
    await tester.pumpAndSettle();
    expect(find.text('自动演奏指南'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('设置'), findsOneWidget);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    await tap(tester, '曲库');
    expect(
      tester.widget<TextField>(find.byType(TextField)).controller!.text,
      '千本樱',
    );
    expect(find.textContaining('千本樱（完整版）'), findsWidgets);
  });

  testWidgets('横屏英语、日语和服务断线状态可用', (tester) async {
    prefs.addAll({'language': 'en', 'connected': false, 'floating': true});
    await open(tester, size: const Size(780, 360));
    await tap(tester, 'Auto-play');
    await tester.ensureVisible(find.text('Close ball'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Close ball'));
    await tester.pumpAndSettle();
    expect(calls.last, 'disable');
    await tap(tester, 'Me');
    await tester.tap(find.byIcon(Icons.settings_outlined));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Language'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('日本語'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('日本語'));
    await tester.pumpAndSettle();
    expect(find.text('設定'), findsOneWidget);
    expect(find.text('言語'), findsOneWidget);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    await tap(tester, '自動演奏');
    expect(find.text('ユーザー補助'), findsOneWidget);
  });
  testWidgets('窄屏英语详情和编辑器；退出未保存草稿需要确认', (tester) async {
    prefs['language'] = 'en';
    await open(tester, size: const Size(320, 640));
    await tap(tester, '小星星');
    expect(find.text('Listen'), findsOneWidget);
    await tap(tester, 'Sheet');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await tap(tester, 'Create');
    await tap(tester, 'Write a score');
    await tester.tap(find.text('1').first);
    await tester.pumpAndSettle();
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Discard changes?'), findsOneWidget);
    await tap(tester, 'Discard');
    expect(find.text('Write a score'), findsOneWidget);
  });
  testWidgets('日语横屏试听时可进入看谱，列表和详情不请求服务权限', (tester) async {
    prefs['language'] = 'ja';
    link = 'plgvcyls';
    await open(tester, size: const Size(720, 320));
    expect(find.text('試聴'), findsOneWidget);
    await tap(tester, '楽譜');
    expect(calls, isNot(contains('settings')));
    expect(calls, isNot(contains('enable')));
  });
}
