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

  Widget announcementBar(Announcement item) => Material(
    color: Colors.white.withValues(alpha: .78),
    shape: const StadiumBorder(
      side: BorderSide(
        color: Colors.white,
        strokeAlign: BorderSide.strokeAlignOutside,
      ),
    ),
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
                  if (item.important) ...[
                    _sheetTag(
                      t('重要', '重要', 'Important', '重要'),
                      const Color(0xffffe5eb),
                      const Color(0xffb54153),
                    ),
                    const SizedBox(width: 8),
                  ],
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
          tooltip: t('关闭公告', '關閉公告', 'Dismiss announcement', 'お知らせを閉じる'),
          icon: const Icon(Icons.close_rounded, size: 18, color: softInk),
          onPressed: () => markRead(item),
        ),
      ],
    ),
  );

  Widget announcementMeta(Announcement item) {
    final type = switch (item.type) {
      'update' => t('功能更新', '功能更新', 'Update', 'アップデート'),
      'maintenance' => t('维护通知', '維護通知', 'Maintenance', 'メンテナンス'),
      'event' => t('活动', '活動', 'Event', 'イベント'),
      'warning' => t('风险提醒', '風險提醒', 'Warning', '注意'),
      'community' => t('社区', '社群', 'Community', 'コミュニティ'),
      _ => throw FormatException(item.type),
    };
    return Wrap(
      spacing: 8,
      runSpacing: 4,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          decoration: const ShapeDecoration(
            color: Color(0x33b9a6f2),
            shape: StadiumBorder(),
          ),
          child: Text(type, style: _fieldLabel.copyWith(color: ink)),
        ),
        Text(
          MaterialLocalizations.of(context)
              .formatCompactDate(item.publishedAt.toLocal()),
          style: _fieldLabel,
        ),
        if (item.expired(DateTime.now()))
          Text(t('已结束', '已結束', 'Ended', '終了'), style: _fieldLabel)
        else if (item.important)
          Text(
            t('重要', '重要', 'Important', '重要'),
            style: _fieldLabel.copyWith(color: const Color(0xffb54153)),
          ),
      ],
    );
  }

  Future<void> showAnnouncements() => page(
    ValueListenableBuilder(
      valueListenable: changes,
      builder: (ctx, _, _) => _scrollPage([
        const SizedBox(height: 28),
        _PageIntro(
          title: t('公告', '公告', 'Announcements', 'お知らせ'),
          back: t('← 返回', '← 返回', '← Back', '← 戻る'),
          onBack: () => Navigator.pop(ctx),
        ),
        if (announcementHistory.isEmpty)
          _softPanel(
            Text(
              catalog.errors.contains(Feed.announcements)
                  ? t(
                      '公告加载失败',
                      '公告載入失敗',
                      'Could not load announcements',
                      'お知らせを読み込めませんでした',
                    )
                  : t('暂无公告', '目前沒有公告', 'No announcements yet', 'お知らせはありません'),
              style: _supportingText,
              textAlign: TextAlign.center,
            ),
          ),
        for (final item in announcementHistory)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Material(
              color: const Color(0xbfffffff),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(24),
                side: const BorderSide(color: Colors.white),
              ),
              child: InkWell(
                onTap: () => showAnnouncement(item),
                borderRadius: BorderRadius.circular(24),
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Row(
                    spacing: 8,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          spacing: 8,
                          children: [
                            announcementMeta(item),
                            Row(
                              spacing: 8,
                              children: [
                                if (unreadAnnouncements.contains(item))
                                  const Icon(
                                    Icons.circle_rounded,
                                    size: 8,
                                    color: danger,
                                  ),
                                Expanded(
                                  child: Text(
                                    item.text(lang).title,
                                    style: _subheading.copyWith(fontSize: 18),
                                  ),
                                ),
                              ],
                            ),
                          ],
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
          ),
      ]),
    ),
  );

  Future<void> showAnnouncement(Announcement item) {
    markRead(item);
    final text = item.text(lang);
    return showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: cream,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(32)),
        insetPadding: const EdgeInsets.all(16),
        clipBehavior: Clip.antiAlias,
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxWidth: 512,
            maxHeight: MediaQuery.sizeOf(ctx).height * .85,
          ),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 20, 24, 28),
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
                        style: IconButton.styleFrom(
                          backgroundColor: Colors.white,
                        ),
                        tooltip: t('关闭', '關閉', 'Close', '閉じる'),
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
                    fontSize: 20,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                ValueListenableBuilder(
                  valueListenable: changes,
                  builder: (_, _, _) => announcementMeta(item),
                ),
                const SizedBox(height: 18),
                SizedBox(
                  width: double.infinity,
                  child: MarkdownBody(
                    data: text.content,
                    styleSheet: MarkdownStyleSheet(
                      p: const TextStyle(
                        fontSize: 16,
                        height: 1.625,
                        fontWeight: FontWeight.w600,
                        color: ink,
                      ),
                      a: const TextStyle(
                        color: ink,
                        fontWeight: FontWeight.w800,
                        decoration: TextDecoration.underline,
                      ),
                      blockSpacing: 12,
                    ),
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
