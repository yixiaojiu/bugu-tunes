part of '../main.dart';

class _Submissions extends StatefulWidget {
  const _Submissions(this.home, this.heading, {super.key});
  final Widget heading;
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
    required bool live,
  }) async {
    final t = h.t;
    final warning = t(
      '这份投稿及其所有修订和审核记录将被永久删除，无法恢复。',
      '這份投稿及其所有修訂和審核記錄將被永久刪除，無法恢復。',
      'This submission, all revisions and review history will be permanently deleted. You can’t undo this.',
      'この投稿とすべての修正履歴・審査記録が削除されます。元に戻せません。',
    );
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(
          deleteRecord
              ? t('删除这份投稿？', '刪除這份投稿？', 'Delete this submission?', 'この投稿を削除しますか？')
              : live
              ? t('确认下架这份谱面？', '確認下架這份譜面？', 'Unpublish this score?', '公開を停止しますか？')
              : t('确认撤回这份投稿？', '確認撤回這份投稿？', 'Withdraw this submission?', '投稿を取り下げますか？'),
        ),
        content: Text(
          '$title\n\n${deleteRecord
              ? warning
              : live
              ? t("下架后不能再修订。其他玩家的曲库会稍后更新。", "下架後不能再修訂。其他玩家的曲庫會稍後更新。", "You can’t revise this score after removal. Other players may still see it briefly.", "公開停止後は修正できません。反映には少し時間がかかります。")
              : t("撤回后将取消本次审核。", "撤回後將取消本次審核。", "This cancels the current review.", "今回の審査がキャンセルされます。")}',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(t('取消', '取消', 'Cancel', 'キャンセル')),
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

  final updatingReports = <int>{};

  Future<void> markReport(Map report, String status) async {
    final id = report['last_id'] as int;
    setState(() => updatingReports.add(id));
    try {
      await h.api.request('PATCH', 'my/song-reports/$id', {
        'status': status,
      });
      if (mounted) setState(() => report['status'] = status);
    } catch (error) {
      if (mounted) h.notice(h.apiError(error));
    } finally {
      if (mounted) setState(() => updatingReports.remove(id));
    }
  }

  Widget item(Map data) {
    final t = h.t;
    final id = data['song_id'] as String;
    final live = data['song'] != null, deleted = data['deleted'] == true;
    final last = data['latest_submission'];
    final pending = last?['status'] == 'pending',
        rejected = last?['status'] == 'rejected';
    final payload =
        Map<String, dynamic>.from(
          live && !pending && !rejected ? data['song'] : last['payload'],
        )..removeWhere(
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
    final status = withdrawn && !live
        ? t('已撤回', '已撤回', 'Withdrawn', '取り下げ済み')
        : deleted
        ? t('已下架', '已下架', 'Removed', '公開停止')
        : pending
        ? live
              ? t('已上架 · 修订审核中', '已上架 · 修訂審核中', 'Published · Revision pending', '公開中・修正審査中')
              : t('待审核', '待審核', 'Pending', '審査中')
        : rejected
        ? live
              ? t('已上架 · 上次修订未通过', '已上架 · 上次修訂未通過', 'Published · Revision declined', '公開中・修正却下')
              : last['action'] == 'update'
              ? t('已下架 · 待修改', '已下架 · 待修改', 'Unpublished · Changes requested', '公開停止・要修正')
              : t('审核未通过', '審核未通過', 'Declined', '却下')
        : t('已上架', '已上架', 'Published', '公開中');
    final deleteRecord = !live && !pending && (deleted || rejected);
    final label = deleteRecord
        ? t('删除投稿', '刪除投稿', 'Delete submission', '投稿を削除')
        : live
        ? t('下架', '下架', 'Unpublish', '公開停止')
        : t('撤回', '撤回', 'Withdraw', '取り下げ');
    const titleStyle = TextStyle(fontSize: 18, fontWeight: FontWeight.w900);
    final (fill, foreground) = deleted || withdrawn && !live
        ? (const Color(0x114b3a55), softInk)
        : pending
        ? (const Color(0xffffe9db), orange)
        : rejected
        ? (const Color(0xffffe7ef), const Color(0xffc0446b))
        : (const Color(0xffdcf5e8), const Color(0xff226959));
    return _softPanel(
      padding: const EdgeInsets.all(16),
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 8,
        children: [
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 6,
            children: [
              if (live)
                InkWell(
                  onTap: () => h.detail(Song(data['song'])),
                  child: Text(
                    title,
                    style: titleStyle.copyWith(
                      decoration: TextDecoration.underline,
                      decorationColor: peach,
                    ),
                  ),
                )
              else
                Text(title, style: titleStyle),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 3,
                ),
                decoration: ShapeDecoration(
                  shape: const StadiumBorder(),
                  color: fill,
                ),
                child: Text(
                  status,
                  style: _fieldLabel.copyWith(color: foreground),
                ),
              ),
            ],
          ),
          Tooltip(
            message: t(
              '复制曲名和谱面 ID',
              '複製曲名和譜面 ID',
              'Copy title and score ID',
              'タイトルと ID をコピー',
            ),
            child: InkWell(
              onTap: () async {
                await Clipboard.setData(
                  ClipboardData(
                    text: pending
                        ? t(
                            '《$title》\n谱面 ID $id',
                            '《$title》\n譜面 ID $id',
                            '$title\nScore ID $id',
                            '「$title」\n楽譜 ID $id',
                          )
                        : id,
                  ),
                );
                if (mounted) h.notice(t('已复制', '已複製', 'Copied', 'コピーしました'));
              },
              child: Row(
                mainAxisSize: MainAxisSize.min,
                spacing: 6,
                children: [
                  Text(
                    'ID: $id',
                    style: _fieldLabel.copyWith(fontFamily: 'monospace'),
                  ),
                  const Icon(Icons.copy_rounded, size: 14, color: softInk),
                ],
              ),
            ),
          ),
          if ((data['reports'] as List).isNotEmpty)
            Text(
              t('曲谱反馈', '曲譜回報', 'Score reports', '楽譜への報告'),
              style: _fieldLabel,
            ),
          for (final report in data['reports'] as List)
            ExpansionTile(
              key: ValueKey(report['last_id']),
              tilePadding: EdgeInsets.zero,
              expandedCrossAxisAlignment: CrossAxisAlignment.start,
              expandedAlignment: Alignment.centerLeft,
              title: Text(
                h.reportReasons[report['reason']]!,
                style: _fieldLabel,
              ),
              subtitle: Text(
                [
                  switch (report['status']) {
                    'unread' => t('未读', '未讀', 'Unread', '未読'),
                    'read' => t(
                      '已读 · 待处理',
                      '已讀 · 待處理',
                      'Read · Open',
                      '既読・未対応',
                    ),
                    'resolved' => t('已处理', '已處理', 'Resolved', '対応済み'),
                    _ => throw StateError('Unknown report status'),
                  },
                  "${report['reporter_count']} ${t('人反馈', '人回報', 'players', '人が報告')}",
                  if (report['version'] != data['song']?['updated_at'])
                    t('历史版本', '歷史版本', 'Earlier version', '旧バージョン'),
                ].join(' · '),
                style: _supportingText.copyWith(
                  color: report['status'] == 'unread' ? orange : softInk,
                ),
              ),
              onExpansionChanged: (open) {
                if (open && report['status'] == 'unread' &&
                    !updatingReports.contains(report['last_id'])) {
                  markReport(report, 'read');
                }
              },
              children: [
                for (final entry in report['entries']) ...[
                  Text(
                    DateTime.parse(entry['created_at'])
                        .toLocal()
                        .toString()
                        .substring(0, 16),
                    style: _supportingText,
                  ),
                  if (entry['description'] != '') Text(entry['description']),
                  const SizedBox(height: 6),
                ],
                if (report['status'] != 'resolved')
                  TextButton(
                    onPressed: updatingReports.contains(report['last_id'])
                        ? null
                        : () => markReport(report, 'resolved'),
                    child: Text(
                      t('标为已处理', '標為已處理', 'Mark resolved', '対応済みにする'),
                    ),
                  ),
              ],
            ),
          if (rejected && !withdrawn && !deleted && last['review_note'] != null)
            Text(
              last['review_note'],
              style: _supportingText.copyWith(color: orange),
            ),
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 8,
            children: [
              if (!deleted)
                _pageLink(
                  live ? t('修订谱面', '修訂譜面', 'Revise', '修正') : t('编辑内容', '編輯內容', 'Edit', '編集'),
                  () async {
                    if (busy) return;
                    final submitted = await h.edit(
                      initial: payload,
                      revision: id,
                    );
                    if (submitted && mounted) {
                      setState(() => items = h.api.mine());
                    }
                  },
                  compact: true,
                  icon: Icons.edit_outlined,
                ),
              if (pending || live || deleteRecord)
                OutlinedButton(
                  onPressed: busy
                      ? null
                      : () => remove(
                          id,
                          label,
                          title,
                          deleteRecord: deleteRecord,
                          live: live,
                        ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: const Color(0xffc0446b),
                    backgroundColor: Colors.white,
                    side: const BorderSide(color: Color(0xfff2c4d4)),
                    minimumSize: const Size(0, 28),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 5,
                    ),
                  ),
                  child: Text(
                    label,
                    style: const TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 12,
                      height: 16 / 12,
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = h.t;
    final name = h.api.username!;
    return FutureBuilder<List<dynamic>>(
      future: items,
      builder: (ctx, s) {
        final list = s.data;
        return RefreshIndicator(
          onRefresh: reload,
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              widget.heading,
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: 6,
                    children: [
                      Text(
                        t(
                          '我的投稿（$name）',
                          '我的投稿（$name）',
                          'My submissions ($name)',
                          '自分の投稿（$name）',
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 20,
                        ),
                      ),
                      Text(
                        t(
                          '已绑定到你的创作者账号，任意设备登录均可查看审核进度、提交修订或下架',
                          '已綁定到你的創作者帳號，任意裝置登入均可檢視審核進度、提交修訂或下架',
                          'Sign in on any device to check reviews, revise or unpublish your scores.',
                          'どの端末でもログインすれば、審査状況の確認、修正、公開停止ができます。',
                        ),
                        style: _supportingText,
                      ),
                      Wrap(
                        alignment: WrapAlignment.end,
                        spacing: 8,
                        runSpacing: 6,
                        children: [
                          if (list != null)
                            TextButton(
                              onPressed:
                                  busy ||
                                      s.connectionState ==
                                          ConnectionState.waiting
                                  ? null
                                  : reload,
                              child: Text(
                                t('刷新状态', '重新整理狀態', 'Refresh', '更新'),
                                style: _supportingText,
                              ),
                            ),
                          TextButton(
                            onPressed: busy
                                ? null
                                : () async {
                                    final submitted = await h.edit();
                                    if (submitted && mounted) {
                                      setState(() => items = h.api.mine());
                                    }
                                  },
                            child: Text(
                              t('+ 新建投稿 →', '+ 新增投稿 →', '+ New submission →', '+ 新規投稿 →'),
                              style: _supportingText.copyWith(color: orange),
                            ),
                          ),
                        ],
                      ),
                      if (s.hasError)
                        TextButton(
                          onPressed: reload,
                          child: Text(
                            '${h.apiError(s.error!)}  ${t("重试", "重試", "Retry", "再試行")}',
                          ),
                        )
                      else if (list == null)
                        const Center(child: CircularProgressIndicator())
                      else if (list.isEmpty)
                        _softPanel(
                          _emptySongList(
                            t(
                              '暂无投稿。去「自己写谱」写完后，就可以投稿到公共曲库。',
                              '目前沒有投稿。去「自己寫譜」寫完後，就可以投稿到公共曲庫。',
                              'No submissions yet. Submit your score from the editor.',
                              '投稿はまだありません。楽譜を作成して投稿しましょう。',
                            ),
                            illustration: 'assets/yuno/write.webp',
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              if (list != null) ...[
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                  sliver: h._cardRows(
                    list.length,
                    (i) => item(list[i]),
                    maxColumns: 2,
                  ),
                ),
                if (list.any(
                  (e) => e['latest_submission']?['status'] == 'pending',
                ))
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 28),
                      child: Wrap(
                        alignment: WrapAlignment.center,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          Text(
                            t('催站长审核', '催站長審核', 'Contact reviewer', '審査の問い合わせ'),
                            style: TextStyle(
                              color: ink.withValues(alpha: .75),
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Wrap(
                            alignment: WrapAlignment.center,
                            spacing: MediaQuery.sizeOf(ctx).width < 360
                                ? 8
                                : 10,
                            children: [
                              for (final (icon, label, url) in [
                                (
                                  'github',
                                  t(
                                    '在 GitHub 新建公开 Issue',
                                    '在 GitHub 新增公開 Issue',
                                    'Open a public GitHub issue',
                                    'GitHubで公開Issueを作成',
                                  ),
                                  'https://github.com/yixiaojiu/bugu-tunes/issues/new',
                                ),
                                (
                                  'bili',
                                  t('B 站', 'B 站', 'Bilibili', 'bilibili'),
                                  'https://space.bilibili.com/412686493',
                                ),
                                (
                                  'rednote',
                                  t('小红书', '小紅書', 'RedNote', '小紅書'),
                                  'https://www.xiaohongshu.com/user/profile/64570d3d0000000010027733',
                                ),
                                ('x', 'X', 'https://x.com/yi_xiao_jiu'),
                              ])
                                IconButton(
                                  tooltip: label,
                                  onPressed: () => h.visit(url),
                                  style: IconButton.styleFrom(
                                    backgroundColor: const Color(0xa6ffffff),
                                    shape: const StadiumBorder(
                                      side: BorderSide(
                                        color: Color(0xccffffff),
                                      ),
                                    ),
                                    minimumSize: const Size(44, 36),
                                  ),
                                  icon: Image.asset(
                                    'assets/contacts/$icon.png',
                                    width: 20,
                                    height: 20,
                                  ),
                                ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ],
          ),
        );
      },
    );
  }
}
