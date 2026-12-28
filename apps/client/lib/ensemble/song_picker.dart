part of '../main.dart';

String _groupTitle(_RecorderPageState home, EnsembleGroup group) =>
    switch (group) {
      EnsembleGroup.station => home.t('站长推荐', '站長推薦', 'Site pick', '管理人のおすすめ'),
      EnsembleGroup.linked => home.t('创作者搭配', '創作者搭配', 'Creator pairing', '作者のおすすめ'),
      EnsembleGroup.reverse => home.t('其他合奏版本', '其他合奏版本', 'Other pairings', 'ほかの合奏版'),
      EnsembleGroup.sameTitle => home.t('同名曲谱', '同名曲譜', 'Same title', '同名の楽譜'),
      EnsembleGroup.library => home.t('曲库', '曲庫', 'Library', '曲一覧'),
    };

Widget _ensembleSummary(_RecorderPageState home, Song song) {
  final details = [
    if (song.author.isNotEmpty) song.author,
    if (song.submitter.isNotEmpty && song.submitter != song.author)
      '@${song.submitter}',
    if (song.local) home.t('本机', '本機', 'Local', '端末内'),
    '${song.bpm} BPM',
    home.t(
      '${song.bars.length} 小节',
      '${song.bars.length} 小節',
      '${song.bars.length} bars',
      '${song.bars.length} 小節',
    ),
  ];
  return Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 4,
    children: [
      Wrap(
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 6,
        runSpacing: 3,
        children: [
          Text(
            song.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: ink,
              fontSize: 16,
              fontWeight: FontWeight.w900,
            ),
          ),
          instrumentBadge(
            song.instrument,
            home.instrumentName(song.instrument),
          ),
        ],
      ),
      Text(
        details.join(' · '),
        maxLines: 2,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(
          color: softInk,
          fontSize: 12,
          fontWeight: FontWeight.w700,
        ),
      ),
    ],
  );
}

Future<Song?> _pickEnsembleSong(
  BuildContext context,
  _RecorderPageState home, {
  required EnsembleSource? base,
  required Set<String> excluded,
  ValueChanged<Song>? onAdd,
}) async {
  final picker = _EnsemblePicker(home, base, excluded, onAdd);
  final size = MediaQuery.sizeOf(context);
  final Song? song;
  if (isDesktopPlatform || size.shortestSide >= 640) {
    song = await showDialog<Song>(
      context: context,
      builder: (_) => Dialog(
        backgroundColor: cream,
        insetPadding: const EdgeInsets.all(18),
        child: SizedBox(width: 600, height: 640, child: picker),
      ),
    );
  } else {
    song = await showModalBottomSheet<Song>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: cream,
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: SizedBox(
          height: size.height * .87,
          child: SafeArea(child: picker),
        ),
      ),
    );
  }
  await home.audio.stop();
  return song;
}

class _EnsemblePicker extends StatefulWidget {
  const _EnsemblePicker(this.home, this.base, this.excluded, this.onAdd);
  final _RecorderPageState home;
  final EnsembleSource? base;
  final Set<String> excluded;
  final ValueChanged<Song>? onAdd;
  @override
  State<_EnsemblePicker> createState() => _EnsemblePickerState();
}

class _EnsemblePickerState extends State<_EnsemblePicker> {
  _RecorderPageState get home => widget.home;
  bool get multiple => widget.onAdd != null;
  late final excluded = {...widget.excluded};
  String query = '';
  static const filters = [null, Instrument.recorder, Instrument.guitar];
  int filter = 0;
  String? sample;

  @override
  void initState() {
    super.initState();
    home.audio.position.addListener(onProgress);
    home.audio.ready.addListener(onReady);
  }

  void onReady() => setState(() {});

  void onProgress() {
    if (home.audio.position.value < 0 && sample != null) {
      setState(() => sample = null);
    }
  }

  @override
  void dispose() {
    home.audio.position.removeListener(onProgress);
    home.audio.ready.removeListener(onReady);
    super.dispose();
  }

  void stopSample() {
    if (sample == null) return;
    setState(() => sample = null);
    home.audio.stop();
  }

  Future<void> audition(Song song) async {
    final stop = sample == song.id;
    stopSample();
    if (stop) return;
    setState(() => sample = song.id);
    final duration = (song.beats * 60000 / song.bpm).round();
    try {
      await home.audio.play(
        previewNotes(song, song.bpm, 0, duration),
        duration,
        instrument: song.instrument,
      );
    } on PlatformException {
      if (!mounted) return;
      setState(() => sample = null);
      home.notice(home.t('请先停止自动演奏', '請先停止自動演奏', 'Stop auto-play first', '自動演奏を停止してください'));
    }
  }

