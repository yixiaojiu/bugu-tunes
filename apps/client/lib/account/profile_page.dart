part of '../main.dart';

extension _Profile on _RecorderPageState {
  Widget profilePage() {
    final name = api.username;
    final android = defaultTargetPlatform == TargetPlatform.android;
    final desktopNav =
        isDesktopPlatform && MediaQuery.sizeOf(context).width >= 740;
    final favorites = t('我的收藏', '我的收藏', 'Favorites', 'お気に入り');
    final local = t('本机谱面', '本機譜面', 'Local scores', '端末の楽譜');
    final mine = t('我的投稿', '我的投稿', 'My submissions', '自分の投稿');
    final signOut = name == null
        ? null
        : _pageLink(t('退出', '登出', 'Sign out', 'ログアウト'), () async {
            try {
              await api.request('POST', 'auth/logout');
            } catch (e) {
              notice(apiError(e));
            }
          }, compact: true);
    final settingsButton = IconButton(
      visualDensity: android ? VisualDensity.standard : VisualDensity.compact,
      style: android
          ? IconButton.styleFrom(
              backgroundColor: Colors.white70,
              foregroundColor: ink,
              side: const BorderSide(color: Colors.white),
            )
          : null,
      tooltip: t('设置', '設定', 'Settings', '設定'),
      onPressed: settings,
      icon: Badge(
        isLabelVisible: unreadUpdate,
        child: const Icon(Icons.settings_outlined),
      ),
    );
    final avatar = Container(
      width: 60,
      height: 60,
      padding: const EdgeInsets.all(3),
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        color: Colors.white,
        boxShadow: [BoxShadow(color: keyShadow, offset: Offset(0, 3))],
      ),
      child: ClipOval(
        child: Image.asset(
          'assets/yuno.webp',
          fit: BoxFit.cover,
          excludeFromSemantics: true,
        ),
      ),
    );
    final accountName = _subheading.copyWith(fontSize: 22, height: 1.25);
    final heading = SliverToBoxAdapter(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (!desktopNav) const BuntingBar(),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (android) ...[
                  Row(
                    spacing: 8,
                    children: [
                      if (name == null)
                        Expanded(
                          child: InkWell(
                            customBorder: const StadiumBorder(),
                            onTap: login,
                            child: Row(
                              spacing: 10,
                              children: [
                                avatar,
                                Flexible(
                                  child: FittedBox(
                                    fit: BoxFit.scaleDown,
                                    child: Text(
                                      t(
                                        '登录 / 注册',
                                        '登入 / 註冊',
                                        'Sign in / Register',
                                        'ログイン・登録',
                                      ),
                                      style: accountName,
                                    ),
                                  ),
                                ),
                                const Icon(
                                  Icons.chevron_right_rounded,
                                  color: ink,
                                  size: 26,
                                ),
                              ],
                            ),
                          ),
                        )
                      else ...[
                        avatar,
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            spacing: 4,
                            children: [
                              InkWell(
                                borderRadius: BorderRadius.circular(8),
                                onTap: _renameUsername,
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  spacing: 6,
                                  children: [
                                    Flexible(
                                      child: Text(
                                        name,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: accountName,
                                      ),
                                    ),
                                    const Icon(
                                      Icons.edit_outlined,
                                      color: softInk,
                                      size: 18,
                                    ),
                                  ],
                                ),
                              ),
                              ?signOut,
                            ],
                          ),
                        ),
                      ],
                      settingsButton,
                    ],
                  ),
                  const SizedBox(height: 20),
                ] else
                  _PageIntro(
                    back: t('← 曲库', '← 曲庫', '← Library', '← 曲集'),
                    onBack: () => change(() => section = 0),
                    title: t('我的曲谱', '我的曲譜', 'My music', 'マイ楽譜'),
                    action: Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        if (name == null)
                          _pageLink(
                            t('创作者登录', '創作者登入', 'Sign in', 'ログイン'),
                            login,
                            compact: true,
                          )
                        else
                          _pageLink(
                            name,
                            _renameUsername,
                            icon: Icons.edit_outlined,
                            compact: true,
                          ),
                        ?signOut,
                        if (!desktopNav) ...[
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            tooltip: t('公告', '公告', 'Announcements', 'お知らせ'),
                            onPressed: showAnnouncements,
                            icon: Badge(
                              isLabelVisible: unreadAnnouncements.isNotEmpty,
                              child: const Icon(
                                Icons.notifications_none_rounded,
                              ),
                            ),
                          ),
                          settingsButton,
                        ],
                      ],
                    ),
                  ),
                Align(
                  alignment: Alignment.centerLeft,
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: _FilterTabs(
                      labels: [favorites, local, mine],
                      selected: myTab,
                      onChanged: (tab) {
                        FocusScope.of(context).unfocus();
                        change(() => myTab = tab);
                      },
                    ),
                  ),
                ),
                if (!desktopNav && updateAvailable) ...[
                  const SizedBox(height: 14),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: _pageLink(
                      "${t('发现新版本', '發現新版本', 'Update available', '新バージョン')} v${catalog.release!.version}",
                      showRelease,
                      highlight: true,
                      icon: Icons.system_update_rounded,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
    // 首页使用 IndexedStack，只有用户进入「我的投稿」时才读取个人列表。
    if (section == 3 && myTab == 2 && name != null) {
      return _Submissions(this, heading, key: ValueKey(api.userId));
    }
    return CustomScrollView(
      key: ValueKey(myTab),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      slivers: [
        heading,
        if (myTab == 0)
          ..._favorites()
        else if (myTab == 1)
          ...localScores()
        else
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 28),
            sliver: SliverToBoxAdapter(
              child: _softPanel(
                Column(
                  children: [
                    Image.asset(
                      'assets/yuno/write.webp',
                      width: 112,
                      height: 112,
                      excludeFromSemantics: true,
                    ),
                    const SizedBox(height: 12),
                    Text(
                      t(
                        '登录后可投稿和查看审核进度。',
                        '登入後可投稿和檢視審核進度。',
                        'Sign in to submit scores and track reviews.',
                        'ログインすると投稿と審査状況の確認ができます。',
                      ),
                      style: _supportingText,
                      textAlign: TextAlign.center,
                    ),
                    if (!android) ...[
                      const SizedBox(height: 16),
                      _toolLink(
                        t('登录 / 注册', '登入 / 註冊', 'Sign in / Register', 'ログイン・登録'),
                        login,
                        primary: true,
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }

  List<Song> _savedSongs(String key) {
    final byId = {for (final song in songs) song.id: song};
    return ids(key).map((id) => byId[id]).whereType<Song>().toList();
  }

  List<Widget> _favorites() {
    final saved = _savedSongs('favorites');
    final visible = saved.where((s) => s.matches(favoriteSearch.text)).toList();
    if (favoriteSort == 'title') {
      visible.sort(
        (a, b) => a.title.toLowerCase().compareTo(b.title.toLowerCase()),
      );
    } else if (favoriteSort == 'difficulty') {
      visible.sort((a, b) => (a.difficulty ?? 4).compareTo(b.difficulty ?? 4));
    }
    return [
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                runSpacing: 8,
                children: [
                  Text(
                    t(
                      '我的收藏 · ${saved.length} 首',
                      '我的收藏 · ${saved.length} 首',
                      'Favorites · ${saved.length}',
                      'お気に入り · ${saved.length} 曲',
                    ),
                    style: const TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 20,
                    ),
                  ),
                  _pageLink(
                    t('最近浏览', '最近瀏覽', 'Recent', '最近見た曲'),
                    _showRecent,
                    compact: true,
                    icon: Icons.history_rounded,
                  ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                t(
                  '收藏保存在这台设备上，所有账号共享。清除应用数据后，收藏也会被删除。',
                  '收藏儲存在這台裝置上，所有帳號共享。清除應用程式資料後，收藏也會被刪除。',
                  'Favorites are shared by all accounts on this device. Clearing app data removes them.',
                  'お気に入りは端末内の全アカウントで共有されます。アプリのデータを消去すると削除されます。',
                ),
                style: _supportingText,
              ),
              const SizedBox(height: 12),
              if (saved.isEmpty)
                _softPanel(
                  Column(
                    children: [
                      Image.asset(
                        'assets/yuno/heart.webp',
                        width: 112,
                        height: 112,
                        excludeFromSemantics: true,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        t(
                          '点一下曲目旁的爱心，喜欢的谱面就会出现在这里。',
                          '點一下曲目旁的愛心，喜歡的譜面就會出現在這裡。',
                          'Tap the heart by a score to save it here.',
                          '曲の横にあるハートを押すと、ここに表示されます。',
                        ),
                        style: _supportingText.copyWith(
                          fontSize: 16,
                          height: 1.5,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 16),
                      _toolLink(
                        t('去曲库找歌 →', '去曲庫找歌 →', 'Browse songs →', '曲を探す →'),
                        () => change(() => section = 0),
                        primary: true,
                      ),
                    ],
                  ),
                )
              else ...[
                Row(
                  spacing: 8,
                  children: [
                    Expanded(
                      child: TextField(
                        key: const ValueKey('favorite-search'),
                        controller: favoriteSearch,
                        onChanged: (_) => change(() {}),
                        textInputAction: TextInputAction.search,
                        decoration: _textInput(
                          hint: t(
                            '搜索收藏的曲名、作者或标签',
                            '搜尋收藏的曲名、作者或標籤',
                            'Search favorites',
                            'お気に入りを検索',
                          ),
                          suffix: favoriteSearch.text.isEmpty
                              ? null
                              : IconButton(
                                  onPressed: () => change(favoriteSearch.clear),
                                  icon: const Icon(
                                    Icons.close_rounded,
                                    size: 18,
                                  ),
                                  tooltip: t('清空', '清空', 'Clear', 'クリア'),
                                ),
                        ),
                      ),
                    ),
                    _SelectPill(
                      label: t('排序', '排序', 'Sort', '並べ替え'),
                      value: favoriteSort,
                      options: {
                        'saved': t('按收藏时间', '按收藏時間', 'Recently saved', '追加順'),
                        'title': t('按曲名', '按曲名', 'Title', '曲名順'),
                        'difficulty': t('按难度', '按難度', 'Difficulty', '難易度順'),
                      },
                      onChanged: (key) => change(() => favoriteSort = key),
                    ),
                  ],
                ),
                if (visible.isEmpty)
                  _emptySongList(
                    t('没有找到匹配的收藏', '沒有找到匹配的收藏', 'No matching favorites', '該当する曲がありません'),
                    illustration: 'assets/yuno/search.webp',
                  ),
              ],
            ],
          ),
        ),
      ),
      SliverPadding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
        sliver: songGrid(visible),
      ),
    ];
  }

  void _showRecent() {
    page(
      Backdrop(
        child: Scaffold(
          backgroundColor: Colors.transparent,
          body: SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 1024),
                child: ListenableBuilder(
                  listenable: changes,
                  builder: (ctx, _) {
                    final recent = _savedSongs('recent');
                    return CustomScrollView(
                      slivers: [
                        const SliverToBoxAdapter(child: BuntingBar()),
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
                            child: _PageIntro(
                              title: t('最近浏览', '最近瀏覽', 'Recent', '最近見た曲'),
                              back: t('← 我的曲谱', '← 我的曲譜', '← My music', '← マイ楽譜'),
                              onBack: () => Navigator.pop(ctx),
                              badge: pill(
                                t(
                                  '${recent.length} 首',
                                  '${recent.length} 首',
                                  '${recent.length} songs',
                                  '${recent.length} 曲',
                                ),
                              ),
                            ),
                          ),
                        ),
                        if (recent.isEmpty)
                          SliverToBoxAdapter(
                            child: _emptySongList(
                              t('这里还没有曲目', '這裡還沒有曲目', 'No songs here yet', '曲がありません'),
                              illustration: 'assets/yuno/search.webp',
                            ),
                          ),
                        SliverPadding(
                          padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
                          sliver: songGrid(recent),
                        ),
                      ],
                    );
                  },
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _renameUsername() async {
    final currentName = api.username;
    if (currentName == null) return;
    final updated = await showDialog<bool>(
      context: context,
      builder: (_) => _RenameUsernameDialog(home: this, initial: currentName),
    );
    if (updated == true && mounted) {
      notice(t('用户名已更新', '使用者名稱已更新', 'Username updated', 'ユーザー名を更新しました'));
      unawaited(sync(manual: true));
    }
  }
}

class _RenameUsernameDialog extends StatefulWidget {
  const _RenameUsernameDialog({required this.home, required this.initial});
  final _RecorderPageState home;
  final String initial;

  @override
  State<_RenameUsernameDialog> createState() => _RenameUsernameDialogState();
}

class _RenameUsernameDialogState extends State<_RenameUsernameDialog> {
  late final ctrl = TextEditingController(text: widget.initial);
  bool syncAuthor = true;
  bool saving = false;
  String? err;

  @override
  void dispose() {
    ctrl.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final next = ctrl.text.trim();
    if (next.isEmpty) return;
    setState(() {
      saving = true;
      err = null;
    });
    try {
      await widget.home.api.request('PATCH', 'auth/username', {
        'username': next,
        'sync_author': syncAuthor,
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          saving = false;
          err = widget.home.apiError(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.home.t;
    return AlertDialog(
      scrollable: true,
      backgroundColor: cream,
      surfaceTintColor: Colors.transparent,
      insetPadding: const EdgeInsets.all(16),
      title: Text(
        t('修改用户名', '修改使用者名稱', 'Change username', 'ユーザー名を変更'),
        style: _subheading.copyWith(fontSize: 18),
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(t('新用户名', '新的使用者名稱', 'New username', '新しいユーザー名'), style: _fieldLabel),
          const SizedBox(height: 4),
          TextField(
            controller: ctrl,
            autofocus: true,
            onSubmitted: (_) => saving ? null : _save(),
            decoration: _textInput(
              hint: t('2–24 位', '2–24 位', '2–24 characters', '2〜24文字'),
            ),
          ),
          const SizedBox(height: 8),
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: syncAuthor,
            onChanged: saving
                ? null
                : (v) => setState(() => syncAuthor = v ?? true),
            title: Text(
              t(
                '同步更新我名下同署名的已发布谱面',
                '同步更新我名下同署名的已發布譜面',
                'Also update matching author name on my songs',
                '投稿曲の作者名も同期更新する',
              ),
              style: const TextStyle(fontSize: 13),
            ),
          ),
          Text(
            t(
              '修改后，下次登录请使用新用户名（或已绑定的邮箱）。',
              '修改後，下次登入請使用新的使用者名稱（或已綁定的電子信箱）。',
              'Use your new name or registered email the next time you sign in.',
              '次回は新しい名前か登録メールでログインしてください。',
            ),
            style: _fieldLabel,
          ),
          if (err != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                err!,
                style: const TextStyle(
                  color: danger,
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: saving ? null : () => Navigator.pop(context, false),
          child: Text(t('取消', '取消', 'Cancel', 'キャンセル')),
        ),
        FilledButton(
          onPressed: saving ? null : _save,
          child: Text(t('保存', '儲存', 'Save', '保存')),
        ),
      ],
    );
  }
}
