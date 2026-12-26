import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';

import 'catalog.dart';
import 'diagnostics.dart';

typedef ReleaseSource = ({String name, String url, String? password});

/// Filters release sources that can be downloaded directly as a `.zip` archive
/// for in-app Windows self-updates (HTTPS only, no share-page password).
List<ReleaseSource> directZipSources(ClientRelease release) => [
  for (final s in release.sources)
    if (s.password == null && _isDirectHttpsZip(s.url)) s,
];

bool _isDirectHttpsZip(String url) {
  final uri = Uri.tryParse(url);
  if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) return false;
  return uri.path.toLowerCase().endsWith('.zip');
}

enum UpdatePhase {
  idle,
  downloading,
  verifying,
  restarting,
  failed,
  cancelled,
}

class UpdateProgress {
  const UpdateProgress({
    required this.phase,
    this.sourceName = '',
    this.received = 0,
    this.total = 0,
    this.errorCode,
    this.errorDetail,
  });

  final UpdatePhase phase;
  final String sourceName;
  final int received;
  final int total;
  final String? errorCode;
  final String? errorDetail;

  double? get fraction =>
      total > 0 ? (received / total).clamp(0.0, 1.0) : null;
}

/// Downloads a Windows release ZIP with automatic mirror fallback, verifies
/// SHA-256 and extracts via native Win32 runner, then launches the detached
/// updater to replace binaries while preserving `user_data/`.
class WindowsUpdater {
  WindowsUpdater(this.channel);

  final MethodChannel channel;
  HttpClient? _client;
  bool _cancelled = false;

  void cancel() {
    _cancelled = true;
    _client?.close(force: true);
    _client = null;
  }

  Future<void> run(
    ClientRelease release,
    void Function(UpdateProgress) onProgress, {
    ReleaseSource? preferredSource,
  }) async {
    _cancelled = false;
    diagnostic?.call('update.start build=${release.code}');
    final candidates = directZipSources(release);
    if (preferredSource != null && _isDirectHttpsZip(preferredSource.url)) {
      candidates
        ..removeWhere((s) => s.url == preferredSource.url)
        ..insert(0, preferredSource);
    }
    if (candidates.isEmpty) {
      diagnostic?.call('update.no_direct_source');
      onProgress(
        const UpdateProgress(
          phase: UpdatePhase.failed,
          errorCode: 'no_direct_source',
        ),
      );
      return;
    }

    final stage = Directory(
      '${Directory.systemTemp.path}${Platform.pathSeparator}'
      'BuguTunesUpdate_${DateTime.now().millisecondsSinceEpoch}_$pid',
    );
    await stage.create(recursive: true);

    String? lastCode;
    String? lastDetail;
    var applied = false;

    try {
      for (final source in candidates) {
        if (_cancelled) break;
        final zipFile = File(
          '${stage.path}${Platform.pathSeparator}update.zip',
        );
        if (await zipFile.exists()) {
          await zipFile.delete();
        }
        final log = RequestLog('GET update.zip');
        try {
          await _downloadHttpsZip(
            log,
            source,
            zipFile,
            expectedSize: release.size,
            onBytes: (received, total) {
              if (!_cancelled) {
                onProgress(
                  UpdateProgress(
                    phase: UpdatePhase.downloading,
                    sourceName: source.name,
                    received: received,
                    total: total,
                  ),
                );
              }
            },
          );
          log.finish();
          if (_cancelled) break;

          onProgress(
            UpdateProgress(
              phase: UpdatePhase.verifying,
              sourceName: source.name,
              received: release.size,
              total: release.size,
            ),
          );
          final prepared = await channel.invokeMapMethod<String, dynamic>(
            'winPrepareUpdate',
            {'zipPath': zipFile.path, 'sha256': release.sha256},
          );
          if (_cancelled) break;
          if (prepared == null) {
            throw PlatformException(code: 'prepare_failed');
          }

          onProgress(
            UpdateProgress(
              phase: UpdatePhase.restarting,
              sourceName: source.name,
              received: release.size,
              total: release.size,
            ),
          );
          final ok = await channel.invokeMethod<bool>('winApplyUpdate', {
            'payloadDir': prepared['payloadDir'],
            'stageDir': prepared['stageDir'],
          });
          if (ok == true) {
            applied = true;
            return;
          }
          diagnostic?.call('update.apply_failed');
          lastCode = 'apply_failed';
          lastDetail = null;
          // Do not retry another mirror if UAC was declined or apply failed.
          break;
        } on PlatformException catch (e) {
          diagnostic?.call('update.failed code=${e.code}');
          lastCode = e.code;
          lastDetail = e.message;
          if (e.code == 'apply_failed') break;
        } catch (e, stack) {
          log.finish(e, stack);
          lastCode = 'download_failed';
          lastDetail = e.toString();
        }
      }

      if (_cancelled) {
        onProgress(const UpdateProgress(phase: UpdatePhase.cancelled));
      } else {
        onProgress(
          UpdateProgress(
            phase: UpdatePhase.failed,
            errorCode: lastCode ?? 'download_failed',
            errorDetail: lastDetail,
          ),
        );
      }
    } finally {
      _client?.close(force: true);
      _client = null;
      if (!applied) {
        try {
          if (await stage.exists()) {
            await stage.delete(recursive: true);
          }
        } catch (_) {}
      }
    }
  }

