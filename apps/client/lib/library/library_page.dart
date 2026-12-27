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
  Widget _libraryHeader(bool desktopNav) {
    final width = MediaQuery.sizeOf(context).width;
    final wide = width >= 640;
    final compact = width < 370 || lang == 'en' || lang == 'ja';
    final logoSize = wide ? 72.0 : 56.0;
    final user = api.username;
    return Column(
      children: [
        if (!desktopNav) ...[
          const SizedBox(height: 8),
          Row(
            spacing: 6,
            children: [
              Material(
                color: const Color(0xccffffff),
                shape: const StadiumBorder(
                  side: BorderSide(color: Colors.white),
                ),
                child: InkWell(
                  customBorder: const StadiumBorder(),
                  onTap: () => change(() => section = 3),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 8,
                    ),
                    child: Row(
                      spacing: 6,
                      children: [
                        const Icon(
                          Icons.favorite_rounded,
                          size: 16,
                          color: Color(0xffef6992),
                        ),
                        Text(
                          t('我的曲谱', '我的曲譜', 'My music', 'マイ楽譜'),
                          style: const TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 12,
                            height: 16 / 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              Expanded(
                child: Align(
                  alignment: Alignment.centerRight,
                  child: _SelectPill(
                    label: t('语言', '語言', 'Language', '言語'),
                    value: lang,
                    options: languages,
                    icon: Icons.language_rounded,
                    onChanged: (key) => action('language', key),
                  ),
                ),
              ),
              ConstrainedBox(
                constraints: BoxConstraints(maxWidth: width * .28),
                child: _toolLink(
                  user ?? t(compact ? '登录' : '创作者登录', compact ? '登入' : '創作者登入', 'Sign in', 'ログイン'),
                  user == null ? login : () => change(() => section = 3),
                ),
              ),
              PopupMenuButton<String>(
                tooltip: t('更多', '更多', 'More', 'その他'),
                color: Colors.white,
                surfaceTintColor: Colors.transparent,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(18),
                ),
                position: PopupMenuPosition.under,
                offset: const Offset(0, 6),
                onSelected: (value) =>
                    value == 'news' ? showAnnouncements() : settings(),
                itemBuilder: (_) => [
                  PopupMenuItem(
                    value: 'news',
                    child: Row(
                      spacing: 8,
                      children: [
                        Badge(
                          isLabelVisible: unreadAnnouncements.isNotEmpty,
                          child: const Icon(
                            Icons.campaign_outlined,
                            size: 19,
                            color: orange,
                          ),
                        ),
                        Text(t('公告', '公告', 'Announcements', 'お知らせ')),
                      ],
                    ),
                  ),
                  PopupMenuItem(
                    value: 'settings',
                    child: Row(
                      spacing: 8,
                      children: [
                        Badge(
                          isLabelVisible: unreadUpdate,
                          child: const Icon(
                            Icons.settings_outlined,
                            size: 19,
                            color: softInk,
                          ),
                        ),
                        Text(t('设置', '設定', 'Settings', '設定')),
                      ],
                    ),
                  ),
                ],
                child: Badge(
                  isLabelVisible:
                      unreadAnnouncements.isNotEmpty || unreadUpdate,
                  offset: const Offset(-3, 3),
                  child: Container(
                    height: 36,
                    width: 36,
                    decoration: BoxDecoration(
                      color: const Color(0xbfffffff),
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white),
                    ),
                    child: const Icon(
                      Icons.more_horiz_rounded,
                      size: 20,
                      color: Color(0xbf4b3a55),
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 24),
        ] else
          const SizedBox(height: 20),
        FittedBox(
          fit: BoxFit.scaleDown,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            spacing: wide ? 16 : 12,
            children: [
              Transform.rotate(
                angle: -math.pi / 30,
                child: Container(
                  width: logoSize,
                  height: logoSize,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(logoSize * .32),
                    border: Border.all(color: Colors.white, width: 3),
                    color: Colors.white,
                    boxShadow: const [
                      BoxShadow(color: keyShadow, offset: Offset(0, 4)),
                    ],
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(logoSize * .32 - 3),
                    child: Image.asset(
                      'assets/yuno.webp',
                      fit: BoxFit.cover,
                      excludeFromSemantics: true,
                    ),
                  ),
                ),
              ),
              Text(
                appName(context),
                style: TextStyle(
                  fontSize: wide ? 48 : (width * .088).clamp(24.0, 36.0),
                  height: 1.1,
                  fontWeight: FontWeight.w900,
                  letterSpacing: wide ? 1.2 : .9,
                ),
              ),
              Transform.rotate(
                angle: math.pi / 15,
                child: CustomPaint(
                  size: Size.square(wide ? 28 : 20),
                  painter: const _ScoreStars(1),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Text(
          t(
            '星布谷地竖笛按键谱 · 试听、跟弹、练节奏',
            '星布穀地直笛按鍵譜 · 試聽、跟彈、練節奏',
            'Recorder music for Petit Planet · Listen, play along and practice rhythm',
            'プチプラネットのリコーダー楽譜 · 試聴、練習、リズム',
          ),
          textAlign: TextAlign.center,
          style: TextStyle(
            color: const Color(0xb34b3a55),
            fontWeight: FontWeight.w700,
            fontSize: wide ? 16 : 14,
            height: wide ? 1.5 : 20 / 14,
          ),
        ),
        const SizedBox(height: 16),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 8,
          runSpacing: 8,
          children: [
            _toolLink(
              t('自己写谱', '自己寫譜', 'Compose', '自分で作る'),
              () => edit(),
              icon: Icons.edit_outlined,
              primary: true,
            ),
            _toolLink(t('AI 导入', 'AI 匯入', 'AI import', 'AI 読込'), importSong),
            _toolLink(t('弹奏指南', '彈奏指南', 'Guide', '演奏ガイド'), instrumentGuide),
          ],
        ),
        if (announcementBanner case final item?) ...[
          const SizedBox(height: 16),
          announcementBar(item),
        ],
        const SizedBox(height: 20),
      ],
    );
  }

  void _filterLibrary(VoidCallback update) {
    change(() {
      update();
      expanded = false;
      libraryLimit = 24;
    });
  }

  void _selectTag(String name) {
    _filterLibrary(() => tag = name);
    scroll.jumpTo(0);
  }

  Widget _searchArea() {
    final tiles = instrumentFilter == Instrument.musicTiles;
    final narrow = MediaQuery.sizeOf(context).width < 390;
    final sources = {
      'all': t('全部来源', '全部來源', 'All sources', '全提供元'),
      'bugu': t('布谷整理', '布穀整理', 'Bugu Tunes', 'ブグメロディ'),
      'player': t('玩家投稿', '玩家投稿', 'Community', 'プレイヤー投稿'),
    };
    Widget toggle(
      String label,
      IconData icon,
      Color color,
      bool selected,
      VoidCallback onTap,
    ) => Semantics(
      toggled: selected,
      child: TextButton.icon(
        onPressed: () => _filterLibrary(onTap),
        style: TextButton.styleFrom(
          backgroundColor: selected ? color : const Color(0xb3ffffff),
          foregroundColor: selected ? Colors.white : color,
          side: const BorderSide(color: Colors.white),
          padding: EdgeInsets.symmetric(horizontal: narrow ? 6 : 10),
          minimumSize: const Size(0, 40),
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          textStyle: TextStyle(
            fontSize: narrow ? 12 : 13,
            fontWeight: FontWeight.w900,
          ),
        ),
        icon: Icon(icon, size: 16),
        label: Text(label),
      ),
    );
    final instruments = {
      '': t('全部乐器', '全部樂器', 'All instruments', 'すべての楽器'),
      for (final item in Instrument.values) item.id: instrumentName(item),
    };
    return Column(
      children: [
        Material(
          color: Colors.white,
          shape: const StadiumBorder(
            side: BorderSide(
              width: 2,
              color: Color(0xb3ffffff),
              strokeAlign: BorderSide.strokeAlignOutside,
            ),
          ),
          child: DecoratedBox(
            decoration: const ShapeDecoration(
              shape: StadiumBorder(),
              color: Colors.white,
              shadows: [
                BoxShadow(color: Color(0x14694465), offset: Offset(0, 4)),
              ],
            ),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
              child: Row(
                children: [
                  const Icon(
                    Icons.search_rounded,
                    color: Color(0x994b3a55),
                    size: 20,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: search,
                      onChanged: (_) => _filterLibrary(() {}),
                      textInputAction: TextInputAction.search,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                        height: 1.5,
                      ),
                      decoration: InputDecoration(
                        filled: false,
                        isDense: true,
                        border: InputBorder.none,
                        focusedBorder: InputBorder.none,
                        contentPadding: const EdgeInsets.symmetric(vertical: 8),
                        hintText: t(
                          '曲名、作者、标签、ID',
                          '曲名、作者、標籤、ID',
                          'Title, tag, ID',
                          '曲名・タグ・ID',
                        ),
                        hintStyle: TextStyle(
                          fontSize: narrow ? 12 : 14,
                          fontWeight: FontWeight.w700,
                          color: Color(0x8c4b3a55),
                        ),
                        hintMaxLines: 1,
                      ),
                    ),
                  ),
                  if (search.text.isNotEmpty)
                    IconButton(
                      tooltip: t('清空搜索', '清空搜尋', 'Clear search', '検索をクリア'),
                      constraints: const BoxConstraints.tightFor(
                        width: 36,
                        height: 40,
                      ),
                      padding: EdgeInsets.zero,
                      onPressed: () => _filterLibrary(search.clear),
                      icon: const Icon(
                        Icons.close_rounded,
                        size: 18,
                        color: softInk,
                      ),
                    ),
                  Container(
                    height: 24,
                    width: 1,
                    color: ink.withValues(alpha: .15),
                  ),
                  _SelectPill(
                    label: t('乐器', '樂器', 'Instrument', '楽器'),
                    value: instrumentFilter?.id ?? '',
                    options: instruments,
                    embedded: true,
                    onChanged: (v) => _filterLibrary(() {
                      instrumentFilter = v.isEmpty ? null : Instrument.parse(v);
                      if (instrumentFilter == Instrument.musicTiles) {
                        ensembleOnly = false;
                      } else {
                        blueprintOnly = false;
                      }
                    }),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 16),
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 8,
          runSpacing: 8,
          children: [
            FittedBox(
              fit: BoxFit.scaleDown,
              child: _FilterTabs(
                labels: [
                  t('全部', '全部', 'All', 'すべて'),
                  t('入门', '入門', 'Easy', '入門'),
                  t('进阶', '進階', 'Medium', '中級'),
                  t('挑战', '挑戰', 'Hard', '上級'),
                ],
                selected: difficulty ?? 0,
                onChanged: (index) => _filterLibrary(
                  () => difficulty = index == 0 ? null : index,
                ),
              ),
            ),
            Wrap(
              alignment: WrapAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [
                if (tiles)
                  toggle(
                    t('有蓝图码', '有藍圖碼', 'Blueprints', '設計図あり'),
                    Icons.tag,
                    const Color(0xff76519f),
                    blueprintOnly,
                    () => blueprintOnly = !blueprintOnly,
                  )
                else
                  toggle(
                    t('仅看合奏', '僅看合奏', 'Duets only', '合奏のみ'),
                    Icons.music_note_rounded,
                    const Color(0xff76519f),
                    ensembleOnly,
                    () => ensembleOnly = !ensembleOnly,
                  ),
                toggle(
                  t('仅看收藏', '僅看收藏', 'Favorites', 'お気に入り'),
                  Icons.favorite_rounded,
                  const Color(0xffac4069),
                  favoritesOnly,
                  () => favoritesOnly = !favoritesOnly,
                ),
                _SelectPill(
                  label: t('曲谱来源', '曲譜來源', 'Score source', '提供元'),
                  value: source,
                  options: sources,
                  selectionLabel: source == 'all'
                      ? t('来源', '來源', 'Source', '提供元')
                      : null,
                  onChanged: (v) => _filterLibrary(() => source = v),
                ),
              ],
            ),
            if (tag != null)
              TextButton(
                style: TextButton.styleFrom(
                  backgroundColor: ink,
                  foregroundColor: Colors.white,
                ),
                onPressed: () => _filterLibrary(() => tag = null),
                child: Text('#$tag ×'),
              ),
          ],
        ),
      ],
    );
  }

  Widget libraryPage() {
    final public = songs.where((s) => !s.local).toList();
    final query = search.text.trim();
    final searching =
        ensembleOnly ||
        favoritesOnly ||
        query.isNotEmpty ||
        source != 'all' ||
        difficulty != null ||
        tag != null ||
        instrumentFilter != null;
    final favorites = favoritesOnly ? ids('favorites').toSet() : null;
    final matches = searching
        ? searchSongs(
            public.where(
              (s) =>
                  (source == 'all' || (source == 'player') == s.fromPlayer) &&
                  (!ensembleOnly || partners.containsKey(s.id)) &&
                  (!blueprintOnly ||
                      (s.data['blueprint_codes'] as List?)?.isNotEmpty ==
                          true) &&
                  (favorites == null || favorites.contains(s.id)) &&
                  (difficulty == null || s.difficulty == difficulty) &&
                  (instrumentFilter == null ||
                      s.instrument == instrumentFilter) &&
                  (tag == null || s.tags.contains(tag)),
            ),
            query,
          )
        : public;
    final results = orderLibrary(matches, librarySort, query, DateTime.now());
    final showPreview =
        !searching && librarySort == LibrarySort.recommended && !expanded;
    final visible = results.take(showPreview ? 12 : libraryLimit).toList();
    final hasMore = visible.length < results.length;
    final showLatest =
        !searching &&
        (librarySort == LibrarySort.recommended ||
            librarySort == LibrarySort.published);
    final sortOptions = {
      LibrarySort.recommended.name: query.isEmpty
          ? t('默认推荐', '預設推薦', 'Recommended', 'おすすめ')
          : t('相关度', '相關度', 'Relevance', '関連度順'),
      LibrarySort.published.name: t('最新发布', '最新發布', 'Newest', '新着順'),
      LibrarySort.updated.name: t('最近更新', '最近更新', 'Recently updated', '更新順'),
      LibrarySort.difficulty.name: t('难度从低到高', '難度從低到高', 'Easiest first', '難易度が低い順'),
      LibrarySort.bpm.name: t('速度从慢到快', '速度從慢到快', 'Slowest first', 'テンポが遅い順'),
    };
    final recent = _savedSongs('recent').take(6).toList();
    final failed =
        catalog.errors.contains(Feed.builtin) ||
        catalog.errors.contains(Feed.community);
    final desktopNav =
        isDesktopPlatform && MediaQuery.sizeOf(context).width >= 740;
    final count = results.length;
    const titleStyle = TextStyle(
      fontSize: 20,
      height: 1.4,
      fontWeight: FontWeight.w900,
    );
    return RefreshIndicator(
      onRefresh: () => sync(manual: true),
      child: NotificationListener<ScrollUpdateNotification>(
        onNotification: (event) {
          if (event.depth == 0 &&
              hasMore &&
              !showPreview &&
              event.metrics.extentAfter < 480 &&
              libraryLimit == visible.length) {
            change(() => libraryLimit += 24);
          }
          return false;
        },
        child: CustomScrollView(
          controller: scroll,
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            if (!desktopNav) const SliverToBoxAdapter(child: BuntingBar()),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Center(
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 672),
                        child: Column(
                          children: [_libraryHeader(desktopNav), _searchArea()],
                        ),
                      ),
                    ),
                    const SizedBox(height: 32),
                    Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 8,
                      children: [
                        Wrap(
                          spacing: 8,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              searching
                                  ? t('搜索结果', '搜尋結果', 'Search results', '検索結果')
                                  : t('曲库', '曲庫', 'Library', '曲一覧'),
                              style: titleStyle,
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 4,
                              ),
                              decoration: const ShapeDecoration(
                                color: Color(0x99ffffff),
                                shape: StadiumBorder(),
                              ),
                              child: Text(
                                syncing && public.isEmpty
                                    ? t('加载中…', '載入中…', 'Loading…', '読込中…')
                                    : t(
                                        '$count 首',
                                        '$count 首',
                                        count == 1 ? '1 song' : '$count songs',
                                        '$count 曲',
                                      ),
                                style: const TextStyle(
                                  color: Color(0xb34b3a55),
                                  fontWeight: FontWeight.w800,
                                  fontSize: 12,
                                  height: 16 / 12,
                                ),
                              ),
                            ),
                          ],
                        ),
                        Wrap(
                          alignment: WrapAlignment.end,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 12,
                          children: [
                            TextButton(
                              style: TextButton.styleFrom(
                                foregroundColor: ink.withValues(alpha: .7),
                                padding: EdgeInsets.zero,
                                minimumSize: const Size(0, 28),
                                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                              ),
                              onPressed: searching
                                  ? () => _filterLibrary(() {
                                      search.clear();
                                      source = 'all';
                                      instrumentFilter = null;
                                      ensembleOnly = false;
                                      blueprintOnly = false;
                                      favoritesOnly = false;
                                      librarySort = LibrarySort.recommended;
                                      difficulty = null;
                                      tag = null;
                                      FocusScope.of(context).unfocus();
                                    })
                                  : () => edit(),
                              child: Text(
                                searching
                                    ? t('清空筛选', '清空篩選', 'Clear filters', '絞り込み解除')
                                    : t(
                                        '投稿谱面 →',
                                        '投稿譜面 →',
                                        'Submit a score →',
                                        '楽譜を投稿 →',
                                      ),
                              ),
                            ),
                            _SelectPill(
                              label: t('排序', '排序', 'Sort by', '並べ替え'),
                              value: librarySort.name,
                              options: sortOptions,
                              onChanged: (v) => _filterLibrary(
                                () =>
                                    librarySort = LibrarySort.values.byName(v),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                    if (failed)
                      Padding(
                        padding: const EdgeInsets.only(top: 12),
                        child: Wrap(
                          alignment: WrapAlignment.center,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 12,
                          children: [
                            Text(
                              t(
                                '曲库同步失败，先显示上次的曲目',
                                '曲庫同步失敗，先顯示上次的曲目',
                                'Sync failed. Showing saved songs.',
                                '同期に失敗しました。保存済みの曲を表示中',
                              ),
                              style: const TextStyle(
                                color: Color(0xffaa2852),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            TextButton(
                              onPressed: () => sync(manual: true),
                              child: Text(t('重试', '重試', 'Retry', '再試行')),
                            ),
                          ],
                        ),
                      ),
                    if (public.isEmpty && syncing)
                      const Padding(
                        padding: EdgeInsets.all(32),
                        child: Center(child: CircularProgressIndicator()),
                      )
                    else if (results.isEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 16),
                        child: _softPanel(
                          padding: EdgeInsets.zero,
                          _emptySongList(
                            public.isEmpty
                                ? t(
                                    '联网后可获取曲库。离线也能写谱和导入。',
                                    '聯網後可取得曲庫。離線也能寫譜和匯入。',
                                    'Connect to load songs. You can still create and import offline.',
                                    '接続して曲を取得してください。オフラインでも作成・読込できます。',
                                  )
                                : favorites != null && favorites.isEmpty
                                ? t(
                                    '还没有收藏，点曲谱上的爱心就能收藏。',
                                    '還沒有收藏，點曲譜上的愛心就能收藏。',
                                    'Tap the heart on a score to save it here.',
                                    '楽譜のハートを押すと、ここに表示されます。',
                                  )
                                : ensembleOnly &&
                                      !public.any(
                                        (s) => partners.containsKey(s.id),
                                      )
                                ? t(
                                    '还没有已搭配的合奏谱面',
                                    '還沒有已搭配的合奏譜面',
                                    'No duet pairings yet',
                                    '合奏の組み合わせはまだありません',
                                  )
                                : t(
                                    '没有找到匹配的曲谱，试试其他关键词或放宽筛选条件。',
                                    '找不到符合條件的曲譜，試試其他關鍵字或放寬篩選條件。',
                                    'No matches. Try another keyword or clear a filter.',
                                    '検索条件を変えてみてください。',
                                  ),
                            illustration: searching && public.isNotEmpty
                                ? 'assets/yuno/search.webp'
                                : null,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              sliver: songGrid(
                visible,
                latest: showLatest ? 3 : 0,
                onTag: _selectTag,
              ),
            ),
            if (hasMore || expanded)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.only(top: 20),
                  child: Center(
                    child: _toolLink(
                      hasMore
                          ? t('查看更多 ↓', '查看更多 ↓', 'Show more ↓', 'もっと見る ↓')
                          : t('收起曲库 ↑', '收起曲庫 ↑', 'Show less ↑', '閉じる ↑'),
                      () => change(() {
                        if (showPreview || !hasMore) {
                          expanded = showPreview;
                          libraryLimit = 24;
                        } else {
                          libraryLimit += 24;
                        }
                      }),
                    ),
                  ),
                ),
              ),
            if (!searching &&
                (showPreview || !hasMore) &&
                recent.isNotEmpty) ...[
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 40, 16, 16),
                  child: Text(
                    t('最近练习', '最近練習', 'Recently played', '最近の練習'),
                    style: titleStyle,
                  ),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                sliver: songGrid(recent, onTag: _selectTag),
              ),
            ],
            const SliverToBoxAdapter(child: SizedBox(height: 32)),
          ],
        ),
      ),
    );
  }
}
