part of 'main.dart';

Widget panel(List<Widget> items) => cushion(
  Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: items),
);

Widget rowLink(
  IconData icon,
  String title,
  VoidCallback onTap, {
  String? hint,
  Color tint = peach,
}) => ListTile(
  leading: Container(
    width: 38,
    height: 38,
    decoration: BoxDecoration(
      color: tint.withValues(alpha: .18),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Icon(icon, color: Color.lerp(tint, ink, .35), size: 21),
  ),
  title: Text(title),
  subtitle: hint == null ? null : Text(hint),
  trailing: const Icon(Icons.chevron_right_rounded, color: softInk),
  onTap: onTap,
);

/// 曲目在列表里的固定颜色：同一首歌每次出现都是同一个音的颜色。
Color songColor(Song s) =>
    noteColors[s.id.codeUnits.fold(0, (a, b) => a + b) % noteColors.length];

extension _Home on _RecorderPageState {
  Widget home() {
    final titles = [
      t('曲库', '曲庫', 'Library', '曲一覧'),
      t('自动演奏', '自動演奏', 'Auto-play', '自動演奏'),
      t('创作', '創作', 'Create', '作成'),
      t('我的', '我的', 'Me', 'マイページ'),
    ];
    const icons = [
      Icons.library_music_rounded,
      Icons.piano_rounded,
      Icons.edit_note_rounded,
      Icons.person_rounded,
    ];
    final width = MediaQuery.sizeOf(context).width;
    final desktopNav = isDesktopPlatform && width >= 740;
    return Backdrop(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
          bottom: false,
          child: Column(
            children: [
              if (desktopNav) ...[
                const BuntingBar(),
                _desktopHeader(titles, icons),
              ],
              Expanded(
                child: Center(
                  child: ConstrainedBox(
                    constraints: BoxConstraints(
                      maxWidth: section == 0
                          ? 1024
                          : desktopNav
                          ? 1080
                          : 720,
                    ),
                    child: IndexedStack(
                      index: section,
                      sizing: StackFit.expand,
                      children: [
                        libraryPage(),
                        performancePage(),
                        creationPage(),
                        profilePage(),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        bottomNavigationBar: desktopNav
            ? null
            : DecoratedBox(
                decoration: const BoxDecoration(
                  color: Color(0xf5fffaf6),
                  border: Border(top: BorderSide(color: Colors.white)),
                ),
                child: SafeArea(
                  top: false,
                  child: SizedBox(
                    height: 60,
                    child: Row(
                      children: [
                        for (var i = 0; i < titles.length; i++)
                          Expanded(
                            child: Semantics(
                              selected: section == i,
                              button: true,
                              child: InkResponse(
                                onTap: () {
                                  FocusManager.instance.primaryFocus?.unfocus();
                                  change(() => section = i);
                                  if (i == 1 && isWindowsPlatform) {
                                    unawaited(winAction('winStatus'));
                                  }
                                },
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Badge(
                                      isLabelVisible:
                                          i == 3 &&
                                          (unreadUpdate ||
                                              isDesktopPlatform &&
                                                  unreadAnnouncements
                                                      .isNotEmpty),
                                      child: Icon(
                                        icons[i],
                                        size: 26,
                                        color: section == i
                                            ? peachDeep
                                            : const Color(0xffb6a6b9),
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    FittedBox(
                                      fit: BoxFit.scaleDown,
                                      child: Text(
                                        titles[i],
                                        maxLines: 1,
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: section == i
                                              ? FontWeight.w900
                                              : FontWeight.w700,
                                          color: section == i ? ink : softInk,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
      ),
    );
  }

  /// 与网站顶部导航风格一致的桌面端头部栏（不含管理员入口）。
  Widget _desktopHeader(List<String> titles, List<IconData> icons) {
    final width = MediaQuery.sizeOf(context).width;
    final compact = width < 920;
    final tight = width < 820;
    final iconDensity = compact ? VisualDensity.compact : null;
    final user = api.username;
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 1024),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 6, 16, 8),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(4),
                decoration: ShapeDecoration(
                  color: const Color(0xa6ffffff),
                  shape: const StadiumBorder(
                    side: BorderSide(color: Colors.white),
                  ),
                  shadows: const [
                    BoxShadow(color: Color(0x14694465), offset: Offset(0, 3)),
                  ],
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    for (var i = 0; i < titles.length; i++)
                      Semantics(
                        selected: section == i,
                        button: true,
                        child: InkWell(
                          borderRadius: BorderRadius.circular(24),
                          onTap: () {
                            FocusManager.instance.primaryFocus?.unfocus();
                            change(() => section = i);
                            if (i == 1 && isWindowsPlatform) {
                              unawaited(winAction('winStatus'));
                            }
                          },
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 140),
                            padding: EdgeInsets.symmetric(
                              horizontal: compact ? 10 : 14,
                              vertical: 7,
                            ),
                            decoration: ShapeDecoration(
                              color: section == i ? ink : Colors.transparent,
                              shape: const StadiumBorder(),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Badge(
                                  isLabelVisible:
                                      i == 3 &&
                                      (unreadUpdate ||
                                          unreadAnnouncements.isNotEmpty),
                                  child: Icon(
                                    icons[i],
                                    size: 17,
                                    color: section == i ? Colors.white : ink,
                                  ),
                                ),
                                const SizedBox(width: 6),
                                Text(
                                  titles[i],
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w900,
                                    color: section == i ? Colors.white : ink,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  spacing: 8,
                  children: [
                    _SelectPill(
                      label: t('语言', '語言', 'Language', '言語'),
                      value: lang,
                      options: languages,
                      icon: Icons.language_rounded,
                      onChanged: (key) => action('language', key),
                    ),
                    if (section != 3)
                      Flexible(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 156),
                          child: _toolLink(
                            user ??
                                t(compact ? '登录' : '创作者登录', compact ? '登入' : '創作者登入', 'Sign in', 'ログイン'),
                            user == null
                                ? login
                                : () => change(() => section = 3),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 6),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (updateAvailable) ...[
                    Tooltip(
                      message:
                          '${t('发现新版本', '發現新版本', 'Update available', '新バージョン')} v${catalog.release!.version}',
                      child: Material(
                        color: const Color(0xfffff0c8),
                        shape: const StadiumBorder(
                          side: BorderSide(color: Colors.white),
                        ),
                        child: InkWell(
                          customBorder: const StadiumBorder(),
                          onTap: showRelease,
                          child: Padding(
                            padding: EdgeInsets.symmetric(
                              horizontal: tight ? 8 : 11,
                              vertical: 7,
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.system_update_rounded,
                                  size: 16,
                                  color: peachDeep,
                                ),
                                if (!tight) ...[
                                  const SizedBox(width: 5),
                                  Text(
                                    'v${catalog.release!.version}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w900,
                                      color: peachDeep,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                  ],
                  IconButton(
                    visualDensity: iconDensity,
                    tooltip: t('公告', '公告', 'Announcements', 'お知らせ'),
                    onPressed: showAnnouncements,
                    icon: Badge(
                      isLabelVisible: unreadAnnouncements.isNotEmpty,
                      child: const Icon(
                        Icons.notifications_none_rounded,
                        size: 20,
                      ),
                    ),
                  ),
                  IconButton(
                    visualDensity: iconDensity,
                    tooltip: t('刷新曲库', '重新整理曲庫', 'Refresh songs', '曲一覧を更新'),
                    onPressed: syncing ? null : () => sync(manual: true),
                    icon: syncing
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.refresh_rounded, size: 20),
                  ),
                  IconButton(
                    visualDensity: iconDensity,
                    tooltip: t('设置', '設定', 'Settings', '設定'),
                    onPressed: settings,
                    icon: Badge(
                      isLabelVisible: unreadUpdate,
                      child: const Icon(Icons.settings_outlined, size: 20),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  // 每一行按最高的卡片对齐。只构建视口附近的行，长标题、标签可自然换行。
  Widget songGrid(
    List<Song> items, {
    int latest = 0,
    bool manage = false,
    ValueChanged<String>? onTag,
  }) => _cardRows(
    items.length,
    (i) => songCard(
      items[i],
      index: i,
      isNew: i < latest,
      manage: manage,
      onTag: onTag,
    ),
  );

  Widget _cardRows(
    int count,
    Widget Function(int) card, {
    int maxColumns = 3,
  }) => SliverLayoutBuilder(
    builder: (context, constraints) {
      final columns = maxColumns == 3 && constraints.crossAxisExtent >= 992
          ? 3
          : constraints.crossAxisExtent >= 608
          ? 2
          : 1;
      return SliverList.separated(
        itemCount: (count / columns).ceil(),
        separatorBuilder: (_, _) => const SizedBox(height: 16),
        itemBuilder: (_, row) {
          if (columns == 1) return card(row);
          return IntrinsicHeight(
            child: Row(
              spacing: 16,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (var i = row * columns; i < (row + 1) * columns; i++)
                  Expanded(
                    child: i < count ? card(i) : const SizedBox.shrink(),
                  ),
              ],
            ),
          );
        },
      );
    },
  );

  Widget songCard(
    Song s, {
    required int index,
    bool isNew = false,
    bool manage = false,
    ValueChanged<String>? onTag,
  }) {
    final saved = ids('favorites').contains(s.id);
    final submitter = s.submitter;
    const muted = Color(0xa64b3a55);
    const small = TextStyle(
      fontSize: 12,
      height: 16 / 12,
      fontWeight: FontWeight.w700,
      color: muted,
    );
    Widget tag(
      String name, {
      Color color = const Color(0xb34b3a55),
      Color background = const Color(0xccffffff),
    }) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: ShapeDecoration(
        color: background,
        shape: const StadiumBorder(),
      ),
      child: Text(name, style: small.copyWith(color: color)),
    );
    return Container(
      decoration: BoxDecoration(
        color: webCardTints[index % webCardTints.length],
        borderRadius: BorderRadius.circular(24),
        border: Border.all(
          color: Colors.white,
          strokeAlign: BorderSide.strokeAlignOutside,
        ),
        boxShadow: const [
          BoxShadow(color: Color(0x10624f68), offset: Offset(0, 3)),
        ],
      ),
      child: Material(
        type: MaterialType.transparency,
        borderRadius: BorderRadius.circular(24),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          fit: StackFit.passthrough,
          children: [
            InkWell(
              onTap: () => detail(s),
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(right: 36, bottom: 16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            s.title,
                            style: const TextStyle(
                              fontSize: 20,
                              height: 1.375,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          if (s.subtitle.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(
                              s.subtitle,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 14,
                                height: 20 / 14,
                                color: muted,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            if (isNew)
                              tag(
                                t('最新', '最新', 'New', '新着'),
                                color: const Color(0xff963c15),
                                background: const Color(0xffffddc7),
                              ),
                            instrumentBadge(
                              s.instrument,
                              instrumentName(s.instrument),
                            ),
                            if (partners.containsKey(s.id))
                              tag(
                                t('♫ 合奏', '♫ 合奏', '♫ Duet', '♫ 合奏'),
                                color: const Color(0xff6e479e),
                                background: const Color(0xffeee5ff),
                              ),
                            if (s.difficulty != null)
                              Padding(
                                padding: const EdgeInsets.only(right: 4),
                                child: Semantics(
                                  label: t(
                                    '难度 ${s.difficulty} 星',
                                    '難度 ${s.difficulty} 星',
                                    'Level ${s.difficulty}',
                                    '難易度 ${s.difficulty}',
                                  ),
                                  child: stars(s.difficulty!, size: 16),
                                ),
                              ),
                            for (final name in s.tags)
                              if (onTag == null)
                                tag(name)
                              else
                                InkWell(
                                  onTap: () => onTag(name),
                                  customBorder: const StadiumBorder(),
                                  child: tag(name),
                                ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 4,
                          children: [
                            Text('${s.bpm} BPM', style: small),
                            if (s.instrument == Instrument.musicTiles)
                              Text(
                                t(
                                  '${s.notes.length} 块地砖',
                                  '${s.notes.length} 塊地磚',
                                  '${s.notes.length} tiles',
                                  'タイル ${s.notes.length} 枚',
                                ),
                                style: small,
                              ),
                            if (s.author.isNotEmpty && s.author != submitter)
                              Text(
                                t(
                                  '整理 · ${s.author}',
                                  '整理 · ${s.author}',
                                  'Arranged by · ${s.author}',
                                  '編曲 · ${s.author}',
                                ),
                                style: small,
                              ),
                            if (submitter.isNotEmpty)
                              Text(
                                t(
                                  '投稿 · $submitter',
                                  '投稿 · $submitter',
                                  'Submitted by · $submitter',
                                  '投稿 · $submitter',
                                ),
                                style: small.copyWith(
                                  color: const Color(0xff267155),
                                ),
                              ),
                          ],
                        ),
                        if (manage && s.local) ...[
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              _pageLink(
                                t('编辑与投稿', '編輯與投稿', 'Edit & submit', '編集・投稿'),
                                () => edit(initial: s.payload, localId: s.id),
                                compact: true,
                              ),
                              _pageLink(
                                t('分享 JSON', '分享 JSON', 'Share JSON', 'JSON 共有'),
                                () {
                                  controls.invokeMethod<void>(
                                    'share',
                                    buildSongExportJson(s),
                                  );
                                  if (isWindowsPlatform) {
                                    notice(
                                      t(
                                        '已复制谱面 JSON',
                                        '已複製譜面 JSON',
                                        'Score JSON copied',
                                        '楽譜 JSON をコピーしました',
                                      ),
                                    );
                                  }
                                },
                                compact: true,
                              ),
                              _pageLink(
                                t('删除', '刪除', 'Delete', '削除'),
                                () => deleteSong(s),
                                compact: true,
                              ),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
            ),
            Positioned(
              right: 12,
              top: 12,
              child: Tooltip(
                message: saved
                    ? t(
                        '取消收藏《${s.title}》',
                        '取消收藏《${s.title}》',
                        'Remove ${s.title} from favorites',
                        '${s.title}をお気に入りから外す',
                      )
                    : t(
                        '收藏《${s.title}》',
                        '收藏《${s.title}》',
                        'Add ${s.title} to favorites',
                        '${s.title}をお気に入りに追加',
                      ),
                child: _roundAction(
                  saved
                      ? Icons.favorite_rounded
                      : Icons.favorite_outline_rounded,
                  color: saved
                      ? const Color(0xffe94e7e)
                      : ink.withValues(alpha: .5),
                  onTap: () => action('favorite', s.id),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<T?> page<T>(Widget child) =>
      Navigator.push<T>(context, MaterialPageRoute(builder: (_) => child));

  Future<void> perform(Song song) async {
    await audio.stop();
    if (player['song'] != song.id) await select(song);
    if (!mounted) return;
    Navigator.of(context).popUntil((route) => route.isFirst);
    change(() => section = 1);
  }

  Future<void> detail(Song song) async {
    FocusManager.instance.primaryFocus?.unfocus();
    await action('view', song.id);
    if (!mounted) return;
    await page(_SongPage(home: this, song: song));
    await audio.stop();
  }

  Widget songTile(
    Song s, {
    VoidCallback? tap,
    Widget? actionIcon,
    bool first = true,
    bool last = true,
  }) {
    final saved = ids('favorites').contains(s.id);
    const radius = Radius.circular(24);
    final color = songColor(s);
    return Padding(
      padding: EdgeInsets.only(bottom: last ? 10 : 0),
      child: Container(
        decoration: BoxDecoration(
          color: const Color(0xf2ffffff),
          borderRadius: BorderRadius.vertical(
            top: first ? radius : Radius.zero,
            bottom: last ? radius : Radius.zero,
          ),
          boxShadow: last
              ? const [
                  BoxShadow(color: Color(0x1a694465), offset: Offset(0, 4)),
                ]
              : null,
        ),
        child: Material(
          type: MaterialType.transparency,
          borderRadius: BorderRadius.vertical(
            top: first ? radius : Radius.zero,
            bottom: last ? radius : Radius.zero,
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: tap ?? () => detail(s),
            child: Column(
              children: [
                if (!first)
                  const Divider(
                    indent: 70,
                    endIndent: 16,
                    height: 1,
                    color: Color(0xfff3e9ee),
                  ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 10, 4, 10),
                  child: Row(
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: color.withValues(alpha: .2),
                          shape: BoxShape.circle,
                        ),
                        child: Text(
                          '♪',
                          style: TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w900,
                            color: Color.lerp(color, ink, .15),
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              s.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 16,
                                height: 1.3,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Row(
                              spacing: 6,
                              children: [
                                if (s.difficulty != null) stars(s.difficulty!),
                                // 内置曲目的作者都是本站，只给投稿和本机谱面标作者。
                                Expanded(
                                  child: Text(
                                    [
                                      instrumentName(s.instrument),
                                      if (s.owner.isNotEmpty || s.local)
                                        if (s.author.isNotEmpty) s.author,
                                      if (s.instrument == Instrument.musicTiles)
                                        t(
                                          "${s.notes.length} 块地砖",
                                          "${s.notes.length} 塊地磚",
                                          "${s.notes.length} tiles",
                                          "タイル ${s.notes.length} 枚",
                                        )
                                      else
                                        s.duration,
                                    ].join(' · '),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: softInk,
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      actionIcon ??
                          IconButton(
                            tooltip: t('收藏', '收藏', 'Favorite', 'お気に入り'),
                            icon: Icon(
                              saved
                                  ? Icons.favorite_rounded
                                  : Icons.favorite_outline_rounded,
                              color: saved ? danger : const Color(0xffc3b3c5),
                              size: 22,
                            ),
                            onPressed: () => action('favorite', s.id),
                          ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
