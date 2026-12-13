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
    final ok = await controls.invokeMethod<bool>('openUrl', url);
    if (ok == false && mounted) {
      notice(t('无法打开浏览器', 'No browser available', 'ブラウザを開けません'));
    }
  }

  Future<void> settings() => Navigator.of(context).push<void>(
    MaterialPageRoute<void>(
      builder: (page) {
        final languages = {
          'auto': t('跟随系统', 'System', 'システム設定'),
          'zh': '简体中文',
          'en': 'English',
          'ja': '日本語',
        };
        Widget group(List<Widget> items) => Material(
          color: Colors.white,
          clipBehavior: Clip.antiAlias,
          borderRadius: BorderRadius.circular(22),
          child: Column(children: items),
        );

        return Scaffold(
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
                        onTap: guide,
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
                        'Scores, imports, favorites and history stay on this device. Taps require manual playback. Unofficial fan tool. Automation may result in a ban.',
                        '楽譜、お気に入り、履歴は端末に保存されます。手動で再生した時だけタップします。非公式ツールです。アカウント停止のリスクがあります。',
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

    return showPanel('${t('新版本', 'Update', '新バージョン')} v${release.version}', [
      Text(
        '$size MB  ·  $date',
        style: const TextStyle(color: softInk, fontWeight: FontWeight.w700),
      ),
      const SizedBox(height: 12),
      Text(release.notes, style: const TextStyle(height: 1.5)),
      const SizedBox(height: 20),
      Text(
        t('选择下载源', 'Download from', 'ダウンロード元'),
        style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
      ),
      const SizedBox(height: 8),
      panel([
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
      ]),
      const SizedBox(height: 8),
      ExpansionTile(
        tilePadding: EdgeInsets.zero,
        shape: const Border(),
        title: Text(
          t('文件校验', 'Verify APK', 'ファイルの確認'),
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
        onPressed: () => Navigator.pop(context),
        child: Text(t('暂不更新', 'Not now', 'あとで'), style: buttonLabel),
      ),
    ]);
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
