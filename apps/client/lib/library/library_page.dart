part of '../main.dart';

extension _Library on _RecorderPageState {
  List<String> get levels => [
    t('全部难度', 'All levels', '全レベル'),
    t('入门', 'Easy', '入門'),
    t('进阶', 'Medium', '中級'),
    t('挑战', 'Hard', '上級'),
  ];
  Map<String, String> get sources => {
    'all': t('全部来源', 'All sources', 'すべて'),
    'builtin': t('内置', 'Built-in', '収録曲'),
    'player': t('站内投稿', 'Community', '投稿曲'),
  };
  void filters(List<Song> items) {
    final tags = items.expand((s) => s.tags).toSet().toList()..sort();
    var src = source;
    var level = difficulty;
    var chosen = tag;
    showPanel(t('筛选', 'Filters', '絞り込み'), [
      StatefulBuilder(
        builder: (ctx, update) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Wrap(
              spacing: 6,
              children: [
                for (final e in sources.entries)
                  ChoiceChip(
                    label: Text(e.value),
                    selected: e.key == src,
                    onSelected: (_) => update(() => src = e.key),
                  ),
              ],
            ),
            Wrap(
              spacing: 6,
              children: [
                for (var n = 0; n < levels.length; n++)
                  ChoiceChip(
                    label: Text(levels[n]),
                    selected: (level ?? 0) == n,
                    onSelected: (_) => update(() => level = n == 0 ? null : n),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              children: [
                for (final name in tags)
                  FilterChip(
                    label: Text(name),
                    selected: name == chosen,
                    onSelected: (v) => update(() => chosen = v ? name : null),
                  ),
              ],
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                TextButton(
                  onPressed: () => update(() {
                    src = 'all';
                    level = null;
                    chosen = null;
                  }),
                  child: Text(t('重置', 'Reset', 'リセット')),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: FilledButton(
                    onPressed: () {
                      change(() {
                        source = src;
                        difficulty = level;
                        tag = chosen;
                      });
                      Navigator.pop(ctx);
                    },
                    child: Text(t('完成', 'Done', '完了')),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    ]);
  }

  Widget libraryPage() {
    final public = songs.where((s) => !s.local).toList();
    final filtering = source != 'all' || difficulty != null || tag != null;
    final searching = search.text.trim().isNotEmpty || filtering;
    final results = searching
        ? searchSongs(
            public.where(
              (s) =>
                  (source == 'all' ||
                      (source == 'builtin') == s.owner.isEmpty) &&
                  (difficulty == null || s.difficulty == difficulty) &&
                  (tag == null || s.tags.contains(tag)),
            ),
            search.text,
          )
        : dailySongs(public, DateTime.now());
    final count = searching || expanded
        ? results.length
        : math.min(12, results.length);
    final failed = catalog.errors.any((f) => f != Feed.version);
    return RefreshIndicator(
      onRefresh: () => sync(manual: true),
      child: CustomScrollView(
        controller: scroll,
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(18, 14, 18, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(
                        Icons.star_rounded,
                        color: Color(0xffe98731),
                        size: 31,
                      ),
                      const SizedBox(width: 5),
                      Expanded(
                        child: Text(
                          t('布谷琴谱', 'Bugu Tunes', '布谷楽譜'),
                          style: const TextStyle(
                            fontSize: 26,
                            fontWeight: FontWeight.w900,
                            letterSpacing: -.6,
                          ),
                        ),
                      ),
                      TextButton.icon(
                        onPressed: instrumentGuide,
                        style: TextButton.styleFrom(
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          foregroundColor: ink,
                        ),
                        icon: const Icon(Icons.menu_book_rounded, size: 18),
                        label: Text(t('弹奏指南', 'Guide', 'ガイド')),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Material(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    child: Row(
                      children: [
                        const SizedBox(width: 15),
                        const Icon(Icons.search_rounded, color: softInk),
                        const SizedBox(width: 10),
                        Expanded(
                          child: TextField(
                            controller: search,
                            onChanged: (_) => change(() {}),
                            textInputAction: TextInputAction.search,
                            decoration: InputDecoration(
                              filled: false,
                              border: InputBorder.none,
                              contentPadding: const EdgeInsets.symmetric(
                                vertical: 15,
                              ),
                              hintText: t(
                                '曲名、作者、标签',
                                'Title, author, tags',
                                '曲名・作者・タグ',
                              ),
                              hintStyle: const TextStyle(
                                fontSize: 15,
                                color: softInk,
                              ),
                            ),
                          ),
                        ),
                        if (search.text.isNotEmpty)
                          IconButton(
                            onPressed: () => change(search.clear),
                            icon: const Icon(Icons.close_rounded, size: 19),
                          ),
                        Container(
                          height: 22,
                          width: 1,
                          color: const Color(0xffe8dfe6),
                        ),
                        IconButton(
                          tooltip: t('筛选', 'Filters', '絞り込み'),
                          onPressed: () => filters(public),
                          icon: Badge(
                            isLabelVisible: filtering,
                            child: const Icon(Icons.tune_rounded),
                          ),
                        ),
                        const SizedBox(width: 4),
                      ],
                    ),
                  ),
                  if (filtering)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: InputChip(
                        label: Text(
                          [
                            if (source != 'all') sources[source]!,
                            if (difficulty != null) levels[difficulty!],
                            ?tag,
                          ].join(' · '),
                        ),
                        onDeleted: () => change(() {
                          source = 'all';
                          difficulty = null;
                          tag = null;
                        }),
                      ),
                    ),
                  if (failed)
                    TextButton.icon(
                      onPressed: () => sync(manual: true),
                      icon: const Icon(Icons.refresh),
                      label: Text(
                        t(
                          '曲库同步失败，点击重试',
                          'Library sync failed · Retry',
                          '同期失敗・再試行',
                        ),
                      ),
                    ),
                  if (public.isEmpty && syncing)
                    const Padding(
                      padding: EdgeInsets.all(36),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else if (results.isEmpty)
                    Padding(
                      padding: const EdgeInsets.all(32),
                      child: Text(
                        public.isEmpty
                            ? t(
                                '联网后可获取曲库。离线也能写谱和导入。',
                                'Connect to load songs. You can still create and import offline.',
                                '接続して曲を取得してください。オフラインでも作成・読込できます。',
                              )
                            : t('没有匹配的曲谱', 'No matches', '見つかりません'),
                        textAlign: TextAlign.center,
                      ),
                    ),
                ],
              ),
            ),
          ),
          SliverPadding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            sliver: SliverList.builder(
              itemCount: count,
              itemBuilder: (_, i) {
                final start = i == 0 || (!searching && i == 3);
                final tile = songTile(
                  results[i],
                  first: start,
                  last: i == count - 1 || (!searching && i == 2),
                );
                if (!start) return tile;
                return Column(
                  children: [
                    Padding(
                      padding: EdgeInsets.fromLTRB(3, i == 0 ? 22 : 14, 3, 10),
                      child: Row(
                        children: [
                          Icon(
                            searching
                                ? Icons.queue_music_rounded
                                : i == 0
                                ? Icons.fiber_new_rounded
                                : Icons.shuffle_rounded,
                            color: orange,
                            size: 21,
                          ),
                          const SizedBox(width: 7),
                          Expanded(
                            child: Text(
                              searching
                                  ? t('共 $count 首', '$count songs', '$count 曲')
                                  : i == 0
                                  ? t('最新上架', 'New arrivals', '新着')
                                  : t('今日轮换', 'Daily mix', '今日の曲'),
                              style: const TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    tile,
                  ],
                );
              },
            ),
          ),
          if (!searching && results.length > 12)
            SliverToBoxAdapter(
              child: Center(
                child: TextButton.icon(
                  onPressed: () => change(() => expanded = !expanded),
                  icon: Icon(expanded ? Icons.expand_less : Icons.expand_more),
                  label: Text(
                    expanded
                        ? t('收起', 'Show less', '閉じる')
                        : t(
                            '查看全部 ${results.length} 首',
                            'All ${results.length} songs',
                            '全 ${results.length} 曲を表示',
                          ),
                  ),
                ),
              ),
            ),
          const SliverToBoxAdapter(child: SizedBox(height: 16)),
        ],
      ),
    );
  }
}
