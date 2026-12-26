part of 'main.dart';

extension _Settings on _RecorderPageState {
  Future<void> showPanel(String title, List<Widget> children) =>
      showModalBottomSheet<void>(
        context: context,
        useSafeArea: true,
        isScrollControlled: true,
        showDragHandle: true,
        builder: (ctx) => SafeArea(
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              22,
              0,
              22,
              20 + MediaQuery.viewInsetsOf(ctx).bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 23,
                  ),
                ),
                const SizedBox(height: 16),
                ...children,
              ],
            ),
          ),
        ),
      );

  Future<void> visit(String url) async {
    try {
      final ok = await controls.invokeMethod<bool>('openUrl', url);
      if (ok == false && mounted) {
        notice(t('无法打开浏览器', 'No browser available', 'ブラウザを開けません'));
      }
    } on PlatformException {
      if (mounted) {
        notice(t('仅支持打开 HTTPS 链接', 'Only HTTPS links are supported', 'HTTPS リンクのみ開けます'));
      }
    }
  }

  Future<void> exportDiagnostics() async {
    if (exportingLogs) return;
    exportingLogs = true;
    try {
      final saved = isWindowsPlatform
          ? await controls.invokeMethod<bool>('saveFile', {
              'bytes': await windowsLogs!.export(),
              'filename': 'bugu-tunes-logs.txt',
              'ext': 'txt',
            })
          : await controls.invokeMethod<bool>('saveDiagnostics');
      if (mounted && saved == true) {
        notice(t('诊断日志已保存', 'Diagnostics saved', '診断ログを保存しました'));
      }
    } catch (_) {
      if (mounted) {
        notice(t('日志导出失败，请检查存储空间', 'Could not export logs. Check available space.', 'ログを保存できません。空き容量を確認してください'));
      }
    } finally {
      exportingLogs = false;
    }
  }

  Map<String, String> get languages => {
    'auto': t('跟随系统', 'System', 'システム設定'),
    'zh': '简体中文',
    'en': 'English',
    'ja': '日本語',
  };

  Future<void> settings() => Navigator.of(context).push<void>(
    MaterialPageRoute<void>(
      builder: (page) {
        Widget group(List<Widget> items) => Material(
          color: Colors.white,
          clipBehavior: Clip.antiAlias,
          borderRadius: BorderRadius.circular(22),
          child: Column(children: items),
        );

        return Backdrop(
          child: Scaffold(
            backgroundColor: Colors.transparent,
            appBar: AppBar(
              title: Text(
                t('设置', 'Settings', '設定'),
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
          body: SafeArea(
            child: Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 660),
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(18, 16, 18, 24),
                  children: [
                    group([
                      ListTile(
                        leading: const Icon(Icons.help_outline),
                        title: Text(t('使用指南', 'Quick start', '使い方')),
                        trailing: const Icon(Icons.chevron_right_rounded),
                        onTap: isWindowsPlatform ? windowsGuide : guide,
                      ),
                      ListTile(
                        leading: const Icon(Icons.language),
                        title: Text(t('语言', 'Language', '言語')),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              languages[Localizations.localeOf(page)
                                  .languageCode]!,
                            ),
                            const SizedBox(width: 6),
                            const Icon(Icons.chevron_right_rounded),
                          ],
                        ),
                        onTap: () {
                          showPanel(t('语言', 'Language', '言語'), [
                            for (final e in languages.entries)
                              ListTile(
                                title: Text(e.value),
                                trailing: player['language'] == e.key
                                    ? const Icon(Icons.check)
                                    : null,
                                onTap: () {
                                  Navigator.pop(context);
                                  action('language', e.key);
                                },
                              ),
                          ]);
                        },
                      ),
                    ]),
                    const SizedBox(height: 16),
                    group([
                      ListTile(
                        leading: const Icon(Icons.update_rounded),
                        title: Text(t('检查更新', 'Check for updates', '更新を確認')),
                        trailing: Text('v$version ($code)'),
                        onTap: () async {
                          await catalog.update(Feed.version, force: true);
                          if (!mounted) return;
                          refreshVersion();
                          if (!page.mounted) return;
                          if (catalog.errors.contains(Feed.version)) {
                            notice(
                              t(
                                '检查失败，请稍后重试',
                                'Could not check for updates',
                                '更新を確認できません',
                              ),
                            );
                            return;
                          }
                          if (updateAvailable) {
                            showRelease();
                          } else {
                            notice(
                              t('暂无新版本', 'No updates available', '更新はありません'),
                            );
                          }
                        },
                      ),
                      if (isWindowsPlatform)
                        ListTile(
                          leading: const Icon(Icons.folder_open_rounded),
                          title: Text(
                            t('打开数据目录', 'Open data folder', 'データフォルダを開く'),
                          ),
                          subtitle: Text(
                            t(
                              '收藏、本机谱面、缓存与登录态均保存在此处，删除软件文件夹即可彻底清理',
                              'Favorites, local scores, cache and session live here',
                              'お気に入り・楽譜・キャッシュはここに保存されます',
                            ),
                          ),
                          trailing: const Icon(Icons.open_in_new, size: 19),
                          onTap: () => controls.invokeMethod<bool>('openDataDir'),
                        ),
                      ListTile(
                        leading: const Icon(Icons.forum_outlined),
                        trailing: const Icon(Icons.chevron_right_rounded),
                        title: Text(t('意见反馈', 'Feedback', 'フィードバック')),
                        onTap: () {
                          showPanel(t('意见反馈', 'Feedback', 'フィードバック'), [
                            for (final e in {
                              'GitHub Issues': 'https://github.com/yixiaojiu/bugu-tunes/issues/new',
                              'Bilibili':
                                  'https://space.bilibili.com/412686493',
                              '小红书': 'https://www.xiaohongshu.com/user/profile/64570d3d0000000010027733',
                              'X': 'https://x.com/yi_xiao_jiu',
                            }.entries)
                              ListTile(
                                title: Text(e.key),
                                trailing: const Icon(Icons.open_in_new),
                                onTap: () => visit(e.value),
                              ),
                          ]);
                        },
                      ),
                      ListTile(
                        leading: const Icon(Icons.article_outlined),
                        trailing: const Icon(Icons.file_download_outlined),
                        title: Text(t('导出诊断日志', 'Export diagnostic logs', '診断ログを保存')),
                        subtitle: Text(t('仅保留最近 3 天，不会自动上传', 'Last 3 days · Never uploaded automatically', '直近3日分のみ・自動送信なし')),
                        onTap: exportDiagnostics,
                      ),
                      ListTile(
                        leading: const Icon(Icons.description_outlined),
                        trailing: const Icon(Icons.open_in_new, size: 20),
                        title: Text(t('开发者文档', 'Developer docs', '開発者ドキュメント')),
                        onTap: () => visit('$site/usage'),
                      ),
                      ListTile(
                        leading: const Icon(Icons.public_rounded),
                        trailing: const Icon(Icons.open_in_new, size: 20),
                        title: Text(t('访问网站', 'Website', 'ウェブサイト')),
                        onTap: () => visit(site),
                      ),
                    ]),
                    const SizedBox(height: 24),
                    Text(
                      t('关于布谷小调', 'About Bugu Tunes', 'ブグメロディについて'),
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      t(
                        '曲谱缓存、导入、收藏和历史记录保存在此设备。只有手动播放后才会发送按键。非官方玩家工具，自动演奏有封号风险。',
                        'Scores, imports, favorites and history stay on this device. Input is only sent after manual playback. Unofficial fan tool. Automation may result in a ban.',
                        '楽譜、お気に入り、履歴は端末に保存されます。手動で再生した時だけ入力を送ります。非公式ツールです。アカウント停止のリスクがあります。',
                      ),
                      style: const TextStyle(
                        fontSize: 13,
                        height: 1.6,
                        color: Color(0xff746378),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        );
      },
    ),
  );

  Future<void> showRelease() {
    final release = catalog.release!;
    if (unreadUpdate) {
      unawaited(catalog.markReleaseSeen(release.code));
      refreshVersion();
    }
    final date = release.publishedAt
        .toLocal()
        .toIso8601String()
        .split('T')
        .first;
    final size = (release.size / (1024 * 1024)).toStringAsFixed(1);
    const buttonLabel = TextStyle(
      fontFamily: 'Nunito',
      fontWeight: FontWeight.w800,
    );
    Widget copyPassword(String password) {
      var copied = false;
      return StatefulBuilder(
        builder: (ctx, update) => TextButton.icon(
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: password));
            if (ctx.mounted) update(() => copied = true);
          },
          icon: Icon(
            copied ? Icons.check_rounded : Icons.copy_rounded,
            size: 17,
          ),
          label: Text(
            "${copied ? t('已复制', 'Copied', 'コピー済み') : t('复制提取码', 'Copy code', 'コードをコピー')}  $password",
            style: buttonLabel,
          ),
        ),
      );
    }

    final directSources = isWindowsPlatform
        ? directZipSources(release)
        : const <ReleaseSource>[];
    final updater = directSources.isNotEmpty ? WindowsUpdater(controls) : null;
    var progress = const UpdateProgress(phase: UpdatePhase.idle);

    String updateErrorText(String? code) => switch (code) {
      'sha256_mismatch' => t(
        '文件校验未通过，请重试或改用下方手动下载',
        'Checksum mismatch. Try again or download manually below.',
        'チェックサムが一致しません。再試行するか手動でダウンロードしてください。',
      ),
      'invalid_archive' || 'extract_failed' => t(
        '更新包解压失败，请改用下方手动下载',
        'Could not extract update archive. Download manually below.',
        '展開に失敗しました。下から手動でダウンロードしてください。',
      ),
      'apply_failed' => t(
        '未能启动更新程序（如拒绝了管理员权限请重试）',
        'Could not launch updater (approve UAC if prompted).',
        '更新を開始できませんでした（管理者許可を確認してください）。',
      ),
      _ => t(
        '下载失败，请检查网络或改用下方手动下载',
        'Download failed. Check your connection or download manually below.',
        'ダウンロードに失敗しました。通信環境を確認するか手動で入手してください。',
      ),
    };

    String fmtMb(int bytes) => (bytes / (1024 * 1024)).toStringAsFixed(1);

    final manualSourcesPanel = panel([
      for (final entry in release.sources) ...[
        ListTile(
          title: Text(entry.name),
          subtitle: Text(Uri.parse(entry.url).host),
          trailing: const Icon(
            Icons.open_in_new_rounded,
            size: 19,
            color: orange,
          ),
          onTap: () => visit(entry.url),
        ),
        if (entry.password case final password?)
          Align(
            alignment: Alignment.centerLeft,
            child: copyPassword(password),
          ),
      ],
    ]);

    return showPanel('${t('新版本', 'Update', '新バージョン')} v${release.version}', [
      Text(
        '$size MB  ·  $date',
        style: const TextStyle(color: softInk, fontWeight: FontWeight.w700),
      ),
      const SizedBox(height: 12),
      Text(release.notes, style: const TextStyle(height: 1.5)),
      const SizedBox(height: 20),
      if (updater != null)
        StatefulBuilder(
          builder: (ctx, setModalState) {
            final active =
                progress.phase == UpdatePhase.downloading ||
                progress.phase == UpdatePhase.verifying ||
                progress.phase == UpdatePhase.restarting;
            final statusText = switch (progress.phase) {
              UpdatePhase.downloading =>
                '${t('正在下载', 'Downloading', 'ダウンロード中')}'
                '${progress.sourceName.isEmpty ? '' : '（${progress.sourceName}）'}'
                '  ${fmtMb(progress.received)} / ${fmtMb(progress.total > 0 ? progress.total : release.size)} MB',
              UpdatePhase.verifying => t(
                '正在校验 SHA-256 并解压更新包…',
                'Verifying SHA-256 and extracting…',
                'SHA-256 を検証して展開中…',
              ),
              UpdatePhase.restarting => t(
                '准备就绪，即将自动重启完成更新…',
                'Ready—restarting to apply update…',
                '準備完了・再起動して更新します…',
              ),
              _ => '',
            };
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (active) ...[
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xfffff8ef),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: const Color(0xfff0d9c8)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          statusText,
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 13,
                          ),
                        ),
                        const SizedBox(height: 10),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: LinearProgressIndicator(
                            minHeight: 8,
                            value: progress.phase == UpdatePhase.downloading
                                ? progress.fraction
                                : null,
                          ),
                        ),
                        if (progress.phase != UpdatePhase.restarting) ...[
                          const SizedBox(height: 8),
                          Align(
                            alignment: Alignment.centerRight,
                            child: TextButton(
                              onPressed: updater.cancel,
                              child: Text(
                                t('取消下载', 'Cancel', 'キャンセル'),
                                style: buttonLabel,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ] else ...[
                  if (progress.phase == UpdatePhase.failed) ...[
                    Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 10,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xffffeef0),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Text(
                        updateErrorText(progress.errorCode),
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: Color(0xffa63446),
                        ),
                      ),
                    ),
                  ],
                  FilledButton.icon(
                    onPressed: () {
                      unawaited(
                        updater.run(release, (next) {
                          if (!ctx.mounted) return;
                          setModalState(() => progress = next);
                        }),
                      );
                    },
                    icon: const Icon(Icons.system_update_alt_rounded),
                    label: Text(
                      progress.phase == UpdatePhase.failed
                          ? t('重新下载并更新', 'Retry auto-update', '再試行して更新')
                          : t(
                              '一键下载并自动更新',
                              'Download & update now',
                              '今すぐ自動更新',
                            ),
                      style: buttonLabel,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    t(
                      '自动校验 SHA-256 并保留全部数据，完成后自动重启。',
                      'Verifies SHA-256, keeps user_data intact, and restarts automatically.',
                      'SHA-256 を検証し、データを保持したまま自動で再起動します。',
                    ),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      color: softInk,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
                const SizedBox(height: 12),
                ExpansionTile(
                  tilePadding: EdgeInsets.zero,
                  shape: const Border(),
                  title: Text(
                    t(
                      '手动下载（浏览器打开）',
                      'Manual download (browser)',
                      '手動ダウンロード（ブラウザ）',
                    ),
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 14,
                      color: softInk,
                    ),
                  ),
                  children: [manualSourcesPanel],
                ),
              ],
            );
          },
        )
      else ...[
        Text(
          t('选择下载源', 'Download from', 'ダウンロード元'),
          style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
        ),
        const SizedBox(height: 8),
        manualSourcesPanel,
      ],
      const SizedBox(height: 8),
      ExpansionTile(
        tilePadding: EdgeInsets.zero,
        shape: const Border(),
        title: Text(
          t(
            '文件校验',
            isWindowsPlatform ? 'Verify file' : 'Verify APK',
            'ファイルの確認',
          ),
          style: const TextStyle(fontSize: 14, color: softInk),
        ),
        children: [
          SelectableText(
            'SHA-256\n${release.sha256}',
            style: const TextStyle(fontSize: 13),
          ),
        ],
      ),
      TextButton(
        onPressed: () {
          updater?.cancel();
          Navigator.pop(context);
        },
        child: Text(t('暂不更新', 'Not now', 'あとで'), style: buttonLabel),
      ),
    ]).whenComplete(() {
      if (progress.phase == UpdatePhase.downloading ||
          progress.phase == UpdatePhase.verifying) {
        updater?.cancel();
      }
    });
  }

  Future<void> deleteSong(Song song) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t('删除本机谱面？', 'Delete this score?', '楽譜を削除しますか？')),
        content: Text(song.title),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(t('取消', 'Cancel', 'キャンセル')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(t('删除', 'Delete', '削除')),
          ),
        ],
      ),
    );
    if (yes == true && mounted) {
      await changeImports(
        catalog.imports.where((s) => s['id'] != song.id).toList(),
      );
    }
  }
}
