import 'dart:convert';
import 'dart:io';

import 'package:bugu_tunes/main.dart';
import 'package:bugu_tunes/diagnostics.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  // 本文件使用环回 HTTP 测试服务，移除 widget binding 自带的 400 响应模拟。
  final previous = HttpOverrides.current;
  setUpAll(() {
    HttpOverrides.global = null;
  });
  tearDownAll(() {
    HttpOverrides.global = previous;
  });
  final channel =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  late HttpServer server;
  late CommunityApi api;
  String? session;
  late List<String> calls;
  bool expired = false;
  setUp(() async {
    calls = [];
    session = null;
    expired = false;
    channel.setMockMethodCallHandler(controls, (call) async {
      switch (call.method) {
        case 'readSession':
          return session;
        case 'writeSession':
          session = call.arguments;
          return null;
        default:
          throw MissingPluginException();
      }
    });
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    api = CommunityApi(
      () => 'zh',
      () {},
      origin: 'http://127.0.0.1:${server.port}',
    );
    server.listen((req) async {
      calls.add('${req.method} ${req.uri.path}');
      expect(req.headers.value('accept-language'), 'zh-CN');
      final body = await req.cast<List<int>>().transform(utf8.decoder).join();
      final response = req.response;
      if (req.uri.path == '/api/v1/auth/login') {
        final name = jsonDecode(body)['username'];
        response.cookies.add(
          Cookie('bugu_session', name)
            ..maxAge = 3600
            ..httpOnly = true,
        );
        response.write(
          jsonEncode({
            'user': {'username': name, 'id': name},
          }),
        );
      } else if (expired) {
        response.statusCode = 401;
        response.write('{"error":"expired"}');
      } else if (req.method == 'GET') {
        final id = req.cookies.single.value;
        response.write(
          jsonEncode({
            'items': [id],
          }),
        );
      } else {
        response.write('{}');
      }
      await response.close();
    });
  });
  tearDown(() async {
    channel.setMockMethodCallHandler(controls, null);
    await server.close(force: true);
  });
  test('会话重启不请求 me，投稿合并请求、写入失效，换账号不串缓存', () async {
    await api.request('POST', 'auth/login', {
      'username': 'A',
      'password': 'example',
    });
    expect(session, isNot(contains('example')));
    final restored = CommunityApi(() => 'zh', () {}, origin: api.origin);
    await restored.restore();
    expect(restored.username, 'A');
    await Future.wait([restored.mine(), restored.mine()]);
    expect(await restored.mine(), ['A']);
    expect(calls, ['POST /api/v1/auth/login', 'GET /api/v3/my/songs']);
    await restored.request('POST', 'my/songs', {});
    expect(await restored.mine(), ['A']);
    expect(calls.length, 4);
    await restored.request('POST', 'auth/logout');
    expect(session, isNull);
    await restored.request('POST', 'auth/login', {'username': 'B'});
    expect(await restored.mine(), ['B']);
  });
  test('反馈已读和处理后下次打开投稿刷新状态', () async {
    await api.request('POST', 'auth/login', {'username': 'author'});
    await api.mine();
    for (final status in ['read', 'resolved']) {
      await api.request('PATCH', 'my/song-reports/7', {'status': status});
      await api.mine();
    }
    expect(calls, [
      'POST /api/v1/auth/login',
      'GET /api/v3/my/songs',
      'PATCH /api/v1/my/song-reports/7',
      'GET /api/v3/my/songs',
      'PATCH /api/v1/my/song-reports/7',
      'GET /api/v3/my/songs',
    ]);
  });
  test('删除投稿使用独立接口，成功后下次进入重新获取个人列表', () async {
    await api.request('POST', 'auth/login', {'username': 'A'});
    await api.mine();
    await api.request('DELETE', 'my/songs/abc/record');
    await api.mine();
    await api.mine();
    expect(calls, [
      'POST /api/v1/auth/login',
      'GET /api/v3/my/songs',
      'DELETE /api/v3/my/songs/abc/record',
      'GET /api/v3/my/songs',
    ]);
  });
  test('请求诊断不包含凭据、响应内容或谱面 ID', () async {
    final logs = <String>[];
    diagnostic = logs.add;
    addTearDown(() => diagnostic = null);
    await api.request('POST', 'auth/login', {
      'username': 'secret_user',
      'password': 'secret_password',
      'turnstile_token': 'secret_token',
    });
    expired = true;
    await expectLater(api.request('PUT', 'my/songs/secret_id', {
      'song': {'sheet': 'secret_sheet'},
    }), throwsA(isA<HttpException>()));
    expect(logs.first, startsWith('http POST auth/login status=200 ms='));
    expect(logs.last, startsWith('http PUT my/songs status=401 ms='));
    expect(logs.join(), isNot(contains('secret')));
    expect(logs.join(), isNot(contains('expired')));
  });
  test('服务端返回 401 后清除会话和个人缓存', () async {
    await api.request('POST', 'auth/login', {'username': 'C'});
    await api.mine();
    expired = true;
    await expectLater(api.mine(refresh: true), throwsA(isA<HttpException>()));
    expect(api.username, isNull);
    expect(session, isNull);
  });
}
