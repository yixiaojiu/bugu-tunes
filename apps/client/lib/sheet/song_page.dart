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
      if (song.subtitle.isNotEmpty) Text(song.subtitle),
      if (song.author.isNotEmpty) Text(song.author),
      if (song.owner.isNotEmpty)
        Text('${t('投稿人', 'Submitted by', '投稿者')} · ${song.owner}'),
      if (song.data['notes'] != null) Text(song.data['notes']),
      if (song.data['author_url'] != null)
        TextButton(
          onPressed: () => home.visit(song.data['author_url']),
          child: Text(t('作者主页', 'Author', '作者のページ')),
        ),
      if (song.tags.isNotEmpty) Text(song.tags.join(' · ')),
      const SizedBox(height: 12),
      TextButton(
        onPressed: () {
          Navigator.pop(context);
          home.instrumentGuide();
        },
        child: Text(t('弹奏指南', 'Guide', 'ガイド')),
      ),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final t = home.t;
    final saved = home.ids('favorites').contains(song.id);
    final letters = home.player['letters'] == true;
    final size = MediaQuery.sizeOf(context);
    final compact = size.height < 510;
    final wide = size.width >= 580;
    final modes = _SheetSwitch(
      labels: [t('试听', 'Listen', '試聴'), t('看谱', 'Sheet', '楽譜')],
      second: readOnly,
      onChanged: (next) {
        home.audio.stop();
        setState(() => readOnly = next);
      },
    );
    final labels = _SheetSwitch(
      labels: const ['ASD', '123'],
      second: !letters,
      onChanged: (numbers) async {
        await home.action('letters', !numbers);
        if (mounted) setState(() {});
      },
    );
    final setup = TextButton.icon(
      icon: const Icon(Icons.piano_rounded, size: 16),
      onPressed: () => home.perform(song),
      style: TextButton.styleFrom(
        foregroundColor: orange,
        backgroundColor: const Color(0xbeffffff),
        side: const BorderSide(color: Color(0xffffc5a3)),
        minimumSize: const Size(0, 36),
        padding: const EdgeInsets.symmetric(horizontal: 10),
        visualDensity: VisualDensity.compact,
      ),
      label: Text(
        t('设置自动演奏', 'Set up auto-play', '自動演奏の設定'),
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
      ),
    );
    return DecoratedBox(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xffffe9c9),
            Color(0xffffe2e9),
            Color(0xffe9e2ff),
            Color(0xffd9efff),
          ],
        ),
      ),
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          backgroundColor: Colors.transparent,
          foregroundColor: ink,
          systemOverlayStyle: SystemUiOverlayStyle.dark,
          toolbarHeight: compact ? 44 : 48,
          titleSpacing: 0,
          title: compact
              ? Text(
                  song.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 18,
                  ),
                )
              : null,
          actions: [
            IconButton(
              onPressed: info,
              icon: const Icon(Icons.info_outline_rounded),
            ),
            IconButton(
              onPressed: () async {
                await home.action('favorite', song.id);
                if (mounted) setState(() {});
              },
              icon: Icon(
                saved ? Icons.favorite_rounded : Icons.favorite_outline_rounded,
                color: saved ? const Color(0xffe65e7a) : ink,
              ),
            ),
            IconButton(
              onPressed: () => controls.invokeMethod<void>(
                'share',
                song.local
                    ? jsonEncode(song.payload)
                    : '$site/song?id=${song.id}',
              ),
              icon: const Icon(Icons.share_outlined),
            ),
          ],
        ),
        body: SafeArea(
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
                          fontSize: 27,
                          height: 1.18,
                          letterSpacing: -.5,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      if (song.subtitle.isNotEmpty) ...[
                        const SizedBox(height: 5),
                        Text(
                          song.subtitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: softInk,
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                      if (song.difficulty != null || song.tags.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 10),
                          child: SingleChildScrollView(
                            scrollDirection: Axis.horizontal,
                            child: Row(
                              spacing: 8,
                              children: [
                                if (song.difficulty != null)
                                  Semantics(
                                    label: home.levels[song.difficulty!],
                                    child: Row(
                                      children: [
                                        for (
                                          var i = 0;
                                          i < song.difficulty!;
                                          i++
                                        )
                                          const Stack(
                                            alignment: Alignment.center,
                                            children: [
                                              Icon(
                                                Icons.star_rounded,
                                                size: 21,
                                                color: Color(0xffffd25e),
                                              ),
                                              Icon(
                                                Icons.star_border_rounded,
                                                size: 21,
                                                color: Color(0xffed923f),
                                              ),
                                            ],
                                          ),
                                      ],
                                    ),
                                  ),
                                for (final tag in song.tags)
                                  DecoratedBox(
                                    decoration: const ShapeDecoration(
                                      color: Color(0xbaffffff),
                                      shape: StadiumBorder(),
                                    ),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 10,
                                        vertical: 4,
                                      ),
                                      child: Text(
                                        tag,
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w700,
                                          color: softInk,
                                        ),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      const SizedBox(height: 7),
                      Text(
                        [
                          '${song.bpm} BPM',
                          t(
                            '${song.bars.length} 小节',
                            '${song.bars.length} bars',
                            '${song.bars.length} 小節',
                          ),
                          t(
                            '${song.notes.length} 个音',
                            '${song.notes.length} notes',
                            '${song.notes.length} 音',
                          ),
                          if (song.author.isNotEmpty)
                            t(
                              '整理：${song.author}',
                              'By ${song.author}',
                              '採譜：${song.author}',
                            ),
                        ].join(' · '),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: softInk,
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 14),
                    ],
                    if (!wide) modes,
                    if (!wide) const SizedBox(height: 6),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        if (wide) ...[
                          SizedBox(width: 220, child: modes),
                          const Spacer(),
                        ],
                        Flexible(child: setup),
                        const SizedBox(width: 8),
                        SizedBox(width: 124, child: labels),
                      ],
                    ),
                    Expanded(
                      child: _Preview(
                        home,
                        song,
                        letters: letters,
                        readOnly: readOnly,
                      ),
                    ),
                    if (!readOnly) const SizedBox(height: 5),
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
    return DecoratedBox(
      decoration: ShapeDecoration(
        color: const Color(0x78ffffff),
        shape: const StadiumBorder(side: BorderSide(color: Colors.white)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(5),
        child: Row(
          children: [
            for (final i in [0, 1])
              Expanded(
                child: Semantics(
                  selected: second == (i == 1),
                  button: true,
                  child: Material(
                    color: second == (i == 1)
                        ? Colors.white
                        : Colors.transparent,
                    shape: const StadiumBorder(),
                    clipBehavior: Clip.antiAlias,
                    elevation: second == (i == 1) ? 2 : 0,
                    shadowColor: const Color(0x85d49471),
                    child: InkWell(
                      onTap: () => onChanged(i == 1),
                      child: SizedBox(
                        height: 34,
                        child: Center(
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
                ),
              ),
          ],
        ),
      ),
    );
  }
}
