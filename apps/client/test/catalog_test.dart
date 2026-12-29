import 'dart:convert';
import 'dart:io';

import 'package:bugu_tunes/catalog.dart';
import 'package:bugu_tunes/songs.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final item = {
    'id': 'abcdefgh',
    'title': 'song',
    'bpm': 120,
    'sheet': 'ASDF'.split('').join(' '),
    'published_at': '2026-12-12T00:00:00Z',
  };
  final release = {
    'versionCode': 3,
    'versionName': '0.3',
    'publishedAt': '2026-12-13T10:00:00Z',
    'size': 19510939,
    'notes': 'test',
    'sha256': 'a' * 64,
    'sources': [
      {'name': 'one', 'url': 'https://one.example/a.apk'},
      {'name': 'two', 'url': 'https://two.example/share', 'password': '0023'},
    ],
  };
  late Directory dir;
  late HttpServer server;
  late Catalog catalog;
  late List<String?> tags;
  late List<String> paths;
  late List<String?> platforms;
  late List<String?> versions;
  late int status;
  late Object payload;
  setUp(() async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    dir = await Directory.systemTemp.createTemp('bugu-cache');
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    tags = [];
    paths = [];
    platforms = [];
    versions = [];
    status = 200;
    payload = {
      'songs': [item],
    };
    server.listen((req) async {
      tags.add(req.headers.value('if-none-match'));
      paths.add(req.uri.path);
      platforms.add(req.headers.value('x-client-platform'));
      versions.add(req.headers.value('x-client-version'));
      req.response.statusCode = status;
      req.response.headers.set('etag', '"abc"');
      if (status != 304) req.response.write(jsonEncode(payload));
      await req.response.close();
    });
    catalog = Catalog(
      dir,
      origin: 'http://127.0.0.1:${server.port}',
      api: 'http://127.0.0.1:${server.port}',
      clientVersion: '0.2.0',
    );
    await catalog.load();
  });
  test('接入列表走静态站，复用缓存，过滤本机谱面和不安全的目标', () async {
    final app = {
      'id': 'demo',
      'name': 'Player',
      'homepage': 'https://example.com',
      'instruments': ['recorder'],
      'targets': {'web': 'https://example.com/import'},
    };
    payload = [app];
    final source = Catalog(
      dir,
      origin: catalog.origin,
      api: 'http://127.0.0.1:1',
    );
    await source.update(Feed.integrations);
    await catalog.load();
    await catalog.update(Feed.integrations);
    expect(paths, ['/client/integrations.json']);
    final entry = catalog.integrations.single;
    expect(
      entry.linksFor(Song(item))['web'].toString(),
      'https://example.com/import?from=bugu-tunes&song_id=abcdefgh',
    );
    expect(entry.linksFor(Song({...item, 'id': 'local-1'})), isEmpty);
    for (final url in [
      'file:///x',
      'bugu-other://import',
      'https://other.example/import',
    ]) {
      expect(
        () => SongIntegration({
          ...app,
          'targets': {'android': url},
        }),
        throwsFormatException,
      );
    }
  });

  test('公告走静态地址，版本区间含端点，已读和清单重启后复用', () async {
    payload = [
      {
        'id': 'notice',
        'title': '公告',
        'content': '正文',
        'type': 'event',
        'priority': 'normal',
        'publishedAt': '2026-12-22T00:00:00Z',
        'expiresAt': '2026-12-23T00:00:00Z',
        'targets': [
          {'platform': 'windows', 'minVersionCode': 2, 'maxVersionCode': 3},
        ],
        'translations': {
          'ja': {'title': 'お知らせ', 'content': '本文'},
        },
      },
    ];
    final source = Catalog(
      dir,
      origin: catalog.origin,
      api: 'http://127.0.0.1:1',
    );
    await Future.wait([
      source.update(Feed.announcements),
      source.update(Feed.announcements),
    ]);
    final item = source.announcements.single;
    expect(item.appliesTo('android', 2), isFalse);
    expect([1, 2, 3, 4].where((code) => item.appliesTo('windows', code)), [
      2,
      3,
    ]);
    expect(item.expired(DateTime.utc(2026, 12, 23)), isTrue);
    expect(item.text('ja').title, 'お知らせ');
    expect(item.text('en').title, '公告');
    await source.markAnnouncementRead(item.id);
    await catalog.load();
    await catalog.update(Feed.announcements);
    expect(
      catalog.readAnnouncements,
      contains(catalog.announcements.single.id),
    );
    expect(paths, ['/announcements.json']);
  });

  tearDown(() async {
    debugDefaultTargetPlatformOverride = null;
    await server.close(force: true);
    await dir.delete(recursive: true);
  });
  test('v2 内置与投稿曲库分别拉取，升级保留离线曲目但不复用旧 ETag', () async {
    await File('${dir.path}/builtin.json').writeAsString(
      jsonEncode({
        'data': payload,
        'etag': '"legacy"',
        'expires': DateTime.now()
            .add(const Duration(minutes: 10))
            .millisecondsSinceEpoch,
      }),
    );
    await catalog.load();
    expect(catalog.builtIn.single.title, 'song');
    payload = {
      'songs': [
        item,
        {...item, 'id': 'guitar01', 'instrument': 'guitar'},
      ],
    };
    await catalog.update(Feed.builtin);
    expect(catalog.builtIn.last.instrument.name, 'guitar');
    payload = {
      'songs': [
        {...item, 'id': 'guitar02', 'instrument': 'guitar'},
      ],
    };
    await catalog.update(Feed.community);
    expect(catalog.songs, hasLength(3));
    expect(paths, ['/api/v3/builtin-songs', '/api/v3/songs']);
    expect(platforms, ['android', 'android']);
    expect(versions, ['0.2.0', '0.2.0']);
    expect(tags, [null, null]);
    expect(catalog.complete, isTrue);
  });
  test('Windows 平台拉取新内置曲库接口时上报 windows 平台与版本头', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.windows;
    final winCatalog = Catalog(
      dir,
      origin: 'http://127.0.0.1:${server.port}',
      api: 'http://127.0.0.1:${server.port}',
      clientVersion: '0.2.0',
    );
    await winCatalog.load();
    await winCatalog.update(Feed.builtin);
    expect(paths, ['/api/v3/builtin-songs']);
    expect(platforms, ['windows']);
    expect(versions, ['0.2.0']);
  });
  test('投稿曲库缓存 60 秒，去重、重启、304、下架同步', () async {
    expect(Feed.community.ttl, const Duration(seconds: 60));
    expect(Feed.builtin.ttl, const Duration(minutes: 15));
    await Future.wait(List.generate(6, (_) => catalog.update(Feed.community)));
    expect(tags, [null]);
    expect(catalog.community.single.id, 'abcdefgh');
    final reopened = Catalog(dir, origin: catalog.origin, api: catalog.api);
    await reopened.load();
    expect(await reopened.update(Feed.community), false);
    expect(tags, hasLength(1));
    status = 304;
    expect(await reopened.update(Feed.community, force: true), false);
    expect(tags.last, '"abc"');
    expect(reopened.community.single.id, 'abcdefgh');
    status = 200;
    payload = {'songs': []};
    expect(await reopened.update(Feed.community, force: true), true);
    expect(reopened.community, isEmpty);
  });
  test('失败不覆盖可用离线谱面，不在短时间内重复请求', () async {
    await catalog.update(Feed.community);
    payload = {
      'songs': [
        {...item, 'sheet': '?'},
      ],
    };
    await catalog.update(Feed.community, force: true);
    expect(catalog.errors, contains(Feed.community));
    expect(catalog.community.single.title, 'song');
    status = 503;
    await catalog.update(Feed.builtin);
    await catalog.update(Feed.builtin);
    expect(tags, hasLength(3));
    final offline = Catalog(dir);
    await offline.load();
    expect(offline.community.single.title, 'song');
    expect(offline.builtIn, isEmpty);
  });
  test('版本独立缓存一天，未发布不提示，支持多个 HTTPS 下载源', () async {
    expect(Feed.version.ttl, const Duration(days: 1));
    payload = {'android': null};
    await catalog.update(Feed.version);
    expect(catalog.release, isNull);
    payload = {'android': release};
    await catalog.update(Feed.version);
    expect(tags, hasLength(1));
    await catalog.update(Feed.version, force: true);
    expect(catalog.release!.sources, hasLength(2));
    expect(catalog.release!.code, 3);
    expect(catalog.release!.publishedAt, DateTime.utc(2026, 12, 13, 10));
    expect(catalog.release!.size, 19510939);
    expect(catalog.release!.sources.first.password, isNull);
    expect(catalog.release!.sources.last.password, '0023');
    expect(() => ClientRelease({...release, 'size': 0}), throwsFormatException);
    expect(
      () => ClientRelease({...release, 'publishedAt': 'bad'}),
      throwsFormatException,
    );
    expect(
      () => ClientRelease({
        ...release,
        'sources': [
          {'name': 'x', 'url': 'https://one.example/share', 'password': ' '},
        ],
      }),
      throwsFormatException,
    );
    expect(
      () => ClientRelease({
        ...release,
        'sources': [
          {'name': 'x', 'url': 'file:///bad'},
        ],
      }),
      throwsFormatException,
    );
    expect(
      () => ClientRelease({...release, 'sha256': 'bad'}),
      throwsFormatException,
    );
  });
  test('同一份清单按当前平台读取版本，未发布的平台不提示', () async {
    payload = {
      'android': release,
      'windows': {...release, 'versionCode': 5},
      'macos': null,
    };
    await catalog.update(Feed.version);
    expect(catalog.release!.code, 3);
    debugDefaultTargetPlatformOverride = TargetPlatform.windows;
    final windows = Catalog(dir);
    await windows.load();
    expect(windows.release!.code, 5);
    debugDefaultTargetPlatformOverride = TargetPlatform.macOS;
    final mac = Catalog(dir);
    await mac.load();
    expect(mac.release, isNull);
  });
  test('已读版本单独保存在本机，重启、304 和更新清单不覆盖', () async {
    payload = {'android': release};
    await catalog.update(Feed.version);
    expect(catalog.seenVersion, isNull);
    await catalog.markReleaseSeen(3);
    final reopened = Catalog(dir, origin: catalog.origin);
    await reopened.load();
    expect(reopened.seenVersion, 3);
    status = 304;
    await reopened.update(Feed.version, force: true);
    expect(reopened.seenVersion, reopened.release!.code);
    status = 200;
    payload = {
      'android': {...release, 'versionCode': 4},
    };
    await reopened.update(Feed.version, force: true);
    expect(reopened.release!.code, 4);
    expect(reopened.seenVersion, 3);
  });
  test('无 APK 曲库，首次离线为空，联网成功后离线重启可用', () async {
    expect(catalog.songs, isEmpty);
    status = 503;
    await catalog.update(Feed.builtin);
    expect(catalog.songs, isEmpty);
    status = 200;
    await catalog.update(Feed.builtin, force: true);
    final reopened = Catalog(dir);
    await reopened.load();
    expect(reopened.builtIn.single.id, 'abcdefgh');
    expect(reopened.complete, isFalse);
  });
  test('只改蓝图码时同步本机曲库，离线重启保留新码', () async {
    final tile = <String, dynamic>{
      ...item,
      'instrument': 'music_tiles',
      'sheet': "1 2 3 1'",
      'blueprint_codes': ['A'],
    };
    payload = {
      'songs': [tile],
    };
    await catalog.update(Feed.community);
    await catalog.setPublished('abcdefgh', {
      ...tile,
      'blueprint_codes': ['B', 'C'],
    });
    expect(catalog.community.single.data['blueprint_codes'], ['B', 'C']);
    final reopened = Catalog(dir);
    await reopened.load();
    expect(reopened.community.single.data['blueprint_codes'], ['B', 'C']);
  });
  test('本人下架即时移除本机缓存记录，重新打开也不显示', () async {
    await catalog.update(Feed.community);
    await catalog.setPublished('abcdefgh', null);
    expect(catalog.community, isEmpty);
    final reopened = Catalog(dir);
    await reopened.load();
    expect(reopened.community, isEmpty);
  });
}
