part of '../main.dart';

class _PracticePad extends StatefulWidget {
  _PracticePad(this.player, this.grid, this.countdown, this.ready)
    : mode = player.widget.mode,
      fullscreen = player.widget.fullscreen;
  final bool fullscreen;
  final PlayerMode mode;
  final _PreviewState player;
  final Widget grid;
  final Widget? countdown;
  final bool? ready;
  bool get interactive => ready == true && mode != PlayerMode.sheet;
  // 原生练习会话同时控制刘海区域，全屏内切换看谱时要保持窗口尺寸。
  bool get needsPractice =>
      defaultTargetPlatform == TargetPlatform.android &&
      ready == true &&
      (fullscreen || mode != PlayerMode.sheet);

  @override
  State<_PracticePad> createState() => _PracticePadState();
}

class _PracticePadState extends State<_PracticePad> {
  _PreviewState get player => widget.player;
  bool get wait => widget.mode == PlayerMode.wait;
  bool get preview => widget.mode == PlayerMode.preview;
  bool get fullscreen => widget.fullscreen;
  bool get playing => player.rhythmPhase == 'playing';
  late final AppLifecycleListener lifecycle;
  final toolbarKey = GlobalKey();
  final toolbarHidden = ValueNotifier(false);
  int? pointer;
  final held = <int, int>{};
  final taps = List.filled(7, 0);

  @override
  void initState() {
    super.initState();
    if (widget.needsPractice) {
      controls.invokeMethod<void>('openPractice', player.song.instrument.id);
    }
    player.scroll.addListener(trackToolbar);
    lifecycle = AppLifecycleListener(
      onInactive: () {
        if (playing) player._stopRhythm();
        setState(() {
          pointer = null;
          held.clear();
        });
      },
    );
  }

  void trackToolbar() {
    if (fullscreen || !widget.interactive || wait) return;
    final bar = toolbarKey.currentContext!.findRenderObject()! as RenderBox;
    final frame = player.viewportKey.currentContext!.findRenderObject();
    toolbarHidden.value =
        bar.localToGlobal(Offset(0, bar.size.height), ancestor: frame).dy <= 0;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // 转屏时暂挂判定，避免界面不可操作期间记漏音。
    final enabled = TickerMode.valuesOf(context).enabled;
    if (!playing) return;
    if (enabled) {
      player._rhythmClock!.start();
    } else {
      player._rhythmClock!.stop();
    }
  }