  Future<void> _downloadHttpsZip(
    RequestLog log,
    ReleaseSource source,
    File target, {
    required int expectedSize,
    required void Function(int received, int total) onBytes,
  }) async {
    final client = HttpClient()
      ..connectionTimeout = const Duration(seconds: 15)
      ..idleTimeout = const Duration(seconds: 20);
    _client = client;

    try {
      var uri = Uri.parse(source.url);
      HttpClientResponse? response;
      for (var hop = 0; hop < 6; hop++) {
        if (uri.scheme != 'https' || uri.host.isEmpty) {
          throw const HttpException('Non-HTTPS redirect blocked');
        }
        final req = await client.getUrl(uri);
        req.followRedirects = false;
        final res = await req.close().timeout(const Duration(seconds: 25));
        log.status = res.statusCode;
        if (res.statusCode >= 300 && res.statusCode < 400) {
          final loc = res.headers.value(HttpHeaders.locationHeader);
          await res.drain<void>();
          if (loc == null || loc.isEmpty) {
            throw HttpException('Redirect without location (${res.statusCode})');
          }
          uri = uri.resolve(loc);
          continue;
        }
        response = res;
        break;
      }

      if (response == null) {
        throw const HttpException('Too many redirects');
      }
      if (response.statusCode != 200) {
        await response.drain<void>();
        throw HttpException('HTTP ${response.statusCode}');
      }

      final total = response.contentLength > 0
          ? response.contentLength
          : expectedSize;
      final maxAllowed =
          (expectedSize > 0 ? expectedSize * 2 : 200 * 1024 * 1024).clamp(
            20 * 1024 * 1024,
            512 * 1024 * 1024,
          );
      var received = 0;
      var lastEmit = DateTime.fromMillisecondsSinceEpoch(0);
      final sink = target.openWrite();
      try {
        onBytes(0, total);
        await for (final chunk in response) {
          if (_cancelled) break;
          received += chunk.length;
          if (received > maxAllowed) {
            throw const HttpException('Downloaded file exceeds expected size');
          }
          sink.add(chunk);
          final now = DateTime.now();
          if (now.difference(lastEmit).inMilliseconds >= 80 ||
              received >= total) {
            lastEmit = now;
            onBytes(received, total);
          }
        }
        await sink.flush();
      } finally {
        await sink.close();
      }
    } finally {
      if (identical(_client, client)) _client = null;
      client.close(force: true);
    }
  }
}