  void choose(Song song) {
    if (!multiple) {
      Navigator.pop(context, song);
      return;
    }
    stopSample();
    widget.onAdd!(song);
    setState(() => excluded.add(song.id));
    if (excluded.length == maxEnsembleLinks) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final t = home.t;
    final groups = ensembleChoices(
      home.songs,
      base: widget.base,
      partners: home.partners[widget.base?.id],
      excluded: excluded,
      publicOnly: multiple,
      query: query,
      filter: filters[filter],
    );
    final rows = <Object>[
      for (final group in groups.entries)
        if (group.value.isNotEmpty) ...[group.key, ...group.value],
    ];
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  t('选择合奏谱面', '選擇合奏譜面', 'Choose a score', '合奏の楽譜を選ぶ'),
                  style: const TextStyle(
                    color: ink,
                    fontWeight: FontWeight.w900,
                    fontSize: 18,
                  ),
                ),
              ),
              if (multiple)
                TextButton(
                  onPressed: () => Navigator.pop(context),
                  child: Text(
                    t(
                      '完成 · 已选 ${excluded.length}',
                      '完成 · 已選 ${excluded.length}',
                      'Done · ${excluded.length}',
                      '完了 · ${excluded.length} 件',
                    ),
                  ),
                )
              else
                CloseButton(onPressed: () => Navigator.pop(context)),
            ],
          ),
          TextField(
            autofocus: isDesktopPlatform,
            decoration: _textInput(
              hint: t('曲名、作者、标签', '曲名、作者、標籤', 'Title, author or tag', '曲名、作者、タグ'),
              suffix: const Icon(Icons.search_rounded, color: softInk),
            ),
            onChanged: (text) {
              stopSample();
              setState(() => query = text);
            },
          ),
          Expanded(
            child: CustomScrollView(
              key: ValueKey((query, filter)),
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              slivers: [
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    child: Center(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: _FilterTabs(
                          labels: [
                            for (final f in filters)
                              f == null
                                  ? t('全部', '全部', 'All', 'すべて')
                                  : home.instrumentName(f),
                          ],
                          selected: filter,
                          onChanged: (i) {
                            stopSample();
                            setState(() => filter = i);
                          },
                        ),
                      ),
                    ),
                  ),
                ),
                if (rows.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Text(
                        t(
                          '未找到可用于合奏的谱面',
                          '找不到可用於合奏的譜面',
                          'No matching scores',
                          '合奏できる楽譜が見つかりません',
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: softInk),
                      ),
                    ),
                  ),
                SliverList.builder(
                  itemCount: rows.length,
                  itemBuilder: (context, i) {
                    final entry = rows[i];
                    if (entry is EnsembleGroup) {
                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        child: Text(
                          _groupTitle(home, entry),
                          style: _fieldLabel,
                        ),
                      );
                    }
                    final song = entry as Song;
                    final playing = sample == song.id;
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Material(
                        borderRadius: BorderRadius.circular(18),
                        color: Colors.white,
                        child: InkWell(
                          borderRadius: BorderRadius.circular(18),
                          onTap: () => choose(song),
                          child: Padding(
                            padding: const EdgeInsets.fromLTRB(2, 12, 12, 12),
                            child: Row(
                              children: [
                                IconButton(
                                  color: orange,
                                  tooltip: playing
                                      ? t(
                                          '停止试听《${song.title}》',
                                          '停止試聽《${song.title}》',
                                          'Stop ${song.title}',
                                          '${song.title}の試聴を停止',
                                        )
                                      : t(
                                          '试听《${song.title}》',
                                          '試聽《${song.title}》',
                                          'Preview ${song.title}',
                                          '${song.title}を試聴',
                                        ),
                                  onPressed: home.audio.ready.value == true
                                      ? () => audition(song)
                                      : null,
                                  icon: Icon(
                                    playing
                                        ? Icons.stop_rounded
                                        : Icons.play_arrow_rounded,
                                  ),
                                ),
                                Expanded(child: _ensembleSummary(home, song)),
                                const Icon(Icons.add_rounded, color: ink),
                              ],
                            ),
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

String _offsetLabel(_RecorderPageState home, double offset) {
  if (offset == 0) return home.t('同时开始', '同時開始', 'Together', '同時に開始');
  final beats = offset.abs().toStringAsFixed(offset % 1 == 0 ? 0 : 1);
  return offset < 0
      ? home.t(
          '提前 $beats 拍',
          '提前 $beats 拍',
          '$beats beat${beats == "1" ? "" : "s"} early',
          '$beats 拍早く',
        )
      : home.t(
          '延后 $beats 拍',
          '延後 $beats 拍',
          '$beats beat${beats == "1" ? "" : "s"} late',
          '$beats 拍遅く',
        );
}

Widget _offsetControls(
  _RecorderPageState home,
  double offset,
  ValueChanged<double> onChanged,
) {
  final t = home.t;
  return Material(
    color: Colors.white,
    shape: const StadiumBorder(),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconButton(
          tooltip: t('提前半拍', '提前半拍', 'Half a beat earlier', '半拍早く'),
          icon: const Icon(Icons.remove_rounded),
          onPressed: offset > -maxOffsetBeats
              ? () => onChanged(offset - .5)
              : null,
        ),
        Flexible(
          child: Tooltip(
            message: t('恢复同时开始', '恢復同時開始', 'Start together', '同時に開始する'),
            child: TextButton(
              onPressed: () => onChanged(0),
              child: Text(
                _offsetLabel(home, offset),
                textAlign: TextAlign.center,
              ),
            ),
          ),
        ),
        IconButton(
          tooltip: t('延后半拍', '延後半拍', 'Half a beat later', '半拍遅く'),
          icon: const Icon(Icons.add_rounded),
          onPressed: offset < maxOffsetBeats
              ? () => onChanged(offset + .5)
              : null,
        ),
      ],
    ),
  );
}
