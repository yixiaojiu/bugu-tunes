part of '../main.dart';

extension _Mine on _RecorderPageState {
  Future<void> submissions() async {
    if (await login() && mounted) await page(_Submissions(this));
  }
}

class _Submissions extends StatefulWidget {
  const _Submissions(this.home);
  final _RecorderPageState home;
  @override
  State<_Submissions> createState() => _SubmissionsState();
}

class _SubmissionsState extends State<_Submissions> {
  _RecorderPageState get h => widget.home;
  late Future<List<dynamic>> items = h.api.mine();
  bool busy = false;
  Future<void> reload() async {
    if (!await h.login() || !mounted) return;
    setState(() {
      items = h.api.mine(refresh: true);
    });
    try {
      await items;
    } catch (_) {
      /* FutureBuilder displays the failure. */
    }
  }

  Future<void> remove(
    String id,
    String label,
    String title, {
    required bool deleteRecord,
  }) async {
    final t = h.t;
    final warning = t(
      '这份投稿及其所有修订和审核记录将被永久删除，无法恢复。',
      'This submission, all revisions and review history will be permanently deleted. You can’t undo this.',
      'この投稿とすべての修正履歴・審査記録が削除されます。元に戻せません。',
    );
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(label),
        content: Text(deleteRecord ? '$title\n\n$warning' : title),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(t('取消', 'Cancel', 'キャンセル')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(label),
          ),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    setState(() => busy = true);
    try {
      final result = await h.api.request(
        'DELETE',
        deleteRecord ? 'my/songs/$id/record' : 'my/songs/$id',
      );
      if (result['unpublished'] == true) {
        await h.catalog.setPublished(id, null);
        await h.publish();
      }
      if (mounted) await reload();
    } catch (e) {
      if (mounted) h.notice(h.apiError(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget item(Map data) {
    final t = h.t;
    final id = data['song_id'] as String;
    final live = data['song'] != null, deleted = data['deleted'] == true;
    final last = data['latest_submission'];
    final pending = last?['status'] == 'pending',
        rejected = last?['status'] == 'rejected';
    final payload = Map<String, dynamic>.from(
      live && !pending && !rejected ? data['song'] : last['payload'],
    )
      ..removeWhere(
        (k, _) => const [
          'id',
          'published_at',
          'updated_at',
          'owner_user_id',
          'owner_username',
        ].contains(k),
      );
    final title = payload['title'] as String;
    final withdrawn = rejected && last['review_note'] == '作者已撤回投稿';
    final status = withdrawn
        ? t('已撤回', 'Withdrawn', '取り下げ済み')
        : deleted
        ? t('已下架', 'Removed', '公開停止')
        : pending
        ? live
              ? t('修订审核中', 'Revision pending', '修正審査中')
              : t('审核中', 'Pending', '審査中')
        : rejected
        ? live
              ? t('修订未通过', 'Revision declined', '修正却下')
              : t('未通过', 'Declined', '却下')
        : t('已上架', 'Published', '公開中');
    final deleteRecord = !live && !pending && (deleted || rejected);
    final label = deleteRecord
        ? t('删除投稿', 'Delete submission', '投稿を削除')
        : live
        ? t('下架', 'Unpublish', '公開停止')
        : t('撤回', 'Withdraw', '取り下げ');
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: panel([
        ListTile(
          title: Text(title),
          subtitle: Text(status, style: const TextStyle(color: orange)),
          trailing: IconButton(
            icon: const Icon(Icons.copy_rounded),
            tooltip: 'ID',
            onPressed: () => Clipboard.setData(ClipboardData(text: id)),
          ),
        ),
        if (rejected && !withdrawn && !deleted)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Text(last['review_note'] ?? ''),
          ),
        Wrap(
          children: [
            if (!deleted)
              TextButton(
                onPressed: busy
                    ? null
                    : () async {
                        final changed = await h.edit(
                          initial: payload,
                          revision: id,
                        );
                        if (changed && mounted) await reload();
                      },
                child: Text(t('修订谱面', 'Revise', '修正')),
              ),
            if (pending || live || deleteRecord)
              TextButton(
                onPressed: busy
                    ? null
                    : () => remove(id, label, title, deleteRecord: deleteRecord),
                child: Text(label),
              ),
          ],
        ),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = h.t;
    return Backdrop(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
        title: Text(t('我的投稿', 'My submissions', '自分の投稿')),
        actions: [
          IconButton(
            onPressed: busy ? null : reload,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: FutureBuilder<List<dynamic>>(
        future: items,
        builder: (ctx, s) {
          if (s.hasError) {
            return Center(
              child: TextButton(
                onPressed: reload,
                child: Text(h.apiError(s.error!)),
              ),
            );
          }
          if (!s.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          final list = s.data!;
          return RefreshIndicator(
            onRefresh: reload,
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 880),
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(16),
                  children: [
                if (list.isEmpty)
                  _emptySongList(
                    t('暂无投稿', 'No submissions', '投稿はまだありません'),
                    illustration: 'assets/yuno/write.webp',
                  ),
                for (final data in list) item(data),
                if (list.any(
                  (e) => e['latest_submission']?['status'] == 'pending',
                )) ...[
                  Text(
                    t('催站长审核', 'Contact reviewer', '審査の問い合わせ'),
                    textAlign: TextAlign.center,
                  ),
                  Wrap(
                    alignment: WrapAlignment.center,
                    children: [
                      for (final e in {
                        'B站': 'https://space.bilibili.com/412686493',
                        '小红书': 'https://www.xiaohongshu.com/user/profile/64570d3d0000000010027733',
                        'X': 'https://x.com/yi_xiao_jiu',
                        'GitHub Issue': 'https://github.com/yixiaojiu/bugu-tunes/issues/new',
                      }.entries)
                        TextButton(
                          onPressed: () => h.visit(e.value),
                          child: Text(e.key),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
          );
        },
      ),
    ),
    );
  }
}
