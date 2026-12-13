part of 'main.dart';

const softInk = Color(0xff806d86);
const sky = BoxDecoration(
  gradient: LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xffffe7cd), Color(0xffffeef0), Color(0xffebe3fd)],
  ),
);

Widget panel(List<Widget> items) => Material(
  color: const Color(0xeaffffff),
  borderRadius: BorderRadius.circular(22),
  clipBehavior: Clip.antiAlias,
  child: Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: items,
  ),
);

Widget heading(String title, [List<Widget> actions = const []]) => Row(
  children: [
    Expanded(
      child: Text(
        title,
        style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900),
      ),
    ),
    ...actions,
  ],
);

Widget rowLink(
  IconData icon,
  String title,
  VoidCallback onTap, {
  String? hint,
}) => ListTile(
  leading: Icon(icon, color: ink),
  title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
  subtitle: hint == null ? null : Text(hint),
  trailing: const Icon(Icons.chevron_right_rounded),
  onTap: onTap,
);

extension _Home on _RecorderPageState {
  Widget home() {
    final titles = [
      t('曲库', 'Library', '曲一覧'),
      t('创作', 'Create', '作成'),
      t('自动演奏', 'Auto-play', '自動演奏'),
      t('我的', 'Me', 'マイページ'),
    ];
    const icons = [
      Icons.library_music_rounded,
      Icons.edit_note_rounded,
      Icons.piano_rounded,
      Icons.person_rounded,
    ];
    return Scaffold(
      body: DecoratedBox(
        decoration: sky,
        child: SafeArea(
          bottom: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 720),
              child: IndexedStack(
                index: section,
                sizing: StackFit.expand,
                children: [
                  libraryPage(),
                  creationPage(),
                  performancePage(),
                  profilePage(),
                ],
              ),
            ),
          ),
        ),
      ),
      bottomNavigationBar: NavigationBar(
        height: 66,
        backgroundColor: const Color(0xfffffaf9),
        indicatorColor: const Color(0xffffd2b2),
        selectedIndex: section,
        onDestinationSelected: (i) {
          FocusManager.instance.primaryFocus?.unfocus();
          change(() => section = i);
        },
        destinations: [
          for (var i = 0; i < 4; i++)
            NavigationDestination(
              icon: Badge(
                isLabelVisible: i == 3 && updateAvailable,
                child: Icon(icons[i]),
              ),
              label: titles[i],
            ),
        ],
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
    change(() => section = 2);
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
    const radius = Radius.circular(20);
    return Padding(
      padding: EdgeInsets.only(bottom: last ? 8 : 0),
      child: Material(
        color: const Color(0xffFFFCFB),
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
                  indent: 16,
                  endIndent: 16,
                  height: 1,
                  color: Color(0xfff1eaf0),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 4, 10),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            s.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 16,
                              height: 1.25,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(height: 5),
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  [
                                    if (s.difficulty != null)
                                      levels[s.difficulty!],
                                    if (s.author.isNotEmpty) s.author,
                                    '${s.bpm} BPM',
                                  ].join(' · '),
                                  style: const TextStyle(
                                    color: softInk,
                                    fontSize: 12,
                                  ),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                s.duration,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: softInk,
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
                            color: saved
                                ? const Color(0xffdf5272)
                                : const Color(0xffa894aa),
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
    );
  }
}
