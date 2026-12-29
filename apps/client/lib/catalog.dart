import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';

import 'announcement/announcement.dart';
import 'songs.dart';
import 'diagnostics.dart';

const site = 'https://bugu-tunes.yixiaojiu.top';
const webOrigin = kDebugMode ? 'http://localhost:3721' : site;
const apiOrigin = kDebugMode ? 'http://localhost:8787' : site;

enum Feed {
  builtin('/api/v3/builtin-songs', Duration(minutes: 15)),
  community('/api/v3/songs', Duration(seconds: 60)),
  version('/client/version.json', Duration(hours: 24)),
  integrations('/client/integrations.json', Duration(minutes: 15)),
  announcements('/announcements.json', Duration(minutes: 15));

  const Feed(this.path, this.ttl);
  final String path;
  final Duration ttl;
}

class SongIntegration {
  final String name;
  final Uri homepage;
  final String? icon;
  final List<String> instruments;
  final Map<String, dynamic> targets;

  SongIntegration(Map<String, dynamic> data)
    : name = data['name'] as String,
      homepage = Uri.parse(data['homepage'] as String),
      icon = data['icon'] as String?,
      instruments = (data['instruments'] as List).cast<String>(),
      targets = data['targets'] as Map<String, dynamic> {
    final id = data['id'] as String;
    if (!RegExp(r'^[a-z][a-z0-9-]{1,31}$').hasMatch(id) ||
        homepage.scheme != 'https' ||
        homepage.host.isEmpty ||
        homepage.userInfo.isNotEmpty ||
        (icon != null && Uri.parse(icon!).scheme != 'https')) {
      throw const FormatException('integrations.json');
    }
    for (final entry in targets.entries) {
      if (entry.key != 'web' && entry.value == 'bugu-$id://import') continue;
      final url = Uri.parse(entry.value as String);
      if (url.scheme != 'https' ||
          url.origin != homepage.origin ||
          url.userInfo.isNotEmpty ||
          url.hasQuery ||
          url.hasFragment) {
        throw const FormatException('integration target');
      }
    }
  }

  Map<String, Uri> linksFor(Song song) {
    if (song.local || !instruments.contains(song.instrument.id)) {
      return const {};
    }
    return {
      for (final platform in [defaultTargetPlatform.name, 'web'])
        if (targets[platform] case final String target)
          platform: Uri.parse(target).replace(
            queryParameters: {'from': 'bugu-tunes', 'song_id': song.id},
          ),
    };
  }
}

class ClientRelease {
  final int code, size;
  final DateTime publishedAt;
  final String version, notes, sha256;
  final List<({String name, String url, String? password})> sources;
  ClientRelease(Map<String, dynamic> data)
    : code = data['versionCode'] as int,
      version = data['versionName'] as String,
      size = data['size'] as int,
      publishedAt = DateTime.parse(data['publishedAt'] as String),
      notes = data['notes'] as String,
      sha256 = data['sha256'] as String,
      sources = [
        for (final s in data['sources'] as List)
          (
            name: s['name'] as String,
            url: s['url'] as String,
            password: s['password'] as String?,
          ),
      ] {
    if (code < 1 ||
        size < 1 ||
        !publishedAt.isUtc ||
        version.trim().isEmpty ||
        !RegExp(r'^[a-f0-9]{64}$').hasMatch(sha256) ||
        sources.isEmpty) {
      throw const FormatException('version.json');
    }
    for (final s in sources) {
      final uri = Uri.parse(s.url);
      if (s.name.trim().isEmpty ||
          s.password?.trim().isEmpty == true ||
          uri.scheme != 'https' ||
          uri.host.isEmpty ||
          uri.userInfo.isNotEmpty) {
        throw const FormatException('sources');
      }
    }
  }
}

Future<void> saveJson(File file, Object value) async {
  final tmp = File('${file.path}.tmp');
  await tmp.writeAsString(jsonEncode(value), flush: true);
  await tmp.rename(file.path);
}

// 曲库、版本清单和公告各自按 ETag 更新，一处失败不覆盖其他数据。
class Catalog {
  Catalog(
    this.dir, {
    this.origin = webOrigin,
    this.api = apiOrigin,
    this.localDir,
    this.clientVersion,
  });
  final Directory dir;
  final String? localDir;
  final String origin, api;
  final String? clientVersion;
  final _cache = <Feed, Map<String, dynamic>>{};
  final _pending = <Feed, Future<bool>>{};
  final _attempt = <Feed, DateTime>{};
  final errors = <Feed>{};
  List<Song> builtIn = [], community = [];
  List<Map<String, dynamic>> ensemblePicks = [];
  List<Map<String, dynamic>> imports = [];
  ClientRelease? release;
  List<SongIntegration> integrations = [];
  List<Announcement> announcements = [];
  final readAnnouncements = <String>{};
  File get _readFile => File('${dir.path}/read-announcements.json');
  int? seenVersion;
  File get _seen => File('${dir.path}/seen-version.json');
  File get panel => File('${dir.path}/panel.json');
  File get local => File('${localDir ?? dir.path}/imports.json');
  File _file(Feed feed) => File('${dir.path}/${feed.name}.json');
  List<Song> get songs =>
      mergeSongs(builtIn, community, imports.map(Song.new).toList());

  bool get complete =>
      _cache.containsKey(Feed.builtin) && _cache.containsKey(Feed.community);
  Future<void> load() async {
    try {
      await _load();
      diagnostic?.call(
        'cache.loaded builtin=${builtIn.length} community=${community.length} local=${imports.length}',
      );
    } catch (error, stack) {
      diagnostic?.call('cache.read ${diagnosticError(error, stack)}');
      rethrow;
    }
  }

