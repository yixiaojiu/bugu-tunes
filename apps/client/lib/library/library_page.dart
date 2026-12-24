part of '../main.dart';

Widget _emptySongList(String message, {String? illustration}) => Padding(
  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 28),
  child: Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      if (illustration != null) ...[
        Image.asset(
          illustration,
          height: 104,
          fit: BoxFit.contain,
          excludeFromSemantics: true,
        ),
        const SizedBox(height: 12),
      ],
      Text(
        message,
        textAlign: TextAlign.center,
        style: const TextStyle(color: softInk, fontWeight: FontWeight.w700),
      ),
    ],
  ),
);

extension _Library on _RecorderPageState {
  Map<String, String> get sources => {
    'all': t('全部来源', 'All sources', 'すべて'),
    'builtin': t('内置', 'Built-in', '収録曲'),
    'player': t('站内投稿', 'Community', '投稿曲'),
  };
  void filters(List<Song> items) {
    final tags = items.expand((s) => s.tags).toSet().toList()..sort();
    var src = source;
    var instrument = instrumentFilter;
    var level = difficulty;
    var chosen = tag;
    Widget label(String text) => Padding(
      padding: const EdgeInsets.fromLTRB(2, 14, 0, 8),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 13,
          color: softInk,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
    showPanel(t('筛选', 'Filters', '絞り込み'), [
      StatefulBuilder(
        builder: (ctx, update) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            label(t('乐器', 'Instrument', '楽器')),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final item in [null, ...Instrument.values])
                  ChoiceChip(
                    label: Text(
                      item == null
                          ? t('全部', 'All', 'すべて')
                          : instrumentName(item),
                    ),
                    selected: item == instrument,
                    onSelected: (_) => update(() => instrument = item),
                  ),
              ],
            ),
            label(t('来源', 'Source', '出典')),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final e in sources.entries)
                  ChoiceChip(
                    label: Text(e.value),
                    selected: e.key == src,
                    onSelected: (_) => update(() => src = e.key),
                  ),
              ],
            ),
            label(t('难度', 'Level', 'レベル')),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (var n = 0; n <= 3; n++)
                  ChoiceChip(
                    label: n == 0
                        ? Text(t('全部', 'All', 'すべて'))
                        : stars(n, size: 18),
                    selected: (level ?? 0) == n,
                    onSelected: (_) => update(() => level = n == 0 ? null : n),
                  ),
              ],
            ),
            label(t('标签', 'Tags', 'タグ')),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final name in tags)
                  ChoiceChip(
                    label: Text(name),
                    selected: name == chosen,
                    onSelected: (v) => update(() => chosen = v ? name : null),
                  ),
              ],
            ),
            const SizedBox(height: 22),
            Row(
              children: [
                TextButton(
                  onPressed: () => update(() {
                    src = 'all';
                    instrument = null;
                    level = null;
                    chosen = null;
                  }),
                  child: Text(t('重置', 'Reset', 'リセット')),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Chunky(
                    label: t('完成', 'Done', '完了'),
                    onPressed: () {
                      change(() {
                        source = src;
                        instrumentFilter = instrument;
                        difficulty = level;
                        tag = chosen;
                      });
                      Navigator.pop(ctx);
                    },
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
    final filtering =
        source != 'all' ||
        difficulty != null ||
        tag != null ||
        instrumentFilter != null;
    final searching = search.text.trim().isNotEmpty || filtering;
    final results = searching
        ? searchSongs(
            public.where(
              (s) =>
                  (source == 'all' ||
                      (source == 'builtin') == s.owner.isEmpty) &&
                  (difficulty == null || s.difficulty == difficulty) &&
                  (instrumentFilter == null ||
                      s.instrument == instrumentFilter) &&
                  (tag == null || s.tags.contains(tag)),
            ),
            search.text,
          )
        : dailySongs(public, DateTime.now());
    final count = searching || expanded
        ? results.length
        : math.min(12, results.length);
    final failed = catalog.errors.contains(Feed.builtin) || catalog.errors.contains(Feed.community);
    final width = MediaQuery.sizeOf(context).width;
    final desktopGrid = isDesktopPlatform && width >= 740;
    final desktopNav = isDesktopPlatform && width >= 740;
    final gridColumns = width >= 980 ? 3 : 2;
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
                  if (!desktopNav) ...[
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(2),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(16),
                            color: Colors.white,
                            boxShadow: const [
                              BoxShadow(color: keyShadow, offset: Offset(0, 3)),
                            ],
                          ),
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(14),
                            child: Image.asset(
                              'assets/yuno.webp',
                              width: 42,
                              height: 42,
                              excludeFromSemantics: true,
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: Alignment.centerLeft,
                            child: Text(
                              appName(context),
                              style: const TextStyle(
                                fontSize: 30,
                                height: 1.1,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Material(
                          color: const Color(0xbfffffff),
                          shape: const StadiumBorder(),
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
                                    size: 17,
                                    color: orange,
                                  ),
                                  const SizedBox(width: 5),
                                  Text(
                                    t('弹奏指南', 'Guide', 'ガイド'),
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                  ],
                  if (announcementBanner case final item?) announcementBar(item),
                  Container(
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(30),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x1a694465),
                          offset: Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        const SizedBox(width: 16),
                        const Icon(Icons.search_rounded, color: softInk),
                        const SizedBox(width: 8),
                        Expanded(
                          child: TextField(
                            controller: search,
                            onChanged: (_) => change(() {}),
                            textInputAction: TextInputAction.search,
                            style: const TextStyle(fontWeight: FontWeight.w700),
                            decoration: InputDecoration(
                              filled: false,
                              border: InputBorder.none,
                              focusedBorder: InputBorder.none,
                              contentPadding: const EdgeInsets.symmetric(
                                vertical: 15,
                              ),
                              hintText: t(
                                '曲名、作者、标签',
                                'Title, author, tags',
                                '曲名・作者・タグ',
                              ),
                            ),
                          ),
                        ),
                        if (search.text.isNotEmpty)
                          IconButton(
                            onPressed: () => change(search.clear),
                            icon: const Icon(
                              Icons.close_rounded,
                              size: 19,
                              color: softInk,
                            ),
                          ),
                        IconButton(
                          tooltip: t('筛选', 'Filters', '絞り込み'),
                          onPressed: () => filters(public),
                          icon: Badge(
                            isLabelVisible: filtering,
                            backgroundColor: peachDeep,
                            child: const Icon(Icons.tune_rounded, color: ink),
                          ),
                        ),
                        const SizedBox(width: 4),
                      ],
                    ),
                  ),
                  if (desktopGrid)
                    Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          for (final item in [null, ...Instrument.values])
                            ChoiceChip(
                              label: Text(
                                item == null
                                    ? t('全部乐器', 'All', 'すべて')
                                    : instrumentName(item),
                              ),
                              selected: item == instrumentFilter,
                              onSelected: (_) =>
                                  change(() => instrumentFilter = item),
                            ),
                          const SizedBox(width: 4),
                          for (final e in sources.entries)
                            ChoiceChip(
                              label: Text(e.value),
                              selected: e.key == source,
                              onSelected: (_) => change(() => source = e.key),
                            ),
                          const SizedBox(width: 4),
                          for (var n = 1; n <= 3; n++)
                            ChoiceChip(
                              label: stars(n, size: 15),
                              selected: difficulty == n,
                              onSelected: (v) =>
                                  change(() => difficulty = v ? n : null),
                            ),
                        ],
                      ),
                    ),
                  if (filtering)
                    Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: InputChip(
                          deleteIconColor: ink,
                          label: Text(
                            [
                              if (source != 'all') sources[source]!,
                              if (instrumentFilter != null)
                                instrumentName(instrumentFilter!),
                              if (difficulty != null) '★' * difficulty!,
                              ?tag,
                            ].join(' · '),
                          ),
                          onDeleted: () => change(() {
                            source = 'all';
                            instrumentFilter = null;
                            difficulty = null;
                            tag = null;
                          }),
                        ),
                      ),
                    ),
                  if (failed)
                    Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: cushion(
                        color: const Color(0xfffff1cf),
                        padding: const EdgeInsets.fromLTRB(16, 4, 6, 4),
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                t(
                                  '曲库同步失败，先显示上次的曲目',
                                  'Sync failed. Showing saved songs.',
                                  '同期に失敗しました。保存済みの曲を表示中',
                                ),
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            TextButton.icon(
                              onPressed: () => sync(manual: true),
                              icon: const Icon(Icons.refresh_rounded, size: 18),
                              label: Text(t('重试', 'Retry', '再試行')),
                            ),
                          ],
                        ),
                      ),
                    ),
                  if (public.isEmpty && syncing)
                    const Padding(
                      padding: EdgeInsets.all(36),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else if (results.isEmpty)
                    _emptySongList(
                      public.isEmpty
                          ? t(
                              '联网后可获取曲库。离线也能写谱和导入。',
                              'Connect to load songs. You can still create and import offline.',
                              '接続して曲を取得してください。オフラインでも作成・読込できます。',
                            )
                          : t('没有匹配的曲谱', 'No matches', '見つかりません'),
                      illustration:
                          searching && public.isNotEmpty && !syncing && !failed
                          ? 'assets/yuno/search.webp'
                          : null,
                    ),
                ],
              ),
            ),
          ),
          if (desktopGrid && count > 0) ...[
            if (searching) ...[
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: sectionTitle(
                    t('共 $count 首', '$count songs', '$count 曲'),
                    peach,
                  ),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 18),
                sliver: SliverGrid.builder(
                  itemCount: count,
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: gridColumns,
                    crossAxisSpacing: 14,
                    mainAxisSpacing: 14,
                    mainAxisExtent: 176,
                  ),
                  itemBuilder: (_, i) => songCard(results[i], index: i),
                ),
              ),
            ] else ...[
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: sectionTitle(
                    t('最新上架', 'New arrivals', '新着'),
                    sakura,
                  ),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 18),
                sliver: SliverGrid.builder(
                  itemCount: math.min(3, count),
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: gridColumns,
                    crossAxisSpacing: 14,
                    mainAxisSpacing: 14,
                    mainAxisExtent: 176,
                  ),
                  itemBuilder: (_, i) =>
                      songCard(results[i], index: i, isNew: true),
                ),
              ),
              if (count > 3) ...[
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: sectionTitle(
                      t('今日轮换', 'Daily mix', '今日の曲'),
                      sky,
                    ),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  sliver: SliverGrid.builder(
                    itemCount: count - 3,
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: gridColumns,
                      crossAxisSpacing: 14,
                      mainAxisSpacing: 14,
                      mainAxisExtent: 176,
                    ),
                    itemBuilder: (_, i) =>
                        songCard(results[i + 3], index: i + 3),
                  ),
                ),
              ],
            ],
          ] else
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
                      sectionTitle(
                        searching
                            ? t('共 $count 首', '$count songs', '$count 曲')
                            : i == 0
                            ? t('最新上架', 'New arrivals', '新着')
                            : t('今日轮换', 'Daily mix', '今日の曲'),
                        searching
                            ? peach
                            : i == 0
                            ? sakura
                            : const Color(0xff7cc2ff),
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
                child: Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Chunky(
                    tone: Tone.white,
                    height: 42,
                    fontSize: 14,
                    icon: expanded
                        ? Icons.expand_less_rounded
                        : Icons.expand_more_rounded,
                    label: expanded
                        ? t('收起', 'Show less', '閉じる')
                        : t(
                            '查看全部 ${results.length} 首',
                            'All ${results.length} songs',
                            '全 ${results.length} 曲を表示',
                          ),
                    onPressed: () => change(() => expanded = !expanded),
                  ),
                ),
              ),
            ),
          const SliverToBoxAdapter(child: SizedBox(height: 20)),
        ],
      ),
    );
  }
}
