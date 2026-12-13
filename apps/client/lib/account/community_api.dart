part of '../main.dart';

class CommunityApi {
  CommunityApi(this.language, this.changed, {this.origin = apiOrigin});
  final String Function() language;
  final VoidCallback changed;
  final String origin;
  Map<String, dynamic>? _session;
  String? get username => _session?['name'];
  String? get userId => _session?['id'];
  String get locale => language() == 'zh' ? 'zh-CN' : language();
  Future<List<dynamic>>? _items;
  DateTime? _expires;

  Future<void> restore() async {
    final raw = await controls.invokeMethod<String>('readSession');
    if (raw == null) return;
    _session = jsonDecode(raw);
    if (_session!['until'] <= DateTime.now().millisecondsSinceEpoch) {
      await clear();
    }
  }

  void invalidate() {
    _items = null;
    _expires = null;
  }

  Future<void> clear() async {
    invalidate();
    _session = null;
    await controls.invokeMethod<void>('writeSession', null);
    changed();
  }

  Future<Map<String, dynamic>> request(
    String method,
    String path, [
    Map<String, dynamic>? body,
  ]) async {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 8);
    final session = _session;
    try {
      final req = await client.openUrl(
        method,
        Uri.parse('$origin/api/v1/$path'),
      );
      req.followRedirects = false;
      req.headers.set('Accept-Language', locale);
      if (session != null) {
        req.cookies.add(Cookie('bugu_session', session['token']));
      }
      if (body != null) {
        req.headers.contentType = ContentType.json;
        req.add(utf8.encode(jsonEncode(body)));
      }
      final response = await req.close().timeout(const Duration(seconds: 16));
      final result = jsonDecode(
        await response
            .transform(utf8.decoder)
            .join()
            .timeout(const Duration(seconds: 16)),
      ) as Map<String, dynamic>;
      if (response.statusCode == 401 &&
          session != null &&
          session == _session) {
        await clear();
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw HttpException(result['error']);
      }
      if (path == 'auth/login' || path == 'auth/register') {
        final cookie = response.cookies.firstWhere(
          (c) => c.name == 'bugu_session',
        );
        final user = result['user'];
        final saved = {
          'token': cookie.value,
          'id': user['id'],
          'name': user['username'],
          'until': DateTime.now()
              .add(Duration(seconds: cookie.maxAge!))
              .millisecondsSinceEpoch,
        };
        await controls.invokeMethod<void>('writeSession', jsonEncode(saved));
        invalidate();
        _session = saved;
        changed();
      }
      if (path == 'auth/logout') await clear();
      if (path.startsWith('my/songs') && method != 'GET') invalidate();
      return result;
    } finally {
      client.close(force: true);
    }
  }

  Future<List<dynamic>> mine({bool refresh = false}) {
    if (_items != null &&
        (_expires == null || !refresh && DateTime.now().isBefore(_expires!))) {
      return _items!;
    }
    _expires = null;
    final id = userId;
    return _items = request('GET', 'my/songs')
        .then<List<dynamic>>((data) {
          if (userId != id) return [];
          _expires = DateTime.now().add(const Duration(minutes: 5));
          return data['items'] as List;
        })
        .catchError((Object error) {
          if (userId == id) invalidate();
          throw error;
        });
  }
}

extension _Community on _RecorderPageState {
  String apiError(Object e) => e is HttpException
      ? e.message
      : t(
          '请求失败，请检查网络后重试',
          'Request failed. Check your connection.',
          '通信に失敗しました。再試行してください。',
        );
  Future<bool> login() async {
    if (api.username != null) return true;
    return await page<bool>(_AuthPage(this)) == true;
  }

  Future<String?> verification() async {
    if (kDebugMode) return '';
    return page<String>(_Verification(this));
  }
}