  Future<void> _load() async {
    if (await _readFile.exists()) {
      readAnnouncements.addAll(
        (jsonDecode(await _readFile.readAsString()) as List).cast<String>(),
      );
    }
    if (await _seen.exists()) {
      seenVersion = jsonDecode(await _seen.readAsString()) as int;
    }
    if (await local.exists()) {
      imports = (jsonDecode(await local.readAsString()) as List)
          .cast<Map<String, dynamic>>()
          .toList();
    }
    for (final feed in Feed.values) {
      final file = _file(feed);
      if (!await file.exists()) continue;
      final saved =
          jsonDecode(await file.readAsString()) as Map<String, dynamic>;
      _apply(feed, saved['data']);
      // 旧版曲目仍可离线查看，换地址后不能拿旧地址的 ETag 或有效期跳过首次同步。
      if (feed == Feed.version || saved['path'] == feed.path) {
        _cache[feed] = saved;
      }
    }
  }

  Future<void> markReleaseSeen(int code) {
    seenVersion = code;
    return saveJson(_seen, code);
  }

  Future<void> _readWrite = Future.value();
  Future<void> markAnnouncementRead(String id) {
    if (readAnnouncements.add(id)) {
      _readWrite = _readWrite.then(
        (_) => saveJson(_readFile, readAnnouncements.toList()),
      );
    }
    return _readWrite;
  }

  void _apply(Feed feed, Object payload) {
    if (feed == Feed.integrations) {
      integrations = (payload as List)
          .cast<Map<String, dynamic>>()
          .map(SongIntegration.new)
          .toList();
      return;
    }
    if (feed == Feed.announcements) {
      announcements =
          (payload as List)
              .cast<Map<String, dynamic>>()
              .map(Announcement.new)
              .toList()
            ..sort((a, b) => b.publishedAt.compareTo(a.publishedAt));
      return;
    }
    final data = payload as Map<String, dynamic>;
    if (feed == Feed.version) {
      final platform = defaultTargetPlatform.name.toLowerCase();
      final entry = data[platform];
      release = entry == null ? null : ClientRelease(entry);
      return;
    }
    final items = readSongs(data);
    if (feed == Feed.builtin && items.isEmpty) {
      throw const FormatException('Empty catalog');
    }
    mergeSongs(items, feed == Feed.builtin ? community : builtIn, const []);
    if (feed == Feed.builtin) {
      ensemblePicks = data.containsKey('ensemble_picks')
          ? (data['ensemble_picks'] as List).cast<Map<String, dynamic>>()
          : [];
      builtIn = items;
    } else {
      community = items;
    }
  }

  Future<void> setPublished(String id, Map<String, dynamic>? song) async {
    final snapshot = _cache[Feed.community];
    if (snapshot == null) return;
    final list = snapshot['data']['songs'] as List;
    list.removeWhere((s) => s['id'] == id);
    if (song != null) list.add(song);
    snapshot.remove('etag');
    _apply(Feed.community, snapshot['data']);
    await saveJson(_file(Feed.community), snapshot);
  }

  Future<bool> update(Feed feed, {bool force = false}) {
    final saved = _cache[feed];
    if (!force &&
        errors.contains(feed) &&
        DateTime.now().difference(_attempt[feed]!) < feed.ttl) {
      return Future.value(false);
    }
    if (!force &&
        saved != null &&
        DateTime.now().millisecondsSinceEpoch < saved['expires']) {
      return Future.value(false);
    }
    return _pending.putIfAbsent(
      feed,
      () => _fetch(feed).whenComplete(() {
        _pending.remove(feed);
      }),
    );
  }

  Future<bool> _fetch(Feed feed) async {
    final saved = _cache[feed];
    _attempt[feed] = DateTime.now();
    final log = RequestLog('GET ${feed.path}');
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 8);
    try {
      final host = feed == Feed.builtin || feed == Feed.community
          ? api
          : origin;
      final request = await client.getUrl(Uri.parse(host + feed.path));
      request.followRedirects = false;
      request.headers.set(
        'X-Client-Platform',
        defaultTargetPlatform.name.toLowerCase(),
      );
      if (clientVersion != null && clientVersion!.trim().isNotEmpty) {
        request.headers.set('X-Client-Version', clientVersion!.trim());
      }
      if (saved?['etag'] != null) {
        request.headers.set(HttpHeaders.ifNoneMatchHeader, saved!['etag']);
      }
      final response = await request.close().timeout(
        const Duration(seconds: 12),
      );
      log.status = response.statusCode;
      final changed = response.statusCode == 200;
      final Map<String, dynamic> next;
      if (changed) {
        final text = await response
            .transform(utf8.decoder)
            .join()
            .timeout(const Duration(seconds: 15));
        final data = jsonDecode(text) as Object;
        _apply(feed, data);
        next = {
          'path': feed.path,
          'data': data,
          'etag': response.headers.value(HttpHeaders.etagHeader),
        };
      } else if (response.statusCode == 304 && saved != null) {
        await response.drain<void>();
        next = {...saved};
      } else {
        throw HttpException('HTTP ${response.statusCode}');
      }
      final expires = DateTime.now().add(feed.ttl);
      final edge = response.headers.expires;
      next['expires'] =
          (feed != Feed.version && edge != null && edge.isBefore(expires)
                  ? edge
                  : expires)
              .millisecondsSinceEpoch;
      await saveJson(_file(feed), next);
      _cache[feed] = next;
      errors.remove(feed);
      log.finish();
      return changed;
    } catch (error, stack) {
      log.finish(error, stack);
      errors.add(feed);
      return false;
    } finally {
      client.close(force: true);
    }
  }
}
