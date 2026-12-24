part of '../main.dart';

extension _Announcements on _RecorderPageState {
  void refreshAnnouncements() {
    final now = DateTime.now();
    DateTime? next;
    final history = <Announcement>[];
    for (final item in catalog.announcements) {
      if (!item.appliesTo(defaultTargetPlatform.name, code)) continue;
      if (!item.publishedAt.isAfter(now)) history.add(item);
      final boundary = item.publishedAt.isAfter(now)
          ? item.publishedAt
          : item.expiresAt;
      if (boundary != null &&
          boundary.isAfter(now) &&
          (next == null || boundary.isBefore(next))) {
        next = boundary;
      }
    }
    announcementTimer?.cancel();
    if (next != null) {
      announcementTimer = Timer(next.difference(now), refreshAnnouncements);
    }
    change(() {
      announcementHistory = history;
      unreadAnnouncements = history
          .where(
            (item) =>
                !item.expired(now) &&
                !catalog.readAnnouncements.contains(item.id),
          )
          .toList();
    });
    changes.value++;
  }

  Announcement? get announcementBanner {
    final visible = unreadAnnouncements.where(
      (item) => !hiddenBanners.contains(item.id),
    );
    return visible.where((item) => item.important).firstOrNull ??
        visible.firstOrNull;
  }

  void markRead(Announcement item) {
    // 关闭后不连续展示旧公告，其他未读条目仍能在「我的」查看。
    if (item == announcementBanner) {
      hiddenBanners.addAll(unreadAnnouncements.map((entry) => entry.id));
    }
    unawaited(catalog.markAnnouncementRead(item.id));
    refreshAnnouncements();
  }

  Widget announcementBar(Announcement item) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: Material(
      color: Colors.white.withValues(alpha: .78),
      shape: const StadiumBorder(),
      clipBehavior: Clip.antiAlias,
      child: Row(
        children: [
          Expanded(
            child: InkWell(
              onTap: () => showAnnouncement(item),
              child: Padding(
                padding: const EdgeInsets.only(left: 15, top: 12, bottom: 12),
                child: Row(
                  children: [
                    Icon(
                      Icons.campaign_rounded,
                      color: item.important ? danger : orange,
                      size: 21,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        item.text(lang).title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                    ),
                    const Icon(
                      Icons.chevron_right_rounded,
                      size: 18,
                      color: softInk,
                    ),
                  ],
                ),
              ),
            ),
          ),
          IconButton(
            tooltip: t('关闭公告', 'Dismiss announcement', 'お知らせを閉じる'),
            icon: const Icon(Icons.close_rounded, size: 18, color: softInk),
            onPressed: () => markRead(item),
          ),
        ],
      ),
    ),
  );

  String announcementMeta(Announcement item) {
    final type = switch (item.type) {
      'update' => t('功能更新', 'Update', 'アップデート'),
      'maintenance' => t('维护通知', 'Maintenance', 'メンテナンス'),
      'event' => t('活动', 'Event', 'イベント'),
      'warning' => t('风险提醒', 'Warning', '注意'),
      'community' => t('社区', 'Community', 'コミュニティ'),
      _ => throw FormatException(item.type),
    };
    return [
      type,
      MaterialLocalizations.of(context)
          .formatCompactDate(item.publishedAt.toLocal()),
      if (item.expired(DateTime.now()))
        t('已结束', 'Ended', '終了')
      else if (item.important)
        t('重要', 'Important', '重要'),
    ].join(' · ');
  }

  Future<void> showAnnouncements() => page(
    Backdrop(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: Text(t('公告', 'Announcements', 'お知らせ'))),
        body: ValueListenableBuilder(
          valueListenable: changes,
          builder: (ctx, _, _) {
            if (announcementHistory.isEmpty) {
              return Center(
                child: Text(
                  catalog.errors.contains(Feed.announcements)
                      ? t(
                          '公告加载失败',
                          'Could not load announcements',
                          'お知らせを読み込めませんでした',
                        )
                      : t('暂无公告', 'No announcements yet', 'お知らせはありません'),
                ),
              );
            }
            return Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 700),
                child: ListView.separated(
                  padding: const EdgeInsets.all(16),
                  separatorBuilder: (_, _) => const SizedBox(height: 12),
                  itemCount: announcementHistory.length,
                  itemBuilder: (ctx, index) {
                    final item = announcementHistory[index];
                    return cushion(
                      ListTile(
                        title: Text(
                          item.text(lang).title,
                          style: const TextStyle(fontWeight: FontWeight.w900),
                        ),
                        subtitle: Text(announcementMeta(item)),
                        trailing: Badge(
                          isLabelVisible: unreadAnnouncements.contains(item),
                          child: const Icon(Icons.chevron_right_rounded),
                        ),
                        onTap: () => showAnnouncement(item),
                      ),
                    );
                  },
                ),
              ),
            );
          },
        ),
      ),
    ),
  );

  Future<void> showAnnouncement(Announcement item) {
    markRead(item);
    final text = item.text(lang);
    return showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: cream,
        insetPadding: const EdgeInsets.all(16),
        clipBehavior: Clip.antiAlias,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 500),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            child: Column(
              children: [
                Stack(
                  alignment: Alignment.topCenter,
                  children: [
                    Image.asset(
                      'assets/yuno/announce.webp',
                      width: 100,
                      height: 100,
                      excludeFromSemantics: true,
                    ),
                    Align(
                      alignment: Alignment.topRight,
                      child: IconButton(
                        onPressed: () => Navigator.pop(ctx),
                        tooltip: t('关闭', 'Close', '閉じる'),
                        icon: const Icon(Icons.close_rounded),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  text.title,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 21,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                ValueListenableBuilder(
                  valueListenable: changes,
                  builder: (_, _, _) => Text(
                    announcementMeta(item),
                    style: const TextStyle(color: softInk, fontSize: 13),
                  ),
                ),
                const SizedBox(height: 18),
                SizedBox(
                  width: double.infinity,
                  child: MarkdownBody(
                    data: text.content,
                    onTapLink: (_, href, _) {
                      if (href != null &&
                          Uri.tryParse(href)?.scheme == 'https') {
                        visit(href);
                      }
                    },
                    imageBuilder: (uri, _, alt) => uri.scheme == 'https'
                        ? Image.network(
                            uri.toString(),
                            semanticLabel: alt,
                            errorBuilder: (_, _, _) =>
                                const Icon(Icons.broken_image_outlined),
                          )
                        : const SizedBox.shrink(),
                  ),
                ),
                if (item.actionUrl != null)
                  ValueListenableBuilder(
                    valueListenable: changes,
                    builder: (_, _, _) => item.expired(DateTime.now())
                        ? const SizedBox.shrink()
                        : Padding(
                            padding: const EdgeInsets.only(top: 18),
                            child: FilledButton(
                              style: FilledButton.styleFrom(
                                backgroundColor: ink,
                              ),
                              onPressed: () => visit(item.actionUrl!),
                              child: Text(text.label!),
                            ),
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
