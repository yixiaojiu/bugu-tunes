part of '../main.dart';

extension _Profile on _RecorderPageState {
  Widget profilePage() {
    final name = api.username;
    Widget entry(
      IconData icon,
      String title,
      int? count,
      Color color,
      VoidCallback onTap,
    ) => Expanded(
      child: cushion(
        Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 12, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: color.withValues(alpha: .22),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      icon,
                      color: Color.lerp(color, ink, .35),
                      size: 21,
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  Text(
                    count == null
                        ? t('查看审核进度', 'Review status', '審査状況')
                        : t('$count 首', '$count songs', '$count 曲'),
                    style: const TextStyle(
                      fontSize: 12,
                      color: softInk,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    final known = {for (final s in songs) s.id};
    int saved(String key) => ids(key).where(known.contains).length;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 20),
      children: [
        heading(t('我的', 'My library', 'マイページ'), [
          IconButton(
            tooltip: t('设置', 'Settings', '設定'),
            onPressed: settings,
            icon: Badge(
              isLabelVisible: unreadUpdate,
              child: const Icon(Icons.settings_outlined),
            ),
          ),
        ]),
        const SizedBox(height: 18),
        cushion(
          Material(
            type: MaterialType.transparency,
            child: InkWell(
              onTap: name == null ? login : null,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 8, 16),
                child: Row(
                  children: [
                    Container(
                      width: 54,
                      height: 54,
                      alignment: Alignment.center,
                      decoration: const BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [sunny, peach],
                        ),
                      ),
                      child: name == null
                          ? const Icon(
                              Icons.person_rounded,
                              color: Colors.white,
                              size: 30,
                            )
                          : Text(
                              name.characters.first.toUpperCase(),
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 24,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            name ??
                                t('登录或注册', 'Sign in or register', 'ログイン・登録'),
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            name == null
                                ? t(
                                    '登录后可投稿和查看进度',
                                    'Sign in to submit scores',
                                    '投稿にはログインが必要です',
                                  )
                                : t(
                                    '可以投稿谱面了',
                                    'Ready to submit scores',
                                    '楽譜を投稿できます',
                                  ),
                            style: const TextStyle(
                              fontSize: 13,
                              color: softInk,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (name == null)
                      const Icon(Icons.chevron_right_rounded, color: softInk)
                    else
                      TextButton(
                        onPressed: () async {
                          try {
                            await api.request('POST', 'auth/logout');
                          } catch (e) {
                            notice(apiError(e));
                          }
                        },
                        child: Text(t('退出', 'Sign out', 'ログアウト')),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
        if (updateAvailable) ...[
          const SizedBox(height: 12),
          cushion(
            color: const Color(0xfffff1cf),
            rowLink(
              Icons.system_update_rounded,
              "${t('发现新版本', 'Update available', '新バージョン')} v${catalog.release!.version}",
              showRelease,
              tint: sunny,
            ),
          ),
        ],
        const SizedBox(height: 14),
        Row(
          spacing: 12,
          children: [
            entry(
              Icons.favorite_rounded,
              t('我的收藏', 'Favorites', 'お気に入り'),
              saved('favorites'),
              sakura,
              () => savedList('favorites'),
            ),
            entry(
              Icons.history_rounded,
              t('最近浏览', 'Recent', '最近見た曲'),
              saved('recent'),
              const Color(0xff7cc2ff),
              () => savedList('recent'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          spacing: 12,
          children: [
            entry(
              Icons.folder_rounded,
              t('本机谱面', 'Local scores', '端末の楽譜'),
              songs.where((s) => s.local).length,
              sunny,
              () => savedList('local'),
            ),
            entry(
              Icons.cloud_upload_rounded,
              t('我的投稿', 'My submissions', '自分の投稿'),
              null,
              lilac,
              submissions,
            ),
          ],
        ),
        const SizedBox(height: 22),
        Text(
          t(
            '收藏、浏览记录和本机谱面仅保存在这台设备上。',
            'Favorites, history and local scores stay on this device.',
            'お気に入り、履歴、端末の楽譜はこの端末内に保存されます。',
          ),
          textAlign: TextAlign.center,
          style: const TextStyle(
            color: softInk,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    );
  }

  void savedList(String kind) {
    final title = kind == 'local'
        ? t('本机谱面', 'Local scores', '端末の楽譜')
        : kind == 'recent'
        ? t('最近浏览', 'Recent', '最近見た曲')
        : t('我的收藏', 'Favorites', 'お気に入り');
    page(
      Scaffold(
        appBar: AppBar(title: Text(title)),
        body: ListenableBuilder(
          listenable: changes,
          builder: (ctx, _) {
            final map = {for (final s in songs) s.id: s};
            final list = kind == 'local'
                ? songs.where((s) => s.local).toList()
                : ids(kind).map((id) => map[id]).whereType<Song>().toList();
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (list.isEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 40),
                    child: Text(
                      t('这里还没有曲目', 'No songs here yet', '曲がありません'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: softInk,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                for (final (i, song) in list.indexed)
                  songTile(
                    song,
                    first: i == 0,
                    last: i == list.length - 1,
                    actionIcon: song.local ? localMenu(song) : null,
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}
