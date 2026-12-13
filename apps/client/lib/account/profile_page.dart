part of '../main.dart';

extension _Profile on _RecorderPageState {
  Widget profilePage() {
    final name = api.username;
    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        heading(t('我的', 'My library', 'マイページ'), [
          IconButton(
            tooltip: t('设置', 'Settings', '設定'),
            onPressed: settings,
            icon: Badge(
              isLabelVisible: updateAvailable,
              child: const Icon(Icons.settings_outlined),
            ),
          ),
        ]),
        const SizedBox(height: 20),
        panel([
          ListTile(
            contentPadding: const EdgeInsets.all(14),
            leading: const CircleAvatar(
              backgroundColor: Color(0xffffdfc5),
              child: Icon(Icons.person_rounded, color: orange),
            ),
            title: Text(
              name ?? t('登录或注册', 'Sign in or register', 'ログイン・登録'),
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
            subtitle: name == null
                ? Text(
                    t(
                      '登录后可投稿和查看进度',
                      'Sign in to submit scores',
                      '投稿にはログインが必要です',
                    ),
                  )
                : null,
            onTap: name == null ? login : null,
            trailing: name == null
                ? const Icon(Icons.chevron_right_rounded)
                : TextButton(
                    onPressed: () async {
                      try {
                        await api.request('POST', 'auth/logout');
                      } catch (e) {
                        notice(apiError(e));
                      }
                    },
                    child: Text(t('退出', 'Sign out', 'ログアウト')),
                  ),
          ),
        ]),
        const SizedBox(height: 20),
        panel([
          rowLink(
            Icons.favorite_outline_rounded,
            t('我的收藏', 'Favorites', 'お気に入り'),
            () => savedList('favorites'),
          ),
          rowLink(
            Icons.history_rounded,
            t('最近浏览', 'Recent', '最近見た曲'),
            () => savedList('recent'),
          ),
          rowLink(
            Icons.folder_open_rounded,
            t('本机谱面', 'Local scores', '端末の楽譜'),
            () => savedList('local'),
          ),
          rowLink(
            Icons.cloud_upload_outlined,
            t('我的投稿', 'My submissions', '自分の投稿'),
            submissions,
          ),
        ]),
        if (updateAvailable)
          rowLink(
            Icons.system_update,
            t('发现新版本', 'Update available', '新バージョン'),
            showRelease,
          ),
        const SizedBox(height: 24),
        Text(
          t(
            '收藏、浏览记录和本机谱面仅保存在这台设备上。',
            'Favorites, history and local scores stay on this device.',
            'お気に入り、履歴、端末の楽譜はこの端末内に保存されます。',
          ),
          style: const TextStyle(color: softInk, fontSize: 13),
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
                ? songs.where((s) => s.local)
                : ids(kind).map((id) => map[id]).whereType<Song>();
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (list.isEmpty)
                  Text(
                    t('这里还没有曲目', 'No songs here yet', '曲がありません'),
                    textAlign: TextAlign.center,
                  ),
                for (final song in list)
                  songTile(
                    song,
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
