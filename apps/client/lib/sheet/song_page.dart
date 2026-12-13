part of '../main.dart';

class _SongPage extends StatefulWidget {
  const _SongPage({required this.home, required this.song});
  final _RecorderPageState home;
  final Song song;
  @override
  State<_SongPage> createState() => _SongPageState();
}

class _SongPageState extends State<_SongPage> {
  bool readOnly = false;
  _RecorderPageState get home => widget.home;
  Song get song => widget.song;
  @override
  void initState() {
    super.initState();
    controls.invokeMethod<void>('awake', true);
  }

  @override
  void dispose() {
    controls.invokeMethod<void>('awake', false);
    super.dispose();
  }

  void info() {
    final t = home.t;
    home.showPanel(song.title, [
      if (song.subtitle.isNotEmpty)
        Text(
          song.subtitle,
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
      if (song.author.isNotEmpty) Text(song.author),
      if (song.owner.isNotEmpty)
        Text('${t('投稿人', 'Submitted by', '投稿者')} · ${song.owner}'),
      if (song.data['notes'] != null) ...[
        const SizedBox(height: 8),
        Text(song.data['notes']),
      ],
      if (song.tags.isNotEmpty) ...[
        const SizedBox(height: 12),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final name in song.tags) pill(name, color: Colors.white),
          ],
        ),
      ],
      const SizedBox(height: 12),
      Row(
        children: [
          if (song.data['author_url'] != null)
            TextButton(
              onPressed: () => home.visit(song.data['author_url']),
              child: Text(t('作者主页', 'Author', '作者のページ')),
            ),
          TextButton(
            onPressed: () {
              Navigator.pop(context);
              home.instrumentGuide();
            },
            child: Text(t('弹奏指南', 'Guide', 'ガイド')),
          ),
        ],
      ),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final t = home.t;
    final saved = home.ids('favorites').contains(song.id);
    final size = MediaQuery.sizeOf(context);
    final compact = size.height < 510;
    final modes = _SheetSwitch(
      labels: [t('试听', 'Listen', '試聴'), t('看谱', 'Sheet', '楽譜')],
      second: readOnly,
      onChanged: (next) {
        home.audio.stop();
        setState(() => readOnly = next);
      },
    );
    final meta = [
      '${song.bpm} BPM',
      t(
        '${song.bars.length} 小节',
        '${song.bars.length} bars',
        '${song.bars.length} 小節',
      ),
      if (song.owner.isNotEmpty || song.local)
        if (song.author.isNotEmpty) song.author,
    ].join(' · ');
    return Backdrop(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          toolbarHeight: compact ? 44 : 52,
          titleSpacing: 0,
          title: compact
              ? Text(song.title, maxLines: 1, overflow: TextOverflow.ellipsis)
              : null,
          actions: [
            Chunky(
              height: 36,
              fontSize: 13,
              icon: Icons.piano_rounded,
              label: t('自动演奏', 'Auto-play', '自動演奏'),
              onPressed: () => home.perform(song),
            ),
            IconButton(
              tooltip: t('收藏', 'Favorite', 'お気に入り'),
              onPressed: () async {
                await home.action('favorite', song.id);
                if (mounted) setState(() {});
              },
              icon: Icon(
                saved ? Icons.favorite_rounded : Icons.favorite_outline_rounded,
                color: saved ? danger : ink,
              ),
            ),
            PopupMenuButton<String>(
              tooltip: t('更多', 'More', 'その他'),
              icon: const Icon(Icons.more_horiz_rounded),
              onSelected: (value) => value == 'info'
                  ? info()
                  : controls.invokeMethod<void>(
                      'share',
                      song.local
                          ? jsonEncode(song.payload)
                          : '$site/song?id=${song.id}',
                    ),
              itemBuilder: (_) => [
                PopupMenuItem(
                  value: 'info',
                  child: Text(t('曲目信息', 'Details', '曲の情報')),
                ),
                PopupMenuItem(
                  value: 'share',
                  child: Text(t('分享', 'Share', '共有')),
                ),
              ],
            ),
            const SizedBox(width: 4),
          ],
        ),
        body: SafeArea(
          top: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1080),
              child: Padding(
                padding: EdgeInsets.symmetric(
                  horizontal: size.width < 360 ? 12 : 16,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (!compact) ...[
                      Text(
                        song.title,
                        maxLines: size.height < 680 ? 1 : 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 28,
                          height: 1.15,
                          letterSpacing: -.5,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      if (song.subtitle.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            song.subtitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: softInk,
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      const SizedBox(height: 10),
                      Row(
                        spacing: 8,
                        children: [
                          if (song.difficulty != null)
                            stars(song.difficulty!, size: 18),
                          Expanded(
                            child: Text(
                              meta,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: softInk,
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                    ],
                    modes,
                    Expanded(child: _Preview(home, song, readOnly: readOnly)),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// 两段式切换：选中的一侧是带硬阴影的白色胶囊。
class _SheetSwitch extends StatelessWidget {
  const _SheetSwitch({
    required this.labels,
    required this.second,
    required this.onChanged,
  });
  final List<String> labels;
  final bool second;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 46,
      padding: const EdgeInsets.all(4),
      decoration: ShapeDecoration(
        color: const Color(0x8cffffff),
        shape: const StadiumBorder(side: BorderSide(color: Colors.white)),
      ),
      child: Row(
        children: [
          for (final i in [0, 1])
            Expanded(
              child: Semantics(
                selected: second == (i == 1),
                button: true,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => onChanged(i == 1),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 160),
                    alignment: Alignment.center,
                    margin: EdgeInsets.only(bottom: second == (i == 1) ? 3 : 0),
                    decoration: ShapeDecoration(
                      color: second == (i == 1)
                          ? Colors.white
                          : Colors.transparent,
                      shape: const StadiumBorder(),
                      shadows: second == (i == 1)
                          ? const [
                              BoxShadow(color: keyShadow, offset: Offset(0, 3)),
                            ]
                          : null,
                    ),
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        labels[i],
                        style: TextStyle(
                          color: second == (i == 1) ? ink : softInk,
                          fontWeight: FontWeight.w900,
                          fontSize: 15,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
