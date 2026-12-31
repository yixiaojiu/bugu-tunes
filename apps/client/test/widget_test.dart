import 'dart:convert';
import 'dart:io';

import 'package:bugu_tunes/main.dart';
import 'package:bugu_tunes/catalog.dart';
import 'package:bugu_tunes/songs.dart' show displaySheet;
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
  late List<String> logs;
  String? openedUrl, sharedText;
  late int previewDuration, resumeMs;
  late List previewKeys;
  late Map preview;
  late List levels;
  late Map pressed;
  late Size pngSize;
  String? link;
  String? session;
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
        Feed.integrations => [],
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
    logs = [];
    openedUrl = null;
    sharedText = null;
    link = null;
    session = null;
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
      if (call.method != 'writeDiagnostic') calls.add(call.method);
      final a = call.arguments;
      switch (call.method) {
        case 'openSongApp':
          openedUrl = a as String;
          return false;
        case 'openUrl':
          openedUrl = a as String;
          return true;
        case 'share':
          sharedText = a as String;
          return null;
        case 'readSession':
          return session;
        case 'accessibilityVideo':
        case 'panelVideo':
        case 'openPractice':
        case 'closePractice':
        case 'pressKey':
        case 'liftKey':
        case 'click':
        case 'audioReady':
        case 'silence':
        case 'releaseTiles':
        case 'awake':
          return null;
        case 'writeDiagnostic':
          logs.add(a as String);
          return null;
        case 'saveDiagnostics':
          return true;
        case 'saveLayout':
          final png = ByteData.sublistView(a as Uint8List);
          pngSize = Size(
            png.getUint32(16).toDouble(),
            png.getUint32(20).toDouble(),
          );
          return true;
        case 'tapTiles':
          previewKeys = a['keys'];
          previewDuration = a['duration'];
          return null;
        case 'stepOnTiles':
          pressed = a;
          return null;
        case 'preview':
          preview = a;
          resumeMs = a['resumeMs'];
          previewDuration = a['duration'];
          previewKeys = a['tracks'][0]['notes'];
          return null;
        case 'previewVolumes':
          levels = a;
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

  Future<void> openLibrarySong(WidgetTester tester, String title) async {
    final song = find.text(title).hitTestable();
    await tester.scrollUntilVisible(
      song,
      180,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    await tester.tap(song.first);
    await tester.pumpAndSettle();
  }

  // 跟弹提示持续跳动，不能等待所有动画结束。
  Future<void> tapPractice(WidgetTester tester, String label) async {
    final target = find.text(label).last;
    if (target.hitTestable().evaluate().isEmpty) {
      await tester.ensureVisible(target);
      await tester.pump();
    }
    await tester.tap(target);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
  }

  testWidgets('首页重要公告关闭后从更多回看，未读公告不再标在我的', (tester) async {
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
    final profileBadge = find.ancestor(
      of: find.byIcon(Icons.person_rounded),
      matching: find.byType(Badge),
    );
    expect(tester.widget<Badge>(profileBadge).isLabelVisible, isFalse);
    await tap(tester, '我的');
    expect(find.byTooltip('公告'), findsNothing);
    expect(find.byTooltip('设置'), findsOneWidget);
    await tap(tester, '曲库');
    await tester.tap(find.byTooltip('更多'));
    await tester.pumpAndSettle();
    await tap(tester, '公告');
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
      preferredLocale([const Locale('en'), const Locale('zh', 'TW')]),
      const Locale('zh', 'TW'),
    );
    for (final region in ['HK', 'MO']) {
      expect(preferredLocale([Locale('zh', region)]), const Locale('zh', 'TW'));
    }
    expect(
      preferredLocale(const [
        Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant'),
        Locale('zh', 'CN'),
      ]),
      const Locale('zh', 'TW'),
    );
    expect(
      preferredLocale(const [
        Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hans', countryCode: 'TW'),
      ]),
      const Locale('zh'),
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
        'id': 'demo${i.toString().padLeft(4, '0')}',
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
    final showAll = find.text('查看更多 ↓');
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
    expect(find.text('搜索结果'), findsOneWidget);
    expect(find.text('1000 首'), findsOneWidget);
    expect(rows.evaluate().length, inInclusiveRange(1, 30));
    expect(find.text('长曲库 0999'), findsNothing);
    await tester.scrollUntilVisible(
      find.text('长曲库 0030'),
      400,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    expect(find.text('长曲库 0030'), findsOneWidget);
    tester
        .state<ScrollableState>(find.byType(Scrollable).first)
        .position
        .jumpTo(0);
    await tester.pumpAndSettle();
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

  testWidgets('按来源、标签和难度筛选，切到我的收藏再返回时保留条件', (tester) async {
    await open(tester);
    expect(find.text('全部标签'), findsNothing);
    await tap(tester, '来源');
    await tap(tester, '玩家投稿');
    expect(find.text('1 首'), findsOneWidget);
    expect(find.text('小星星'), findsNothing);
    await openLibrarySong(tester, '动漫');
    expect(find.text('#动漫 ×'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, '童谣');
    await tester.pumpAndSettle();
    expect(find.text('0 首'), findsOneWidget);
    await tap(tester, '清空筛选');
    await tester.tap(find.text('挑战').first);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('收藏《千本樱（完整版）》'));
    await tester.pumpAndSettle();
    expect(calls, isNot(contains('view')));
    await tap(tester, '我的曲谱');
    expect(find.text('我的收藏 · 1 首'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, '不存在的曲名');
    await tester.pumpAndSettle();
    expect(find.text('没有找到匹配的收藏'), findsOneWidget);
    await tap(tester, '曲库');
    expect(find.text('1 首'), findsOneWidget);
    expect(find.text('小星星'), findsNothing);
    await tap(tester, '清空筛选');
    expect(find.text('2 首'), findsOneWidget);
    await tap(tester, '仅看收藏');
    expect(find.text('1 首'), findsOneWidget);
    expect(find.text('小星星'), findsNothing);
    await tap(tester, '清空筛选');
    await tester.enterText(find.byType(TextField).first, 'PLGVCYLS');
    await tester.pumpAndSettle();
    expect(find.text('1 首'), findsOneWidget);
    expect(find.text('小星星'), findsOneWidget);
    expect(calls.where((call) => call == 'catalog'), hasLength(1));
  });

  testWidgets('创作和我的通过底部导航切换，二级页保留返回', (tester) async {
    await open(tester);
    await tap(tester, '创作');
    expect(find.text('← 曲库'), findsNothing);
    await tap(tester, '弹奏指南 →');
    await tap(tester, '← 创作');
    expect(find.text('自己写谱'), findsOneWidget);
    await tap(tester, '我的');
    expect(find.text('← 曲库'), findsNothing);
    await tap(tester, '最近浏览');
    await tap(tester, '← 我的曲谱');
    expect(find.text('我的收藏'), findsOneWidget);
  });

  testWidgets('窄屏投稿共用顶部登录入口，注册时邮箱选填，取消后保留当前页', (tester) async {
    await open(tester, size: const Size(320, 640));
    await tap(tester, '我的曲谱');
    final login = find.widgetWithText(InkWell, '登录 / 注册');
    expect(tester.getSize(login).height, greaterThanOrEqualTo(48));
    await tap(tester, '我的投稿');
    expect(find.text('登录 / 注册'), findsOneWidget);
    await tester.tapAt(tester.getTopLeft(login) + const Offset(28, 28));
    await tester.pumpAndSettle();
    expect(find.byType(Dialog), findsOneWidget);
    expect(
      tester.widget<Chunky>(find.widgetWithText(Chunky, '登录')).onPressed,
      isNull,
    );
    await tap(tester, '注册新账号');
    expect(find.textContaining('邮箱（选填'), findsOneWidget);
    final fields = find.descendant(
      of: find.byType(Dialog),
      matching: find.byType(TextField),
    );
    expect(fields, findsNWidgets(3));
    await tester.enterText(fields.first, 'tester');
    await tester.enterText(fields.last, '123456');
    await tester.pumpAndSettle();
    expect(
      tester.widget<Chunky>(find.widgetWithText(Chunky, '注册并登录')).onPressed,
      isNotNull,
    );
    await tap(tester, '取消');
    expect(find.text('登录 / 注册'), findsOneWidget);
    await tap(tester, '本机谱面');
    expect(find.text('本机谱面 · 0 首'), findsOneWidget);
    expect(calls, isNot(contains('writeSession')));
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

  Future<void> finishRotation(WidgetTester tester, Size size) async {
    tester.view.physicalSize = size;
    await tester.pump(const Duration(milliseconds: 150));
    await tester.pumpAndSettle();
  }

  void ensembleLibrary() {
    final file = File('${dir.path}/community.json');
    final cache = jsonDecode(file.readAsStringSync());
    cache['data']['songs'] = [
      {
        'id': 'lead0001',
        'title': '主旋律测试',
        'bpm': 120,
        'sheet': List.filled(9, '1 - 0 0').join(' | '),
        'published_at': '2026-01-01',
        'ensemble': [
          {'song_id': 'part0002', 'offset_beats': .5},
        ],
      },
      {
        'id': 'part0002',
        'title': '伴奏测试',
        'instrument': 'guitar',
        'bpm': 80,
        'sheet': '1 -',
        'published_at': '2026-01-02',
      },
    ];
    file.writeAsStringSync(jsonEncode(cache));
  }

  testWidgets('从合奏切换到地砖，只看带蓝图码的谱面，切回全部清除地砖条件', (tester) async {
    final file = File('${dir.path}/builtin.json');
    final cache = jsonDecode(file.readAsStringSync());
    for (final code in [true, false]) {
      cache['data']['songs'].add({
        'id': 'test$code',
        'title': code ? '有图测试' : '无图测试',
        'instrument': 'music_tiles',
        'bpm': 144,
        'sheet': '1 2',
        'published_at': '2026-12-23',
        'updated_at': '2026-12-25',
        if (code) 'blueprint_codes': ['demo'],
      });
    }
    file.writeAsStringSync(jsonEncode(cache));
    await open(tester, size: const Size(360, 800));
    await tap(tester, '仅看合奏');
    await tap(tester, '全部乐器');
    await tap(tester, '音乐地砖');
    expect(find.text('2 首'), findsOneWidget);
    expect(find.text('仅看合奏'), findsNothing);
    await tap(tester, '有蓝图码');
    expect(find.text('1 首'), findsOneWidget);
    expect(find.text('有图测试'), findsOneWidget);
    await tester.tap(find.byTooltip('乐器'));
    await tester.pumpAndSettle();
    await tap(tester, '全部乐器');
    expect(find.text('4 首'), findsOneWidget);
    expect(find.text('有蓝图码'), findsNothing);
  });

  testWidgets('安卓仅看合奏保留主动搭配的谱面，隐藏仅被关联的谱面', (tester) async {
    ensembleLibrary();
    await open(tester);
    await tap(tester, '仅看合奏');
    expect(find.text('1 首'), findsOneWidget);
    expect(find.text('♫ 合奏'), findsOneWidget);
    expect(find.text('主旋律测试'), findsOneWidget);
    expect(find.text('伴奏测试'), findsNothing);
    await tap(tester, '清空筛选');
    expect(find.text('1 首'), findsNothing);
  });

  testWidgets('多个搭配先展示站长推荐和创作者搭配，选定后进入双谱', (tester) async {
    ensembleLibrary();
    final file = File('${dir.path}/builtin.json');
    final cache = jsonDecode(file.readAsStringSync());
    final partner = (cache['data']['songs'] as List).firstWhere(
      (s) => s['title'] == '小星星',
    );
    cache['data']['ensemble_picks'] = [
      {'base_id': 'lead0001', 'song_id': partner['id']},
    ];
    file.writeAsStringSync(jsonEncode(cache));
    link = 'lead0001';
    await open(tester, size: const Size(360, 800));
    await tap(tester, '合奏');
    expect(find.text('更换搭配'), findsNothing);
    expect(
      tester.getTopLeft(find.text('站长推荐')).dy,
      lessThan(tester.getTopLeft(find.text('创作者搭配')).dy),
    );
    expect(find.text('自由搭配'), findsOneWidget);
    await tap(tester, '伴奏测试');
    expect(find.text('更换搭配'), findsOneWidget);
    expect(find.text('B · 延后 0.5 拍'), findsOneWidget);
  });

  testWidgets('安卓合奏按第一份谱的速度混音，静音、续播、分享和横屏保持同一组谱', (tester) async {
    ensembleLibrary();
    link = 'lead0001';
    await open(tester, size: const Size(360, 800));
    await tap(tester, '合奏');
    expect(find.text('创作者搭配'), findsOneWidget);
    expect(find.text('伴奏测试'), findsOneWidget);
    expect(find.text('B · 延后 0.5 拍'), findsOneWidget);
    expect(find.text('120 BPM'), findsOneWidget);
    String? shared;
    channel.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') shared = call.arguments['text'];
      return null;
    });
    addTearDown(
      () => channel.setMockMethodCallHandler(SystemChannels.platform, null),
    );
    await tap(tester, '复制合奏链接');
    expect(
      shared,
      '$webOrigin/ensemble?a=lead0001&b=part0002&bpm=120&offset=0.5',
    );
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('循环播放'));
    await tester.pumpAndSettle();
    await tap(tester, '播放');
    expect(preview['loop'], true);
    expect(previewDuration, 18000);
    final tracks = preview['tracks'] as List;
    expect(tracks.map((p) => p['instrument']), ['recorder', 'guitar']);
    expect(tracks[0]['notes'][0], [0, 0, 1000]);
    expect(tracks[1]['notes'][0], [0, 250, 3050]);
    await tester.tap(find.byTooltip('静音《伴奏测试》'));
    await tester.pumpAndSettle();
    expect(levels, [80, 0]);
    expect(calls.where((method) => method == 'preview').length, 1);
    await channel.handlePlatformMessage(
      controls.name,
      controls.codec.encodeMethodCall(const MethodCall('position', 12500)),
      null,
    );
    await tester.pumpAndSettle();
    await tap(tester, '暂停');
    expect(find.text('继续'), findsOneWidget);
    await tester.tap(find.byTooltip('横屏看谱'));
    await tester.pumpAndSettle();
    await finishRotation(tester, const Size(800, 360));
    await tap(tester, 'ASD');
    await tap(tester, '继续');
    expect(resumeMs, 12500);
    expect(preview['tracks'][1]['volume'], 0);
    await tap(tester, '暂停');
    tester.widget<Slider>(find.byType(Slider)).onChanged!(60);
    await tester.pumpAndSettle();
    await tap(tester, '继续');
    expect(resumeMs, 25000);
    expect(previewDuration, 36000);
    await tester.tap(find.byTooltip('停止'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('退出全屏'));
    await tester.pumpAndSettle();
    await finishRotation(tester, const Size(360, 800));
    await tap(tester, '播放');
    final stops = calls.where((method) => method == 'silence').length;
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(calls.where((method) => method == 'silence').length, stops + 1);
    expect(find.text('试听'), findsOneWidget);
    expect(prefs['sheetLetters'], true);
  });

  testWidgets('安卓合奏可以从曲库试听后选谱，交换主次时反向应用起拍差', (tester) async {
    ensembleLibrary();
    link = 'part0002';
    await open(tester, size: const Size(320, 680));
    await tap(tester, '自由搭配');
    expect(find.text('其他合奏版本'), findsOneWidget);
    await tap(tester, '自由搭配');
    await tester.enterText(find.byType(TextField), '主旋律测试');
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('试听《主旋律测试》'));
    await tester.pumpAndSettle();
    expect(preview['tracks'], hasLength(1));
    await tap(tester, '主旋律测试');
    expect(calls.last, 'silence');
    await tap(tester, 'B · 提前 0.5 拍');
    await tester.tap(find.byTooltip('延后半拍'));
    await tester.pumpAndSettle();
    expect(find.text('同时开始'), findsOneWidget);
    await tester.tap(find.byTooltip('移除《伴奏测试》'));
    await tester.pumpAndSettle();
    expect(find.text('自由搭配'), findsOneWidget);
    expect(find.text('创作者搭配'), findsOneWidget);
  });

  testWidgets('横屏看谱保持阅读小节，返回和退出按钮都恢复系统方向', (tester) async {
    final file = File('${dir.path}/builtin.json');
    final cache = jsonDecode(file.readAsStringSync());
    final song = cache['data']['songs'][0];
    song['sheet'] = List.filled(80, 'A S D F').join(' | ');
    file.writeAsStringSync(jsonEncode(cache));
    link = song['id'];
    await open(tester, size: const Size(360, 800));
    expect(find.text('横屏练'), findsOneWidget);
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
    await tester.tap(find.text('横屏练'));
    await tester.pumpAndSettle();
    await finishRotation(tester, const Size(800, 360));
    expect(find.text('试听'), findsOneWidget);
    expect(find.byTooltip('收藏'), findsNothing);
    await Scrollable.ensureVisible(tester.element(bar));
    await tester.pumpAndSettle();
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
    await finishRotation(tester, const Size(360, 800));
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
    await tester.ensureVisible(find.text('横屏练'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('横屏练'));
    await tester.pumpAndSettle();
    await finishRotation(tester, const Size(800, 360));
    await tester.tap(find.byTooltip('退出全屏'));
    await tester.pumpAndSettle();
    await finishRotation(tester, const Size(360, 800));
    expect(find.text('横屏练'), findsOneWidget);
  });

  testWidgets('试听内联倍速与滑杆即时生效，自动演奏单独保存 BPM', (tester) async {
    await open(tester, size: const Size(320, 640));
    await openLibrarySong(tester, '小星星');
    expect(find.byType(Slider), findsOneWidget);
    expect(find.text('试听速度'), findsNothing);
    await tapPractice(tester, '0.5x');
    expect(find.text('45 BPM'), findsOneWidget);
    await tapPractice(tester, '播放');
    expect(previewDuration, 64000);
    await tapPractice(tester, '0.75x');
    expect(find.text('68 BPM'), findsOneWidget);
    tester.widget<Slider>(find.byType(Slider)).onChanged!(120);
    await tester.pumpAndSettle();
    await tapPractice(tester, '播放');
    expect(previewDuration, 24000);
    await tapPractice(tester, '原速');
    await tapPractice(tester, '循环播放');
    expect(tester.widget<Checkbox>(find.byType(Checkbox)).value, isTrue);
    await tapPractice(tester, '播放');
    expect(previewDuration, 32000);
    await tapPractice(tester, '0.5x');
    await tapPractice(tester, '自动演奏');
    await tester.pumpAndSettle();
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
    await openLibrarySong(tester, '小星星');
    expect(find.text('90 BPM'), findsOneWidget);
  });

  testWidgets('20 BPM 谱面能原速打开，只有作者名链接到主页', (tester) async {
    final file = File('${dir.path}/builtin.json');
    final data = jsonDecode(file.readAsStringSync());
    final song = data['data']['songs'][0];
    song['bpm'] = 20;
    song['author'] = '测试作者';
    song['author_url'] = 'https://example.com/artist';
    file.writeAsStringSync(jsonEncode(data));
    link = song['id'];
    await open(tester);

    final slider = tester.widget<Slider>(find.byType(Slider));
    expect(slider.value, 20);
    expect(slider.min, lessThanOrEqualTo(20));
    final meta = find.textContaining('20 BPM · ', findRichText: true);
    await tester.tapAt(tester.getTopLeft(meta) + const Offset(10, 8));
    expect(openedUrl, isNull);
    await tap(tester, '测试作者 ↗');
    expect(openedUrl, song['author_url']);
  });

  testWidgets('未登录反馈先打开登录，取消后仍在曲谱页', (tester) async {
    final data = jsonDecode(
      File('${dir.path}/builtin.json').readAsStringSync(),
    );
    link = data['data']['songs'][0]['id'];
    await open(tester, size: const Size(360, 800));
    await tester.tap(find.byTooltip('反馈曲谱问题'));
    await tester.pumpAndSettle();
    expect(find.text('注册新账号'), findsOneWidget);
    await tap(tester, '取消');
    expect(find.byTooltip('反馈曲谱问题'), findsOneWidget);
  });

  testWidgets('登录后选中反馈原因才能提交，取消不发送', (tester) async {
    final data = jsonDecode(
      File('${dir.path}/builtin.json').readAsStringSync(),
    );
    link = data['data']['songs'][0]['id'];
    session = jsonEncode({
      'id': 'test',
      'name': '测试用户',
      'token': 'fake',
      'until': DateTime.now()
          .add(const Duration(hours: 1))
          .millisecondsSinceEpoch,
    });
    await open(tester, size: const Size(360, 800));
    await tester.tap(find.byTooltip('反馈曲谱问题'));
    await tester.pumpAndSettle();
    expect(find.textContaining('投稿人或维护者可查看反馈内容'), findsOneWidget);
    final submit = find.widgetWithText(FilledButton, '提交反馈');
    expect(tester.widget<FilledButton>(submit).onPressed, isNull);
    await tap(tester, '节奏或音符错误');
    expect(tester.widget<FilledButton>(submit).onPressed, isNotNull);
    await tap(tester, '取消');
    expect(find.byType(AlertDialog), findsNothing);
  });

  testWidgets('打开方式只显示匹配的应用，原生跳转只传公开 ID 和来源', (tester) async {
    final file = File('${dir.path}/integrations.json');
    final config = jsonDecode(file.readAsStringSync());
    config['data'] = [
      {
        'id': 'demo',
        'name': 'Demo',
        'homepage': 'https://example.com',
        'instruments': ['recorder'],
        'targets': {
          'android': 'bugu-demo://import',
          'web': 'https://example.com/import',
        },
      },
      {
        'id': 'other',
        'name': 'Other',
        'homepage': 'https://other.example',
        'instruments': ['guitar'],
        'targets': {'web': 'https://other.example/import'},
      },
    ];
    file.writeAsStringSync(jsonEncode(config));
    link = 'm4g9s2k7';
    await open(tester, size: const Size(360, 800));
    await tap(tester, '打开方式');
    expect(find.text('Other'), findsNothing);
    expect(find.text('Demo'), findsOneWidget);
    expect(find.text('Windows 客户端'), findsNothing);
    expect(
      tester.getCenter(find.text('Android 客户端')).dx,
      lessThan(tester.getCenter(find.text('网页版')).dx),
    );
    await tap(tester, '网页版');
    expect(
      openedUrl,
      'https://example.com/import?from=bugu-tunes&song_id=m4g9s2k7',
    );
    expect(find.text('Demo'), findsNothing);
    await tap(tester, '打开方式');
    await tap(tester, 'Android 客户端');
    expect(find.text('无法打开应用，请先确认已安装'), findsOneWidget);
    expect(calls, contains('openSongApp'));
    expect(openedUrl, 'bugu-demo://import?from=bugu-tunes&song_id=m4g9s2k7');
  });

  testWidgets('安卓导出按当前键位复制，JSON 保留数字谱，分享公开链接', (tester) async {
    final data = jsonDecode(
      File('${dir.path}/builtin.json').readAsStringSync(),
    );
    final song = data['data']['songs'][0];
    link = song['id'];
    await open(tester, size: const Size(360, 800));
    String? clipboard;
    channel.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') {
        clipboard = call.arguments['text'];
      }
      return null;
    });
    addTearDown(
      () => channel.setMockMethodCallHandler(SystemChannels.platform, null),
    );

    expect(find.text('打开方式'), findsNothing);
    await tap(tester, 'ASD');
    await tap(tester, '导出');
    expect(find.text('ASD'), findsNWidgets(2));
    expect(find.text('分享').hitTestable(), findsOneWidget);
    expect(find.textContaining('MIDI'), findsNothing);
    await tap(tester, '复制按键谱');
    expect(clipboard, displaySheet(song['sheet'].trim(), true));
    expect(find.text('已复制'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    await tap(tester, '导出');
    await tap(tester, '复制 JSON');
    final json = jsonDecode(clipboard!);
    expect(json['title'], song['title']);
    expect(json['sheet'], displaySheet(song['sheet'].trim(), false));
    await tester.pump(const Duration(seconds: 2));

    tester.view.physicalSize = const Size(800, 360);
    await tester.pumpAndSettle();
    await tap(tester, '导出');
    await tap(tester, '分享');
    expect(sharedText, '$site/song?id=$link');
    expect(calls, isNot(contains('saveFile')));
  });

  testWidgets('分段试听跨小节只刷新高亮，停止后可以清除选段', (tester) async {
    await open(tester);
    await openLibrarySong(tester, '小星星');
    await tester.ensureVisible(find.byKey(const ValueKey('bar-0')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('bar-0')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const ValueKey('bar-1')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('bar-1')));
    await tester.pumpAndSettle();
    expect(find.text('练习区间：第 1–2 小节'), findsOneWidget);
    await tapPractice(tester, '播放');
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
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 360));
      expect(tester.widget<Text>(current), isNot(same(beforeHighlight)));
      expect(tester.widget<Text>(find.text('10')), same(otherBar));
    }
    final before = calls.length;
    await tapPractice(tester, 'ASD');
    expect(calls.skip(before), ['sheetLetters']);
    expect(find.text('练习区间：第 1–2 小节'), findsOneWidget);
    expect(find.text('A'), findsWidgets);
    await tapPractice(tester, '暂停');
    await tester.drag(
      find.byKey(const ValueKey('bar-1')),
      const Offset(0, -610),
    );
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('继续').hitTestable(), findsOneWidget);
    await tester.tap(find.text('继续').hitTestable());
    await tester.pump();
    expect(resumeMs, 2800);
    await channel.handlePlatformMessage(
      controls.name,
      controls.codec.encodeMethodCall(const MethodCall('position', 2900)),
      null,
    );
    await tester.pump();
    await tapPractice(tester, '停止');
    await tapPractice(tester, '跟弹');
    expect(find.text('练习区间：第 1–2 小节'), findsOneWidget);
    await tapPractice(tester, '节奏');
    await tapPractice(tester, '恢复全曲');
    expect(find.text('练习区间：第 1–2 小节'), findsNothing);
    await tapPractice(tester, '看谱');
    expect(find.text('播放'), findsNothing);
  });

  Future<void> editTap(WidgetTester tester, String label) async {
    await tester.pumpAndSettle();
    final control = find.text(label).first;
    if (control.hitTestable().evaluate().isEmpty) {
      await tester.ensureVisible(control);
      await tester.pumpAndSettle();
    }
    await tester.tap(control);
    await tester.pumpAndSettle();
  }

  testWidgets('写谱可连续关联、调拍和移除，保存本机后可搭配，不能分享本机合奏链接', (tester) async {
    ensembleLibrary();
    await open(tester, size: const Size(320, 710));
    await editTap(tester, '创作');
    await editTap(tester, '自己写谱');
    await tester.enterText(find.byKey(const ValueKey('editor-title')), '离线测试');
    await tester.enterText(find.byKey(const ValueKey('editor-sheet')), '1 -');
    await editTap(tester, '更多信息（合奏谱面、出处、整理者、标签等）');
    await editTap(tester, '添加合奏谱面');
    await tester.enterText(find.byType(TextField).last, '测试');
    await tester.pumpAndSettle();
    await tap(tester, '伴奏测试');
    await tap(tester, '主旋律测试');
    await tap(tester, '完成 · 已选 2');
    await tester.ensureVisible(find.byTooltip('移除《主旋律测试》'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('移除《主旋律测试》'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byTooltip('提前半拍'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('提前半拍'));
    await tester.pumpAndSettle();
    expect(find.text('提前 0.5 拍'), findsOneWidget);
    await editTap(tester, '保存到本机');
    for (var i = 0; i < 60 && find.text('合奏').evaluate().isEmpty; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
    await tester.pumpAndSettle();
    final saved = jsonDecode(
      File('${dir.path}/imports.json').readAsStringSync(),
    );
    expect(saved.single['ensemble'], [
      {'song_id': 'part0002', 'offset_beats': -.5},
    ]);
    await editTap(tester, '合奏');
    expect(find.text('伴奏测试'), findsOneWidget);
    expect(find.text('B · 提前 0.5 拍'), findsOneWidget);
    expect(find.text('含本机谱面，仅本机可用'), findsOneWidget);
    expect(find.text('复制合奏链接'), findsNothing);
  });

  testWidgets('写谱页可直接打开曲谱使用规范，不触发投稿', (tester) async {
    await open(tester, size: const Size(320, 640));
    await editTap(tester, '创作');
    await editTap(tester, '自己写谱');
    final usage = find.textContaining('曲谱使用规范');
    expect(usage, findsOneWidget);
    expect(openedUrl, isNull);
    await tester.ensureVisible(usage);
    await tester.tap(usage);
    await tester.pumpAndSettle();
    expect(openedUrl, '$site/usage#rules');
    expect(find.text('提交审核'), findsOneWidget);
  });

  testWidgets('写谱和歌曲共用标注，保留选区、分拍、休止和未闭合括号', (tester) async {
    await open(tester, size: const Size(320, 720));
    await openLibrarySong(tester, '小星星');
    await editTap(tester, 'ASD');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await editTap(tester, '创作');
    await editTap(tester, '自己写谱');
    await editTap(tester, '填入示例');
    final input = find.byKey(const ValueKey('editor-sheet'));
    final sheet = tester.widget<TextField>(input).controller!;
    expect(sheet.text, startsWith('A A J J'));
    await tester.enterText(input, '1 [s3] - 0 |\n4 5 [67');
    expect(sheet.text, 'A [SD] - 0 |\nF J [KL');
    const selection = TextSelection(baseOffset: 3, extentOffset: 5);
    sheet.selection = selection;
    await editTap(tester, '123');
    expect(sheet.text, '1 [23] - 0 |\n4 5 [67');
    expect(sheet.selection, selection);
    expect(prefs['sheetLetters'], false);
    await editTap(tester, 'ASD');
    await tester.enterText(input, '');
    await editTap(tester, 'L');
    await editTap(tester, 'K');
    expect(sheet.text, 'L K');
    expect(find.text('L'), findsNWidgets(2));
    await editTap(tester, '试听当前谱面');
    expect(previewDuration, 1200);
  });

  testWidgets('投稿提示一次显示，修改后恢复提交，短谱仍可本机保存', (tester) async {
    await open(tester, size: const Size(360, 800));
    await editTap(tester, '创作');
    await editTap(tester, '自己写谱');
    final input = find.byKey(const ValueKey('editor-sheet'));
    final submit = find.widgetWithText(Chunky, '提交审核');
    await tester.enterText(input, '1 0 0 0 0 0 0 0 0 0');
    await tester.pumpAndSettle();
    expect(find.textContaining('再写 9 个音'), findsOneWidget);
    expect(find.textContaining('一个音高'), findsOneWidget);
    expect(find.textContaining('90%'), findsOneWidget);
    expect(tester.widget<Chunky>(submit).onPressed, isNull);
    expect(
      tester.widget<Chunky>(find.widgetWithText(Chunky, '保存到本机')).onPressed,
      isNotNull,
    );
    await tester.enterText(input, '[12345] [54321]');
    await tester.pumpAndSettle();
    expect(tester.widget<Chunky>(submit).onPressed, isNotNull);
    expect(find.textContaining('再写'), findsNothing);
  });

  testWidgets('地砖超速禁投稿，减速恢复，蓝图码可逐项增删', (tester) async {
    await open(tester, size: const Size(400, 1600));
    for (final label in ['创作', '自己写谱', '音乐地砖']) {
      await editTap(tester, label);
    }
    await tester.enterText(
      find.byKey(const ValueKey('editor-sheet')),
      '(15) (15) (15) (15) (15)',
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('再加 1 处'), findsOneWidget);
    await tester.enterText(
      find.byKey(const ValueKey('editor-sheet')),
      '1 2 | [1234]',
    );
    await tester.enterText(find.byKey(const ValueKey('editor-bpm')), '209');
    await tester.pumpAndSettle();
    expect(find.textContaining('第 2 小节附近音符太密'), findsOneWidget);
    final submit = find.widgetWithText(Chunky, '提交审核');
    expect(tester.widget<Chunky>(submit).onPressed, isNull);
    await tester.enterText(find.byKey(const ValueKey('editor-bpm')), '208');
    await tester.pumpAndSettle();
    expect(tester.widget<Chunky>(submit).onPressed, isNotNull);
    await editTap(tester, '添加蓝图码');
    expect(find.byTooltip('删除蓝图码'), findsNWidgets(2));
    await tester.tap(find.byTooltip('删除蓝图码').first);
    await tester.pumpAndSettle();
    expect(find.byTooltip('删除蓝图码'), findsNothing);
    await tester.enterText(find.byType(TextField).first, '测试');
    final code = find.byKey(const ValueKey('blueprint-0'));
    await tester.enterText(code, 'A B');
    await editTap(tester, '保存到本机');
    expect(find.textContaining('蓝图码不能包含空格'), findsOneWidget);
    await tester.enterText(code, 'A');
    await editTap(tester, '更多信息（出处、整理者、主页链接、标签，均可选）');
    await tester.enterText(
      find.byKey(const ValueKey('editor-author_url')),
      'https://example.com',
    );
    await editTap(tester, '保存到本机');
    expect(find.textContaining('请同时填写作者名字'), findsOneWidget);
  });

  testWidgets('地砖写谱在分拍内连续录入双音，允许退格重选高音', (tester) async {
    await open(tester, size: const Size(360, 780));
    for (final label in [
      '创作',
      '自己写谱',
      '音乐地砖',
      '[ ] 半拍分组',
      '( ) 双音',
      '1',
      '5',
      '( ) 双音',
      '3',
      '6',
      '⌫ 退格',
      '1̇',
      '退出半拍 ]',
    ]) {
      await editTap(tester, label);
    }
    expect(calls.where((c) => c == 'tapTiles'), hasLength(5));
    expect(previewDuration, 680);
    expect(
      tester
          .widget<TextField>(find.byKey(const ValueKey('editor-sheet')))
          .controller!
          .text,
      "[(15)(31')] ",
    );
    expect(find.textContaining('4 块地砖'), findsOneWidget);
    await tester.ensureVisible(find.byTooltip('试听'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('试听'));
    await tester.pumpAndSettle();
    expect(previewDuration, 3 * 208 + 100);
  });

  testWidgets('吉他写谱与试听使用和弦键，分拍时键盘位置固定', (tester) async {
    await open(tester, size: const Size(360, 780));
    await editTap(tester, '创作');
    await editTap(tester, '自己写谱');
    await editTap(tester, '吉他');
    expect(find.text('123'), findsOneWidget);
    await tester.ensureVisible(find.text('A C'));
    final top = tester.getTopLeft(find.text('S Dm')).dy;
    await editTap(tester, 'A C');
    expect(previewDuration, 2800);
    await editTap(tester, '[ ] 半拍分组');
    expect(tester.getTopLeft(find.text('S Dm')).dy, top);
    await editTap(tester, 'S Dm');
    await editTap(tester, 'L G7');
    await editTap(tester, '退出半拍 ]');
    await editTap(tester, 'ASD');
    expect(find.text('A [SL] '), findsOneWidget);
    await editTap(tester, '123');
    expect(find.text('1 [27] '), findsOneWidget);
    expect(find.text('G7'), findsOneWidget);
    await editTap(tester, '试听当前谱面');
    expect(previewDuration, 1200);
  });

  testWidgets('写谱页试听后回到编辑区，保留输入和数字键', (tester) async {
    await open(tester);
    await editTap(tester, '创作');
    await editTap(tester, '自己写谱');
    await editTap(tester, '填入示例');
    expect(find.textContaining('1 1 5 5'), findsOneWidget);
    expect(find.text('填入示例').hitTestable(), findsNothing);
    await tester.enterText(find.byKey(const ValueKey('editor-sheet')), '');
    await tester.pumpAndSettle();
    await editTap(tester, '1');
    await editTap(tester, '2');
    await editTap(tester, '3');
    expect(find.text('1 2 3'), findsOneWidget);
    await editTap(tester, '试听当前谱面');
    expect(find.byType(BottomSheet), findsNothing);
    expect(calls.last, 'preview');
    await channel.handlePlatformMessage(
      controls.name,
      controls.codec.encodeMethodCall(const MethodCall('position', 0)),
      (_) {},
    );
    await tester.pumpAndSettle();
    await editTap(tester, '停止试听');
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
    ('zh-TW', '自動演奏', '自動演奏指南', '無障礙設定', '停權'),
    ('en', 'Auto-play', 'Auto-play guide', 'Accessibility', 'account ban'),
    ('ja', '自動演奏', '自動演奏ガイド', 'ユーザー補助', 'アカウントが停止'),
  ]) {
    testWidgets('窄屏 $language 先展示风险，再展示无障碍设置', (tester) async {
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
      expect(find.byTooltip(guide).hitTestable(), findsOneWidget);
    });
  }

  testWidgets('演奏图解每次只展开一个主题，主动点击才打开系统设置', (tester) async {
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
    await tester.ensureVisible(find.text('开启无障碍服务'));
    await tap(tester, '开启无障碍服务');
    final action = find.byType(FilledButton);
    await tester.ensureVisible(action);
    await tester.pumpAndSettle();
    await tester.tap(action);
    await tester.pumpAndSettle();
    expect(calls.last, 'settings');
    expect(find.text('无障碍设置'), findsOneWidget);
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
    expect(find.text('跟弹'), findsOneWidget);
    expect(find.text('节奏'), findsOneWidget);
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

  testWidgets('安卓跟弹横屏七键按 Web 等距铺开，按下即判定，换指后旧手指松开不停音', (tester) async {
    final file = File('${dir.path}/builtin.json');
    final data = jsonDecode(file.readAsStringSync());
    final song = data['data']['songs'][0];
    song['sheet'] = '1 2';
    file.writeAsStringSync(jsonEncode(data));
    link = song['id'];
    await open(tester, size: const Size(360, 800));
    final orientations = <dynamic>[];
    channel.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'SystemChrome.setPreferredOrientations') {
        orientations.add(call.arguments);
      }
      return null;
    });
    addTearDown(
      () => channel.setMockMethodCallHandler(SystemChannels.platform, null),
    );
    await tap(tester, '节奏');
    await tapPractice(tester, '跟弹');
    expect(orientations, isEmpty);
    expect(find.text('试听'), findsOneWidget);
    Offset key(int i) =>
        tester.getCenter(find.byKey(ValueKey('practice-key-$i')));
    await tester.tapAt(key(0));
    await tester.pump();
    expect(find.textContaining('1 / 2'), findsOneWidget);
    final fade = find
        .ancestor(
          of: find.byKey(const ValueKey('practice-key-0')),
          matching: find.byType(FadeTransition),
        )
        .first;
    double opacity() => tester.widget<FadeTransition>(fade).opacity.value;
    await tester.pump(const Duration(milliseconds: 250));
    await tester.tap(find.text('横屏练'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 55));
    expect(opacity(), inExclusiveRange(0, 1));
    expect(orientations, isEmpty);
    await tester.pump(const Duration(milliseconds: 60));
    expect(opacity(), 0);
    expect(orientations.single, [
      'DeviceOrientation.landscapeLeft',
      'DeviceOrientation.landscapeRight',
    ]);
    tester.view.physicalSize = const Size(800, 360);
    await tester.pump(const Duration(milliseconds: 90));
    tester.view.physicalSize = const Size(801, 360);
    await tester.pump(const Duration(milliseconds: 90));
    expect(opacity(), 0);
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 75));
    expect(opacity(), inExclusiveRange(0, 1));
    await tester.pump(const Duration(milliseconds: 380));
    expect(opacity(), 1);
    expect(find.textContaining('1/2'), findsOneWidget);
    await tapPractice(tester, '重来');
    final distance = key(1).dx - key(0).dx;
    expect(distance, greaterThan(100));
    for (var i = 0; i < 7; i++) {
      expect(key(i).dx, closeTo(400.5 + (i - 3) * distance, .01));
      expect(key(i).dy, closeTo(314, .01));
    }
    await tester.tapAt(key(1));
    await tester.pump();
    expect(find.textContaining('0/2'), findsOneWidget);
    expect(find.textContaining('错 1'), findsOneWidget);
    final a = await tester.startGesture(key(0));
    await tester.pump();
    expect(find.textContaining('1/2'), findsOneWidget);
    final b = await tester.startGesture(key(1));
    await a.up();
    await tester.pump();
    expect(calls.last, 'pressKey');
    expect(find.textContaining('2/2'), findsOneWidget);
    await b.up();
    await tester.pump();
    expect(calls.last, 'liftKey');
    final bursts = find.descendant(
      of: find.byKey(const ValueKey('practice-key-1')),
      matching: find.byIcon(Icons.music_note_rounded),
    );
    expect(bursts, findsNWidgets(2));
    await tester.pump(const Duration(milliseconds: 710));
    await tester.pump();
    expect(bursts, findsNothing);
    await tester.binding.handlePopRoute();
    await tester.pump(const Duration(milliseconds: 380));
    tester.view.physicalSize = const Size(800, 360);
    await tester.pump(const Duration(milliseconds: 220));
    expect(opacity(), 0);
    await finishRotation(tester, const Size(360, 800));
    expect(orientations.last, isEmpty);
    expect(find.textContaining('2 / 2'), findsOneWidget);
    expect(find.text('按错'), findsOneWidget);
    expect(find.text('弹完啦，再来一遍会更熟练～'), findsOneWidget);
    expect(calls.where((c) => c == 'openPractice'), hasLength(1));
    expect(calls, isNot(contains('closePractice')));
    await tap(tester, '试听');
    expect(calls, isNot(contains('closePractice')));
    expect(find.text('播放'), findsOneWidget);
    await tap(tester, '看谱');
    expect(calls, contains('closePractice'));
  });

  testWidgets('安卓吉他节奏切换全屏保留速度，切后台停止练习', (tester) async {
    final file = File('${dir.path}/builtin.json');
    final data = jsonDecode(file.readAsStringSync());
    final song = data['data']['songs'][0];
    song['instrument'] = 'guitar';
    song['sheet'] = '1 2 3 4';
    file.writeAsStringSync(jsonEncode(data));
    link = song['id'];
    await open(tester, size: const Size(320, 640));
    await tapPractice(tester, '看谱');
    await tap(tester, '节奏');
    await tapPractice(tester, '0.5x');
    final tempo = "${(song['bpm'] * .5).round()} BPM";
    expect(find.text(tempo), findsOneWidget);
    await tester.ensureVisible(find.text('横屏练'));
    await tester.pump();
    await tester.tap(find.text('横屏练'));
    await tester.pumpAndSettle();
    await finishRotation(tester, const Size(640, 320));
    expect(find.text('G7'), findsWidgets);
    final beforeSheet = calls.length;
    await tap(tester, '看谱');
    expect(find.byKey(const ValueKey('practice-key-0')), findsNothing);
    await tap(tester, '试听');
    expect(calls.skip(beforeSheet), isNot(contains('closePractice')));
    expect(calls.skip(beforeSheet), isNot(contains('openPractice')));
    await tap(tester, '原速');
    expect(find.byType(Slider), findsNothing);
    await tap(tester, '0.5x');
    await tap(tester, '节奏');
    expect(find.byTooltip('退出全屏'), findsOneWidget);
    expect(find.text(tempo), findsNothing);
    await tapPractice(tester, '开始');
    expect(find.text('停止'), findsOneWidget);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    await tester.pump();
    expect(find.text('开始'), findsOneWidget);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('退出全屏'));
    await tester.pumpAndSettle();
    await finishRotation(tester, const Size(320, 640));
    expect(find.text(tempo), findsOneWidget);
    expect(find.text('开始'), findsOneWidget);
    await tapPractice(tester, '看谱');
    expect(find.text('横屏练'), findsOneWidget);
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
    await tap(tester, '转成音乐地砖');
    expect(find.textContaining('由竖笛谱转换'), findsOneWidget);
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
    final save = tester.widget<TextButton>(
      find.widgetWithText(TextButton, '保存'),
    );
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
    final stick = await tester.startGesture(
      tester.getCenter(find.bySemanticsLabel('移动摇杆')),
    );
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
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 120));
    tester.view.physicalSize = const Size(800, 360);
    await tester.pump(const Duration(milliseconds: 120));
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
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 120));
    tester.view.physicalSize = const Size(360, 800);
    await tester.pump(const Duration(milliseconds: 120));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('试听'));
    await tester.pumpAndSettle();
    expect(previewDuration, 8 * 208 + 100);
    await tap(tester, '曲谱');
    expect(find.text("1̇"), findsOneWidget);
    expect(find.text('CN-A'), findsOneWidget);
    expect(find.text('CN-B'), findsOneWidget);
    expect(calls, isNot(contains('enable')));
  });

  testWidgets('导入 JSON 先预览，保存后打开详情，返回创作页可再编辑', (tester) async {
    await open(tester);
    await tap(tester, '创作');
    await tap(tester, 'AI 导入');
    await tap(tester, '音乐地砖');
    expect(find.textContaining("blueprint_codes"), findsOneWidget);
    await tap(tester, '吉他');
    expect(find.textContaining('7=G7'), findsOneWidget);
    final input = find.byKey(const ValueKey('import-json'));
    await tester.enterText(
      input,
      '{"title":"Draft","sheet":"1","bpm":90,"author_url":"https://example.com"}',
    );
    await tester.ensureVisible(find.text('导入并预览'));
    await tester.pumpAndSettle();
    await tap(tester, '导入并预览');
    expect(find.textContaining('请同时填写作者名'), findsOneWidget);
    expect(File('${dir.path}/imports.json').existsSync(), isFalse);
    await tester.enterText(
      input,
      '{"title":"PrivateDemo","instrument":"guitar","bpm":90,"difficulty":2,"sheet":"1 - 3 [04] | 5 0 4 2"}',
    );
    await tester.ensureVisible(find.text('导入并预览'));
    await tester.pumpAndSettle();
    await tap(tester, '导入并预览');
    expect(find.text('PrivateDemo'), findsOneWidget);
    expect(File('${dir.path}/imports.json').existsSync(), isFalse);
    await tester.ensureVisible(find.byTooltip('★★'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('★★'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('保存到本机'));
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
    expect(find.text('试听'), findsOneWidget);
    await editTap(tester, '编辑与投稿');
    await tester.enterText(
      find.byKey(const ValueKey('editor-title')),
      'RenameDemo',
    );
    await editTap(tester, '保存到本机');
    for (var i = 0; i < 60 && calls.where((c) => c == 'view').length < 2; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 10)),
      );
      await tester.pump();
    }
    await tester.pumpAndSettle();
    expect(find.text('RenameDemo'), findsOneWidget);
    expect(find.text('试听'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('本机谱面 · 1 首'), findsOneWidget);
    await editTap(tester, '编辑与投稿');
    expect(find.text('S Dm'), findsOneWidget);
    await editTap(tester, 'ASD');
    expect(find.text('A - D [0F] | J 0 F S'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await editTap(tester, '编辑与投稿');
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

  for (final (code, name, badges) in [
    (3, '已读版本不再提醒', findsNothing),
    (4, '更高版本重新显示红点', findsNWidgets(2)),
  ]) {
    testWidgets(name, (tester) async {
      File('${dir.path}/seen-version.json').writeAsStringSync('3');
      cacheRelease(code);
      await open(tester);
      await tap(tester, '我的');
      expect(dots, badges);
      expect(find.text('发现新版本 v0.$code.0'), findsOneWidget);
    });
  }

  testWidgets('设置只在点击导出后打开日志保存窗口', (tester) async {
    await open(tester);
    await tap(tester, '我的');
    await tester.tap(find.byIcon(Icons.settings_outlined));
    await tester.pumpAndSettle();
    expect(logs.first, startsWith('app.start version=0.2.0+2 os=android'));
    expect(
      logs,
      contains('accessibility.status connected=true floating=false'),
    );
    expect(calls, isNot(contains('saveDiagnostics')));
    await tester.ensureVisible(find.text('导出诊断日志'));
    await tap(tester, '导出诊断日志');
    expect(calls.where((c) => c == 'saveDiagnostics'), hasLength(1));
    expect(find.text('诊断日志已保存'), findsOneWidget);
  });

  testWidgets('设置为独立页面，关闭指南后仍在设置，返回时保留曲库搜索', (tester) async {
    await open(tester);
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

  testWidgets('手动选择繁体中文后保存偏好并更新设置页', (tester) async {
    await open(tester);
    await tap(tester, '我的');
    await tester.tap(find.byIcon(Icons.settings_outlined));
    await tester.pumpAndSettle();
    await tap(tester, '语言');
    await tap(tester, '繁體中文');
    expect(prefs['language'], 'zh-TW');
    expect(find.text('設定'), findsOneWidget);
    expect(find.text('語言'), findsOneWidget);
    expect(find.text('繁體中文'), findsOneWidget);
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
    expect(logs.last, 'accessibility.status connected=false floating=false');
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
    await openLibrarySong(tester, '小星星');
    expect(find.text('Listen'), findsOneWidget);
    await tap(tester, 'Sheet');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await tap(tester, 'Create');
    await tap(tester, 'Write a score');
    await editTap(tester, '1');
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
    await tapPractice(tester, '楽譜');
    expect(calls, isNot(contains('settings')));
    expect(calls, isNot(contains('enable')));
  });
}
