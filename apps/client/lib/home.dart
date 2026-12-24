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
      t('曲库', 'Library', '曲一覧'),
      t('自动演奏', 'Auto-play', '自動演奏'),
      t('创作', 'Create', '作成'),
      t('我的', 'Me', 'マイページ'),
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
                      maxWidth: desktopNav ? 1080 : 720,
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
                                      isLabelVisible: i == 3 && (unreadUpdate || unreadAnnouncements.isNotEmpty),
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
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 1080),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 6, 18, 8),
          child: Row(
            children: [
              InkWell(
                borderRadius: BorderRadius.circular(18),
                onTap: () => change(() => section = 0),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Transform.rotate(
                      angle: -.08,
                      child: Container(
                        padding: const EdgeInsets.all(2.5),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(15),
                          color: Colors.white,
                          boxShadow: const [
                            BoxShadow(color: keyShadow, offset: Offset(0, 3)),
                          ],
                        ),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(12),
                          child: Image.asset(
                            'assets/yuno.webp',
                            width: 38,
                            height: 38,
                            excludeFromSemantics: true,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Text(
                      appName(context),
                      style: const TextStyle(
                        fontSize: 23,
                        fontWeight: FontWeight.w900,
                        letterSpacing: -.4,
                      ),
                    ),
                    const SizedBox(width: 4),
                    const Icon(Icons.star_rounded, color: sunny, size: 18),
                  ],
                ),
              ),
              const Spacer(),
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
              const Spacer(),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (updateAvailable) ...[
                    Tooltip(
                      message:
                          '${t('发现新版本', 'Update available', '新バージョン')} v${catalog.release!.version}',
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
                  if (compact)
                    IconButton(
                      visualDensity: iconDensity,
                      tooltip: t('弹奏指南', 'Guide', 'ガイド'),
                      onPressed: instrumentGuide,
                      icon: const Icon(
                        Icons.menu_book_rounded,
                        size: 20,
                        color: orange,
                      ),
                    )
                  else ...[
                    Material(
                      color: const Color(0xbfffffff),
                      shape: const StadiumBorder(
                        side: BorderSide(color: Colors.white),
                      ),
                      child: InkWell(
                        customBorder: const StadiumBorder(),
                        onTap: instrumentGuide,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 7,
                          ),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.menu_book_rounded,
                                size: 16,
                                color: orange,
                              ),
                              const SizedBox(width: 5),
                              Text(
                                t('弹奏指南', 'Guide', 'ガイド'),
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                  ],
                  IconButton(
                    visualDensity: iconDensity,
                    tooltip: t('公告', 'Announcements', 'お知らせ'),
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
                    tooltip: t('刷新曲库', 'Refresh songs', '曲一覧を更新'),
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
                    tooltip: t('设置', 'Settings', '設定'),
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

  /// 与网站 SongCard 一致的马卡龙配色卡片（用于桌面端多列曲库网格）。
  Widget songCard(
    Song s, {
    required int index,
    bool isNew = false,
    VoidCallback? tap,
  }) {
    final saved = ids('favorites').contains(s.id);
    final tint = webCardTints[index % webCardTints.length];
    return DecoratedBox(
      decoration: BoxDecoration(
        color: tint,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: Colors.white, width: 1.2),
        boxShadow: const [
          BoxShadow(color: Color(0x16624f68), offset: Offset(0, 3)),
        ],
      ),
      child: Material(
        type: MaterialType.transparency,
        borderRadius: BorderRadius.circular(24),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: tap ?? () => detail(s),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 12, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        children: [
                          instrumentBadge(
                            s.instrument,
                            instrumentName(s.instrument),
                          ),
                          if (isNew)
                            pill(
                              t('最新', 'New', '新着'),
                              color: const Color(0xffffddc7),
                            ),
                          if (s.owner.isNotEmpty)
                            pill(
                              t('玩家投稿', 'Community', '投稿曲'),
                              color: const Color(0xffdff5e8),
                            ),
                          if (s.local)
                            pill(
                              t('本机谱面', 'Local', '端末'),
                              color: lilac.withValues(alpha: .3),
                            ),
                        ],
                      ),
                    ),
                    Material(
                      color: const Color(0xccffffff),
                      shape: const CircleBorder(),
                      child: InkWell(
                        customBorder: const CircleBorder(),
                        onTap: () => action('favorite', s.id),
                        child: Padding(
                          padding: const EdgeInsets.all(7),
                          child: Icon(
                            saved
                                ? Icons.favorite_rounded
                                : Icons.favorite_outline_rounded,
                            color: saved ? danger : const Color(0xffc3b3c5),
                            size: 18,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  s.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 17,
                    height: 1.25,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                if (s.subtitle.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 3),
                    child: Text(
                      s.subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        color: softInk,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                const Spacer(),
                if (s.tags.isNotEmpty) ...[
                  Wrap(
                    spacing: 5,
                    runSpacing: 4,
                    children: [
                      for (final tagName in s.tags.take(3))
                        pill(tagName, color: const Color(0xccffffff)),
                    ],
                  ),
                  const SizedBox(height: 8),
                ],
                Row(
                  children: [
                    if (s.difficulty != null) ...[
                      stars(s.difficulty!, size: 15),
                      const SizedBox(width: 8),
                    ],
                    Expanded(
                      child: Text(
                        [
                          if ((s.owner.isNotEmpty || s.local) &&
                              s.author.isNotEmpty)
                            s.author,
                          '${s.bpm} BPM',
                          if (s.instrument == Instrument.musicTiles)
                            t(
                              "${s.notes.length} 块地砖",
                              "${s.notes.length} tiles",
                              "タイル ${s.notes.length} 枚",
                            )
                          else
                            s.duration,
                        ].join(' · '),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: softInk,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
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
                            tooltip: t('收藏', 'Favorite', 'お気に入り'),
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
