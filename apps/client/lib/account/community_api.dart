part of '../main.dart';

class CommunityApi {
  CommunityApi(
    this.language,
    this.changed, {
    this.origin = apiOrigin,
    this.clientVersion,
  });
  final String Function() language;
  final VoidCallback changed;
  final String origin;
  final String? clientVersion;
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
    final endpoint = path.startsWith('my/songs')
        ? 'my/songs'
        : path.split('?').first;
    final log = RequestLog('$method $endpoint');
    try {
      final req = await client.openUrl(
        method,
        Uri.parse(
          "$origin/api/${path.startsWith('my/songs') ? 'v3' : 'v1'}/$path",
        ),
      );
      req.followRedirects = false;
      req.headers.set('Accept-Language', locale);
      req.headers.set(
        'X-Client-Platform',
        defaultTargetPlatform.name.toLowerCase(),
      );
      if (clientVersion != null && clientVersion!.trim().isNotEmpty) {
        req.headers.set('X-Client-Version', clientVersion!.trim());
      }
      if (session != null) {
        req.cookies.add(Cookie('bugu_session', session['token']));
      }
      if (body != null) {
        req.headers.contentType = ContentType.json;
        req.add(utf8.encode(jsonEncode(body)));
      }
      final response = await req.close().timeout(const Duration(seconds: 16));
      log.status = response.statusCode;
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
      if (path == 'auth/username' && method == 'PATCH' && _session != null) {
        final user = result['user'];
        final updated = {..._session!, 'name': user['username']};
        await controls.invokeMethod<void>('writeSession', jsonEncode(updated));
        invalidate();
        _session = updated;
        changed();
      }
      if (path == 'auth/logout') await clear();
      if (method != 'GET' &&
          (path.startsWith('my/songs') || path.startsWith('my/song-reports/'))) {
        invalidate();
      }
      log.finish();
      return result;
    } catch (error, stack) {
      log.finish(error, stack);
      rethrow;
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
  Map<String, String> get reportReasons => {
    'melody': t(
      '旋律与原曲不符',
      '旋律與原曲不符',
      'Melody differs from the original',
      '原曲とメロディが違う',
    ),
    'rhythm': t('节奏或音符错误', '節奏或音符錯誤', 'Wrong rhythm or notes', 'リズムや音の間違い'),
    'short': t('内容过短或不完整', '內容過短或不完整', 'Too short or incomplete', '短すぎる・未完成'),
    'invalid': t(
      '乱码、无意义谱面',
      '亂碼、無意義譜面',
      'Garbled or meaningless score',
      '文字化け・意味不明な楽譜',
    ),
    'other': t('其他问题', '其他問題', 'Other', 'その他'),
  };

  String apiError(Object e) => e is HttpException
      ? e.message
      : t(
          '请求失败，请检查网络后重试',
          '請求失敗，請檢查網路後重試',
          'Request failed. Check your connection.',
          '通信に失敗しました。再試行してください。',
        );
  Future<bool> login() async {
    if (api.username != null) return true;
    return await showDialog<bool>(
          context: context,
          builder: (_) => _AuthDialog(this),
        ) ==
        true;
  }

  Future<String?> verification() async {
    if (kDebugMode) return '';
    if (isWindowsPlatform) {
      final uri = '$webOrigin/client/turnstile?lang=${api.locale}';
      try {
        return await controls.invokeMethod<String>('turnstile', {
          'url': uri,
          'title': t('人机验证', '人機驗證', 'Verification', '認証'),
        });
      } on PlatformException catch (error, stack) {
        diagnostic?.call(
          'verification.failed ${diagnosticError(error, stack)}',
        );
        notice(
          t(
            '人机验证无法加载，请确认系统已安装 Microsoft Edge WebView2 运行时',
            '人機驗證無法載入，請確認系統已安裝 Microsoft Edge WebView2 執行階段',
            'Verification failed to load. Please ensure Microsoft Edge WebView2 Runtime is installed.',
            '認証を読み込めませんでした。Microsoft Edge WebView2 Runtime が必要です。',
          ),
        );
        return null;
      }
    }
    return page<String>(_Verification(this));
  }
}