  @override
  void didUpdateWidget(_PracticePad oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.mode != widget.mode) {
      pointer = null;
      held.clear();
    }
    if (oldWidget.needsPractice != widget.needsPractice) {
      if (widget.needsPractice) {
        controls.invokeMethod<void>('openPractice', player.song.instrument.id);
      } else {
        controls.invokeMethod<void>('closePractice');
      }
    }
  }

  @override
  void dispose() {
    lifecycle.dispose();
    player.scroll.removeListener(trackToolbar);
    toolbarHidden.dispose();
    if (widget.needsPractice) controls.invokeMethod<void>('closePractice');
    super.dispose();
  }

  void press(int id, int key) {
    if (held.containsValue(key)) return;
    // 视觉上可以按住多个键，单声部发声由最后落下的手指接管。
    pointer = id;
    setState(() {
      held[id] = key;
      taps[key]++;
    });
    if (isDesktopPlatform) {
      player._pressPlayableKey(key);
      return;
    }
    controls.invokeMethod<void>('pressKey', key);
    if (wait) {
      player._waitPress(key);
    } else if (widget.mode == PlayerMode.rhythm) {
      player._rhythmPress(key);
    }
  }

  void lift(int id) {
    if (!held.containsKey(id)) return;
    setState(() => held.remove(id));
    if (id != pointer) return;
    pointer = null;
    if (!isDesktopPlatform) controls.invokeMethod<void>('liftKey');
  }

  Widget playback(bool running, bool small) {
    final t = player.widget.home.t;
    final paused = player.pausedBeat != null;
    return Row(
      mainAxisSize: MainAxisSize.min,
      spacing: 8,
      children: [
        if (!running || !isDesktopPlatform)
          _PracticeButton(
            label: running
                ? t('暂停', '暫停', 'Pause', '一時停止')
                : paused
                ? t('继续', '繼續', 'Resume', '再開')
                : t('播放', '播放', 'Play', '再生'),
            icon: running ? Icons.pause_rounded : Icons.play_arrow_rounded,
            compact: small,
            onTap: player.practiceNotes.isEmpty
                ? null
                : running
                ? player.pausePreview
                : player.play,
          ),
        if (running || paused)
          _PracticeButton(
            label: t('停止', '停止', 'Stop', '停止'),
            icon: Icons.stop_rounded,
            compact: small,
            secondary: !isDesktopPlatform,
            onTap: player.stopPreview,
          ),
      ],
    );
  }

  Widget speed(bool disabled) {
    final t = player.widget.home.t;
    final base = player.song.bpm;
    // Web 的慢速档最低 30 BPM。比它更慢的曲子仍可按原速试听。
    final tempos = [
      if (base > 30) ('0.5x', math.max(30, (base * .5).round())),
      if (base > 30) ('0.75x', math.max(30, (base * .75).round())),
      (t('原速', '原速', 'Normal', '原速'), base),
    ];
    final presets = _PillTabs(
      labels: [for (final tempo in tempos) tempo.$1],
      selected: tempos.indexWhere((tempo) => tempo.$2 == player.bpm),
      compact: true,
      onChanged: disabled ? null : (i) => player.changeTempo(tempos[i].$2),
    );
    return Opacity(
      opacity: disabled ? .5 : 1,
      child: fullscreen
          ? presets
          : Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [
                presets,
                Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 8,
                  children: [
                    SizedBox(
                      width: MediaQuery.sizeOf(context).width < 640 ? 96 : 128,
                      height: 28,
                      child: SliderTheme(
                        data: SliderTheme.of(context).copyWith(
                          trackHeight: 6,
                          trackShape: const RoundedRectSliderTrackShape(),
                          thumbShape: const RoundSliderThumbShape(
                            enabledThumbRadius: 8,
                            elevation: 0,
                          ),
                          overlayShape: SliderComponentShape.noOverlay,
                          activeTrackColor: peach,
                          thumbColor: peach,
                          inactiveTrackColor: const Color(0xff424242),
                          disabledThumbColor: peach,
                          disabledActiveTrackColor: peach,
                          disabledInactiveTrackColor: const Color(0xff424242),
                        ),
                        child: Semantics(
                          label: t('演奏速度（BPM）', '演奏速度（BPM）', 'Tempo (BPM)', 'テンポ（BPM）'),
                          child: Slider(
                            padding: EdgeInsets.zero,
                            value: player.bpm.toDouble(),
                            min: math.min(30, base).toDouble(),
                            max: math
                                .max(160, (base * 1.25 / 5).ceil() * 5)
                                .toDouble(),
                            onChanged: disabled
                                ? null
                                : (value) => player.changeTempo(value.round()),
                          ),
                        ),
                      ),
                    ),
                    SizedBox(
                      width: 64,
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerLeft,
                        child: Text(
                          '${player.bpm} BPM',
                          style: const TextStyle(fontWeight: FontWeight.w900),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
    );
  }

  Widget repeat(bool running) {
    final t = player.widget.home.t;
    void toggle() => setState(() => player.loop = !player.loop);
    return Opacity(
      opacity: running ? .5 : 1,
      child: InkWell(
        borderRadius: BorderRadius.circular(4),
        canRequestFocus: false,
        onTap: running ? null : toggle,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: fullscreen ? 6 : 8,
          children: [
            SizedBox.square(
              dimension: fullscreen ? 14 : 16,
              child: Transform.scale(
                scale: fullscreen ? .78 : .89,
                child: Checkbox(
                  activeColor: peach,
                  checkColor: Colors.white,
                  materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  visualDensity: VisualDensity.compact,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(2),
                  ),
                  side: const BorderSide(width: 1, color: Color(0xff767676)),
                  fillColor: WidgetStateProperty.resolveWith(
                    (states) => states.contains(WidgetState.selected)
                        ? peach
                        : Colors.white,
                  ),
                  value: player.loop,
                  onChanged: running ? null : (_) => toggle(),
                ),
              ),
            ),
            Text(
              fullscreen
                  ? t('循环', '循環', 'Loop', 'ループ')
                  : t('循环播放', '循環播放', 'Loop playback', 'ループ再生'),
            ),
          ],
        ),
      ),
    );
  }

  Widget range() {
    final t = player.widget.home.t;
    final start = player.first;
    final end = player.last;
    if (start == null) {
      return Text(
        t(
          '点击下方任意小节可单独练习该小节，再点另一小节可选中连续区间',
          '點選下方任意小節可單獨練習該小節，再點另一小節可選取連續區間',
          'Tap a bar to practice it. Tap another to select a range.',
          '小節をタップして練習。別の小節をタップすると範囲を選べます。',
        ),
        style: TextStyle(
          fontSize: 12,
          height: 16 / 12,
          color: ink.withValues(alpha: .45),
        ),
      );
    }
    final label = start == end
        ? t('第 ${start + 1} 小节', '第 ${start + 1} 小節', 'Bar ${start + 1}', '${start + 1} 小節目')
        : t(
            '第 ${start + 1}–${end! + 1} 小节',
            '第 ${start + 1}–${end + 1} 小節',
            'Bars ${start + 1}–${end + 1}',
            '${start + 1}–${end + 1} 小節目',
          );
    final padding = EdgeInsets.symmetric(
      horizontal: fullscreen ? 8 : 12,
      vertical: fullscreen ? 2 : 4,
    );
    return DefaultTextStyle.merge(
      style: TextStyle(
        fontSize: fullscreen ? 11 : 12,
        height: fullscreen ? 1.5 : 16 / 12,
        fontWeight: FontWeight.w900,
      ),
      child: Wrap(
        spacing: fullscreen ? 6 : 8,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Container(
            padding: padding,
            decoration: ShapeDecoration(
              shape: const StadiumBorder(),
              color: peach.withValues(alpha: .15),
            ),
            child: Text(
              (fullscreen ? '' : t('练习区间：', '練習區間：', 'Practice: ', '練習範囲：')) + label,
              style: const TextStyle(color: Color(0xffd46f38)),
            ),
          ),
          if (!fullscreen && player.practiceNotes.isEmpty)
            Text(
              t(
                '所选小节没有音符，请扩展区间或切回全曲',
                '所選小節沒有音符，請擴大範圍或切回全曲',
                'No notes here. Extend the range or reset it.',
                '音符がありません。範囲を広げるか全曲に戻してください。',
              ),
              style: const TextStyle(color: danger),
            )
          else if (!fullscreen && start == end)
            Text(
              t(
                '再点另一小节可扩展区间，再点本小节取消',
                '再點另一小節可擴大範圍，再點本小節取消',
                'Tap another bar to extend or this one to clear.',
                '別の小節で範囲を拡大、同じ小節で解除',
              ),
              style: TextStyle(
                color: ink.withValues(alpha: .45),
                fontWeight: FontWeight.w700,
              ),
            ),
          Semantics(
            button: true,
            child: InkWell(
              customBorder: const StadiumBorder(),
              onTap: player.clearRange,
              child: Container(
                padding: padding,
                decoration: ShapeDecoration(
                  shape: StadiumBorder(
                    side: BorderSide(
                      color: fullscreen ? keyShadow : Colors.white,
                      strokeAlign: BorderSide.strokeAlignOutside,
                    ),
                  ),
                  color: const Color(0xddffffff),
                ),
                child: Text(
                  fullscreen
                      ? t('全曲', '全曲', 'All', '全曲')
                      : t('恢复全曲', '恢復全曲', 'Reset range', '全曲に戻す'),
                  style: TextStyle(color: ink.withValues(alpha: .7)),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget toolbar(bool running) {
    final t = player.widget.home.t;
    final n = player.practiceNotes.length;
    final marks = player.rhythmJudgments;
    int count(NoteMark mark) => marks.where((m) => m == mark).length;
    final perfect = count(NoteMark.perfect),
        good = count(NoteMark.good),
        miss = count(NoteMark.miss);
    final stars = perfect + .6 * good >= n * .9
        ? 3
        : perfect + .6 * good >= n * .6
        ? 2
        : 1;
    final finished = player.rhythmPhase == 'finished';
    final rhythm = widget.mode == PlayerMode.rhythm;
    final wrong = player.waitWrongKey;
    final progress = '${player.waitIndex} / $n';
    final errors = player.waitMistakes;
    final items = <Widget>[
      if (preview) ...[
        playback(running, fullscreen),
        speed(running),
        repeat(running),
      ] else if (wait) ...[
        _PracticeButton(
          label: t('重来', '重來', 'Restart', 'やり直す'),
          icon: Icons.replay_rounded,
          compact: fullscreen,
          secondary: true,
          onTap: player._waitRestart,
        ),
        if (fullscreen)
          Text(
            '${player.waitIndex}/$n · ${t("错", "錯", "Errors", "ミス")} $errors',
            style: TextStyle(color: ink.withValues(alpha: .6)),
          )
        else
          Row(
            mainAxisSize: MainAxisSize.min,
            spacing: 4,
            children: [
              Text(
                t('进度', '進度', 'Progress', '進み具合'),
                style: TextStyle(color: ink.withValues(alpha: .6)),
              ),
              Text(
                progress,
                style: const TextStyle(fontWeight: FontWeight.w900),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: Text(
                  '·',
                  style: TextStyle(color: ink.withValues(alpha: .25)),
                ),
              ),
              Text(
                t('按错', '按錯', 'Mistakes', 'ミス'),
                style: TextStyle(color: ink.withValues(alpha: .6)),
              ),
              Text(
                '$errors',
                style: const TextStyle(fontWeight: FontWeight.w900),
              ),
            ],
          ),
        if (n == 0)
          Text(
            t('当前选中区间没有音符', '目前選取區間沒有音符', 'No notes in selection', '選択範囲に音符がありません'),
            style: const TextStyle(color: danger),
          )
        else if (player.waitIndex == n)
          Text(
            fullscreen
                ? t('弹完啦～', '彈完啦～', 'Complete!', '完奏！')
                : t('弹完啦，再来一遍会更熟练～', '彈完啦，再來一遍會更熟練～', 'Done! Try it again.', '完奏！もう一度挑戦しよう。'),
            style: const TextStyle(color: peach),
          )
        else if (wrong != null)
          Text(
            t(
              '按了 ${player._describeKey(wrong)}，应按 ${player._describeKey(player.practiceNotes[player.waitIndex].key)}',
              '按了 ${player._describeKey(wrong)}，應按 ${player._describeKey(player.practiceNotes[player.waitIndex].key)}',
              'Played ${player._describeKey(wrong)}. Try ${player._describeKey(player.practiceNotes[player.waitIndex].key)}.',
              '${player._describeKey(wrong)} → ${player._describeKey(player.practiceNotes[player.waitIndex].key)}',
            ),
            style: const TextStyle(color: danger),
          )
        else if (!fullscreen)
          Text(
            t(
              '跟着跳动的按钮按就好，不用管快慢',
              '跟著跳動的按鈕按就好，不用管快慢',
              'Follow the bouncing keys at your own pace.',
              '跳ねるキーに合わせて、自分のペースで弾こう。',
            ),
            style: TextStyle(color: ink.withValues(alpha: .5)),
          ),
      ] else ...[
        _PracticeButton(
          label: playing
              ? t('停止', '停止', 'Stop', '停止')
              : finished
              ? (fullscreen
                    ? t('再来', '再來', 'Retry', '再挑戦')
                    : t('再来一次', '再來一次', 'Try again', 'もう一度'))
              : t('开始', '開始', 'Start', '開始'),
          icon: playing
              ? Icons.stop_rounded
              : finished
              ? Icons.replay_rounded
              : Icons.play_arrow_rounded,
          compact: fullscreen,
          secondary: playing,
          onTap: n == 0
              ? null
              : playing
              ? player._stopRhythm
              : player._startRhythm,
        ),
        speed(playing),
        Wrap(
          spacing: fullscreen ? 6 : 12,
          runSpacing: 4,
          children: [
            for (final (label, color) in [
              (
                t('准 $perfect', '準 $perfect', 'Perfect $perfect', 'ぴったり $perfect'),
                sunny.withValues(alpha: .60),
              ),
              (
                t('还行 $good', '還行 $good', 'Good $good', '惜しい $good'),
                mint.withValues(alpha: .5),
              ),
              (t('漏 $miss', '漏 $miss', 'Miss $miss', 'ミス $miss'), const Color(0xfff6d6de)),
            ])
              Container(
                decoration: ShapeDecoration(
                  shape: const StadiumBorder(),
                  color: color,
                ),
                padding: EdgeInsets.symmetric(
                  horizontal: fullscreen ? 8 : 12,
                  vertical: fullscreen ? 2 : 4,
                ),
                child: Text(
                  label,
                  style: TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: fullscreen ? 11 : 14,
                    height: fullscreen ? 1.5 : 20 / 14,
                    color: color == const Color(0xfff6d6de)
                        ? ink.withValues(alpha: .6)
                        : ink,
                  ),
                ),
              ),
          ],
        ),
        if (fullscreen && finished) _scoreStars(stars, 16),
      ],
    ];
    if (fullscreen) {
      return Container(
        decoration: const BoxDecoration(
          color: Color(0x8cffffff),
          border: Border(bottom: BorderSide(color: Colors.white70)),
        ),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        child: DefaultTextStyle.merge(
          style: const TextStyle(fontSize: 12, height: 16 / 12),
          child: Row(
            spacing: 8,
            children: [
              Expanded(
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    spacing: 8,
                    children: items,
                  ),
                ),
              ),
              if (player.first != null) range(),
            ],
          ),
        ),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          key: toolbarKey,
          margin: const EdgeInsets.only(bottom: 16),
          padding: const EdgeInsets.fromLTRB(16, 12, 12, 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            color: Colors.white70,
            border: Border.all(
              color: Colors.white,
              strokeAlign: BorderSide.strokeAlignOutside,
            ),
          ),
          child: Wrap(
            spacing: 20,
            runSpacing: 12,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: items,
          ),
        ),
        if (rhythm && !playing && !finished)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Text(
              t(
                '开始后会先响 4 下预备拍，光标走到哪个音就按哪个键。觉得快就先切到 0.5x 或 0.75x 慢速练习。',
                '開始後會先響 4 下預備拍，游標走到哪個音就按哪個鍵。覺得快就先切到 0.5x 或 0.75x 慢速練習。',
                'After four beats, play each note as the cursor reaches it. Try 0.5x or 0.75x to slow down.',
                '4拍のカウント後、カーソルに合わせて弾きましょう。速いときは 0.5x または 0.75x で練習できます。',
              ),
              style: TextStyle(color: ink.withValues(alpha: .5)),
            ),
          ),
        if (finished)
          Container(
            margin: const EdgeInsets.only(bottom: 16),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(24),
              color: const Color(0xccffffff),
              border: Border.all(color: Colors.white),
            ),
            child: Row(
              spacing: 12,
              children: [
                _scoreStars(stars, 36),
                Expanded(
                  child: Text(
                    switch (stars) {
                      3 => t(
                        '太棒了，可以去游戏里演奏啦！',
                        '太棒了，可以去遊戲裡演奏啦！',
                        'Great! Ready to play in the game.',
                        'すごい！ゲームで演奏しよう！',
                      ),
                      2 => t(
                        '很不错，再练一遍会更稳～',
                        '很不錯，再練一遍會更穩～',
                        'Nice! One more round?',
                        'いい感じ！もう一度挑戦しよう。',
                      ),
                      _ => t(
                        '先用跟弹模式或慢速熟悉音序，再来挑战吧',
                        '先用跟彈模式或慢速熟悉音序，再來挑戰吧',
                        'Try Follow or a slower tempo first.',
                        'ゆっくりキーの順を覚えて、また挑戦しよう。',
                      ),
                    },
                    style: const TextStyle(
                      fontSize: 16,
                      height: 1.5,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ),
              ],
            ),
          ),
        range(),
        const SizedBox(height: 12),
      ],
    );
  }

  Widget floatingControls(bool running) {
    final t = player.widget.home.t;
    return Align(
      alignment: Alignment.topCenter,
      child: Container(
        margin: const EdgeInsets.only(top: 12),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: ShapeDecoration(
          color: const Color(0xebffffff),
          shape: const StadiumBorder(side: BorderSide(color: keyShadow)),
          shadows: const [
            BoxShadow(
              color: Color(0x29624f68),
              offset: Offset(0, 8),
              blurRadius: 24,
            ),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 8,
          children: [
            Icon(
              Icons.circle,
              size: 8,
              color: playing || running ? peach : ink.withValues(alpha: .30),
            ),
            if (preview)
              playback(running, true)
            else ...[
              Text(
                t('节奏', '節奏', 'Rhythm', 'リズム'),
                style: TextStyle(
                  color: ink.withValues(alpha: .65),
                  fontSize: 12,
                ),
              ),
              _PracticeButton(
                label: t('停止', '停止', 'Stop', '停止'),
                icon: Icons.stop_rounded,
                compact: true,
                secondary: true,
                onTap: player._stopRhythm,
              ),
            ],
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = player.widget.home.t;
    final sheet = widget.mode == PlayerMode.sheet;
    final header = player.widget.detailHeader!;
    final panel = sheet
        ? null
        : widget.interactive
        ? ValueListenableBuilder(
            valueListenable: player.previewRunning,
            builder: (_, bool running, _) => toolbar(running),
          )
        : TextButton(
            onPressed: widget.ready == false ? player.audio.prepare : null,
            child: Text(
              widget.ready == false
                  ? t('音色加载失败，点击重试', '音色載入失敗，點選重試', 'Retry loading sounds', '音源の読み込みを再試行')
                  : t('音色加载中…', '音色載入中…', 'Loading sounds…', '音源を読み込み中…'),
            ),
          );
    final body = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (fullscreen) ...[header, ?panel],
        Expanded(
          child: SingleChildScrollView(
            key: player.viewportKey,
            controller: player.scroll,
            child: Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  maxWidth: fullscreen ? double.infinity : 1024,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (!fullscreen) header,
                    Padding(
                      padding: fullscreen
                          ? const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 8,
                            )
                          : const EdgeInsets.fromLTRB(16, 0, 16, 20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [if (!fullscreen) ?panel, widget.grid],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        if (widget.interactive)
          Align(
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxWidth: fullscreen ? double.infinity : 1024,
              ),
              child: RepaintBoundary(child: keyboard()),
            ),
          ),
      ],
    );
    return Stack(
      fit: StackFit.expand,
      children: [
        body,
        if (!fullscreen && !sheet && !wait && widget.interactive)
          ValueListenableBuilder(
            valueListenable: toolbarHidden,
            builder: (_, bool hidden, _) => hidden
                ? ValueListenableBuilder(
                    valueListenable: player.previewRunning,
                    builder: (_, bool running, _) =>
                        running || player.pausedBeat != null || playing
                        ? floatingControls(running)
                        : const SizedBox.shrink(),
                  )
                : const SizedBox.shrink(),
          ),
        ?widget.countdown,
      ],
    );
  }

  Widget keyboard() {
    final wide = MediaQuery.sizeOf(context).width >= 640;
    final letters = player.widget.home.player['sheetLetters'] as bool;
    final guitar = player.song.instrument == Instrument.guitar;
    final gap = fullscreen
        ? 14.0
        : wide
        ? 16.0
        : 6.0;
    final inset = wide && !fullscreen;
    final labelHeight = letters ? (wide ? 24.0 : 18.0) : 0.0;
    final digitStyle = TextStyle(
      fontSize: fullscreen
          ? 30
          : wide
          ? 36
          : 24,
      fontWeight: FontWeight.w900,
      height: 1,
    );
    final nameStyle = TextStyle(
      fontSize: fullscreen
          ? 12
          : wide
          ? 14
          : 10,
      height: 1.5,
      color: ink.withValues(alpha: .5),
    );

    Widget buildKey(int i, int? hint, double width) {
      final diameter = math.min(fullscreen ? 72.0 : 80.0, width);
      final hitArea = Size(width, diameter + labelHeight);
      final face = FittedBox(
        fit: BoxFit.scaleDown,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          spacing: 2,
          children: [
            Text(noteDigits[i], style: digitStyle),
            Text(guitar ? guitarChords[i] : solfege[i], style: nameStyle),
          ],
        ),
      );
      return Listener(
        key: ValueKey('practice-key-$i'),
        behavior: HitTestBehavior.opaque,
        onPointerDown: (e) => press(e.pointer, i),
        onPointerMove: (e) {
          if (!hitArea.contains(e.localPosition)) lift(e.pointer);
        },
        onPointerUp: (e) => lift(e.pointer),
        onPointerCancel: (e) => lift(e.pointer),
        child: Semantics(
          button: true,
          label: player._describeKey(i),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            spacing: 4,
            children: [
              _PracticeKey(
                diameter: diameter,
                down: held.containsValue(i) || player.manualPressed[i],
                hint: i == hint,
                taps: taps[i],
                color: noteColors[i],
                child: face,
              ),
              if (letters)
                Container(
                  height: labelHeight - 4,
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  decoration: BoxDecoration(
                    color: ink,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Center(
                    widthFactor: 1,
                    child: Text(
                      noteLetters[i],
                      style: TextStyle(
                        fontSize: wide ? 12 : 10,
                        height: 1,
                        color: Colors.white,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      );
    }

    return Container(
      margin: inset ? const EdgeInsets.all(16) : EdgeInsets.zero,
      padding: fullscreen
          ? const EdgeInsets.symmetric(horizontal: 16, vertical: 10)
          : EdgeInsets.fromLTRB(inset ? 24 : 12, 16, inset ? 24 : 12, 14),
      decoration: BoxDecoration(
        color: fullscreen ? const Color(0xe6fff4ee) : const Color(0xd9fff4ee),
        border: inset
            ? Border.all(color: Colors.white)
            : const Border(top: BorderSide(color: Color(0xccffffff))),
        borderRadius: inset ? BorderRadius.circular(32) : null,
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: fullscreen ? 896 : 768),
          child: LayoutBuilder(
            builder: (_, bounds) {
              final width = (bounds.maxWidth - 6 * gap) / 7;
              return ValueListenableBuilder(
                valueListenable: player.previewHint,
                builder: (_, int? current, _) {
                  final hint = preview ? current : player.practiceHint;
                  return Row(
                    spacing: gap,
                    children: [
                      for (var i = 0; i < 7; i++)
                        Expanded(
                          child: MouseRegion(
                            cursor: SystemMouseCursors.click,
                            child: buildKey(i, hint, width),
                          ),
                        ),
                    ],
                  );
                },
              );
            },
          ),
        ),
      ),
    );
  }
}

/// 提示只让目标键自己跳动，不让整份谱面逐帧重绘。
class _PracticeKey extends StatefulWidget {
  const _PracticeKey({
    required this.hint,
    required this.down,
    required this.diameter,
    required this.taps,
    required this.color,
    required this.child,
  });
  final bool hint, down;
  final double diameter;
  final int taps;
  final Color color;
  final Widget child;
  @override
  State<_PracticeKey> createState() => _PracticeKeyState();
}

class _PracticeKeyState extends State<_PracticeKey>
    with SingleTickerProviderStateMixin {
  // 连按同一键时，每次按下都有独立的飘音，上一枚继续飘完。
  final bursts = <int>{};
  late final pulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 550),
    animationBehavior: AnimationBehavior.preserve,
  );
  @override
  void initState() {
    super.initState();
    if (widget.hint) pulse.repeat(reverse: true);
  }

  @override
  void didUpdateWidget(_PracticeKey oldWidget) {
    super.didUpdateWidget(oldWidget);
    for (var i = oldWidget.taps; i < widget.taps; i++) {
      bursts.add(i);
    }
    if (widget.hint != oldWidget.hint) {
      if (widget.hint) {
        pulse.repeat(reverse: true);
      } else {
        pulse.reset();
      }
    }
  }

  @override
  void dispose() {
    pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final down = widget.down;
    final key = AnimatedBuilder(
      animation: pulse,
      builder: (_, child) {
        final v = Curves.easeInOut.transform(pulse.value);
        return Transform.translate(
          offset: Offset(
            0,
            widget.hint
                ? -4 * v
                : down
                ? 4
                : 0,
          ),
          child: AnimatedScale(
            duration: const Duration(milliseconds: 75),
            scale: down && !widget.hint ? .95 : 1,
            child: Container(
              width: widget.diameter,
              height: widget.diameter,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: down ? const Color(0xfffff1e4) : Colors.white,
                boxShadow: [
                  if (widget.hint)
                    BoxShadow(
                      color: peach.withValues(alpha: .9 - .55 * v),
                      spreadRadius: 4 + 4 * v,
                    ),
                  BoxShadow(
                    color: keyShadow,
                    offset: Offset(0, down && !widget.hint ? 1 : 5 + 4 * v),
                  ),
                ],
              ),
              child: child,
            ),
          ),
        );
      },
      child: widget.child,
    );
    return Stack(
      alignment: Alignment.topCenter,
      clipBehavior: Clip.none,
      children: [
        key,
        for (final id in bursts)
          Positioned(
            key: ValueKey(id),
            top: 0,
            child: IgnorePointer(
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: 1),
                duration: const Duration(milliseconds: 700),
                curve: Curves.easeOut,
                onEnd: () => setState(() => bursts.remove(id)),
                builder: (_, v, child) => Opacity(
                  opacity: 1 - v,
                  child: Transform(
                    alignment: Alignment.center,
                    transform: Matrix4.identity()
                      ..translateByDouble(0, -56 * v, 0, 1)
                      ..rotateZ(-.14 + .35 * v)
                      ..scaleByDouble(.8 + .4 * v, .8 + .4 * v, 1, 1),
                    child: child,
                  ),
                ),
                child: Icon(Icons.music_note_rounded, color: widget.color),
              ),
            ),
          ),
      ],
    );
  }
}

class _PracticeButton extends StatefulWidget {
  const _PracticeButton({
    required this.label,
    required this.icon,
    required this.compact,
    required this.onTap,
    this.secondary = false,
  });
  final String label;
  final IconData icon;
  final bool compact, secondary;
  final VoidCallback? onTap;
  @override
  State<_PracticeButton> createState() => _PracticeButtonState();
}

class _PracticeButtonState extends State<_PracticeButton> {
  bool down = false;
  @override
  Widget build(BuildContext context) {
    final small = widget.compact;
    final secondary = widget.secondary;
    final color = secondary ? ink : Colors.white;
    final enabled = widget.onTap != null;
    return Semantics(
      button: true,
      enabled: enabled,
      child: InkWell(
        customBorder: const StadiumBorder(),
        onTap: widget.onTap,
        onHighlightChanged: (pressed) => setState(() => down = pressed),
        child: Opacity(
          opacity: enabled ? 1 : .5,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 75),
            transform: Matrix4.translationValues(0, down ? 2 : 0, 0),
            padding: EdgeInsets.symmetric(
              horizontal: small ? (secondary ? 14 : 16) : (secondary ? 20 : 24),
              vertical: small ? 6 : 10,
            ),
            decoration: ShapeDecoration(
              shape: const StadiumBorder(),
              color: secondary ? Colors.white : peach,
              shadows: [
                BoxShadow(
                  color: secondary ? keyShadow : peachDeep,
                  offset: Offset(0, (small ? 2.0 : 4.0) - (down ? 2 : 0)),
                ),
              ],
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              spacing: small ? 2 : 3,
              children: [
                Icon(widget.icon, size: small ? 12 : 15, color: color),
                Text(
                  widget.label,
                  style: TextStyle(
                    color: color,
                    fontSize: small ? 12 : 16,
                    height: small ? 16 / 12 : 1.5,
                    fontWeight: FontWeight.w900,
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
