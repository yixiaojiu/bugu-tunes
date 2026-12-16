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
    return Backdrop(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: SafeArea(
          bottom: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 720),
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
        bottomNavigationBar: DecoratedBox(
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
                          },
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Badge(
                                isLabelVisible: i == 3 && unreadUpdate,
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
