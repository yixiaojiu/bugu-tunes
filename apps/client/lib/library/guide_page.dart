part of '../main.dart';

extension _Guide on _RecorderPageState {
  void instrumentGuide([Instrument? initial]) {
    var current = initial ?? Instrument.recorder;
    page(
      StatefulBuilder(
        builder: (ctx, redraw) {
          final (title, subtitle, intro) = switch (current) {
            Instrument.recorder => (
              t("竖笛弹奏小技巧", "直笛彈奏小技巧", "Recorder playing tips", "リコーダー演奏のコツ"),
              t(
                "星布谷地 7 音竖笛 · 指法、切键与练习建议",
                "星布穀地 7 音直笛 · 指法、切鍵與練習建議",
                "Petit Planet’s seven notes · Fingering and practice",
                "プチプラネットの7音 · 運指と練習方法",
              ),
              t(
                "游戏里的竖笛只有 7 个音，上手很快，但想把旋律吹得连贯、不卡顿，掌握指法分工、切键和延音控制会轻松很多。",
                "遊戲裡的直笛只有 7 個音，上手很快，但想把旋律吹得連貫、不卡頓，掌握指法分工、切鍵和延音控制會輕鬆很多。",
                "The recorder has just seven notes. Start with a comfortable hand position, then practice changing notes and choosing when to release each key for a smooth melody.",
                "リコーダーは7音だけで気軽に始められます。指の分担、音の切り替え、キーを離すタイミングを意識すると、なめらかに演奏できます。",
              ),
            ),
            Instrument.guitar => (
              t("吉他弹奏小技巧", "吉他彈奏小技巧", "Guitar playing tips", "ギター演奏のコツ"),
              t(
                "星布谷地 7 和弦吉他 · 键位、扫弦与伴奏建议",
                "星布穀地 7 和弦吉他 · 鍵位、掃弦與伴奏建議",
                "Petit Planet’s seven chords · Layout and strumming tips",
                "プチプラネットの7コードギター · 配列とストロークのコツ",
              ),
              t(
                "游戏里的吉他共有 7 个常用和弦，单点即可扫响，非常适合给旋律或唱歌伴奏。",
                "遊戲裡的吉他共有 7 個常用和弦，單點即可掃響，非常適合給旋律或唱歌伴奏。",
                "The guitar has seven common chords played with a single tap—great for strumming accompaniments.",
                "ゲーム内のギターは7つの基本コードをワンタップで鳴らせるので、伴奏にぴったりです。",
              ),
            ),
            Instrument.musicTiles => (
              t("音乐地砖", "音樂地磚", "Music tiles", "音楽タイル"),
              t("摆放图", "擺放圖", "Layout", "配置図"),
              t(
                "踩上地砖就能发声。按路线依次摆放，空格留白，沿箭头匀速跑过。",
                "踩上地磚就能發聲。按路線依次擺放，空格留白，沿箭頭勻速跑過。",
                "Lay the tiles in order, leaving gaps empty. Run along the arrows at a steady pace.",
                "順番にタイルを置き、空きマスは空けたまま、矢印に沿って一定の速さで走ります。",
              ),
            ),
          };
          Widget tip(
            int number,
            String title,
            String tag,
            String summary,
            List<String> points, {
            String? example,
            List<String> keys = const [],
            String? note,
          }) {
            return Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: _softPanel(
                padding: const EdgeInsets.all(16),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 8,
                  children: [
                    _stepHeading(number, title, tag: tag),
                    Text(
                      summary,
                      style: _supportingText.copyWith(
                        color: const Color(0xbf4b3a55),
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    for (final point in points)
                      Row(
                        spacing: 8,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Padding(
                            padding: EdgeInsets.only(top: 7),
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: peach,
                              ),
                              child: SizedBox.square(dimension: 6),
                            ),
                          ),
                          Expanded(child: Text(point, style: _supportingText)),
                        ],
                      ),
                    if (current == Instrument.musicTiles)
                      const _TileKeys()
                    else if (example != null)
                      Container(
                        margin: const EdgeInsets.only(top: 8),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: cream,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          spacing: 6,
                          children: [
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                Text(example, style: _fieldLabel),
                                for (final key in keys)
                                  if (key == '·' || key == '→')
                                    Text(key, style: _fieldLabel)
                                  else
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 9,
                                        vertical: 5,
                                      ),
                                      decoration: BoxDecoration(
                                        color: Colors.white,
                                        borderRadius: BorderRadius.circular(8),
                                        boxShadow: const [
                                          BoxShadow(
                                            color: keyShadow,
                                            offset: Offset(0, 2),
                                          ),
                                        ],
                                      ),
                                      child: Text(
                                        key,
                                        style: const TextStyle(
                                          fontSize: 12,
                                          height: 16 / 12,
                                          fontWeight: FontWeight.w900,
                                        ),
                                      ),
                                    ),
                              ],
                            ),
                            Text(note!, style: _fieldLabel),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            );
          }

          return _scrollPage([
            _PageIntro(
              title: title,
              back: switch (initial) {
                Instrument() => t('← 曲谱', '← 曲譜', '← Score', '← 楽譜'),
                null
                    when defaultTargetPlatform == TargetPlatform.android &&
                        section == 2 =>
                  t('← 创作', '← 創作', '← Create', '← 作成'),
                null => t('← 曲库', '← 曲庫', '← Library', '← 曲集'),
              },
              onBack: () => Navigator.pop(ctx),
              action: initial == null
                  ? null
                  : _pageLink(t('← 曲库', '← 曲庫', '← Library', '← 曲集'), () {
                      Navigator.of(ctx).popUntil((route) => route.isFirst);
                      change(() => section = 0);
                    }),
              description: subtitle,
              badge: pill(
                instrumentName(current),
                color: const Color(0x33ff9f68),
              ),
            ),
            Text(
              intro,
              style: _supportingText.copyWith(color: const Color(0xb34b3a55)),
            ),
            const SizedBox(height: 20),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final instrument in [
                  Instrument.musicTiles,
                  Instrument.recorder,
                  Instrument.guitar,
                ])
                  Semantics(
                    selected: instrument == current,
                    child: instrument == current
                        ? Chunky(
                            height: 34,
                            fontSize: 14,
                            label: instrumentName(instrument),
                            tone: Tone.white,
                            onPressed: () => redraw(() => current = instrument),
                          )
                        : _pageLink(
                            instrumentName(instrument),
                            () => redraw(() => current = instrument),
                          ),
                  ),
              ],
            ),
            const SizedBox(height: 20),
            if (current == Instrument.recorder) ...[
              tip(
                1,
                t("左右手分区指法", "左右手分區指法", "Give each hand its own keys", "左右の手でキーを分担"),
                t("基础", "基礎", "Basics", "基本"),
                t(
                  "把 7 个音分成左右两组固定放好手指，尽量减少单指来回找键。",
                  "把 7 個音分成左右兩組固定放好手指，儘量減少單指來回找鍵。",
                  "Keep each finger near its key so you can follow the score without looking down.",
                  "7つの音を左右に分けて指を置くと、同じ指でキーを探し回らずに済みます。",
                ),
                [
                  t(
                    "PC 版建议左手四指固定轻放在 A S D F（1–4），右手三指放在 J K L（5–7），看谱时靠肌肉记忆直接落指。",
                    "PC 版建議左手四指固定輕放在 A S D F（1–4），右手三指放在 J K L（5–7），看譜時靠肌肉記憶直接落指。",
                    "On PC, rest four fingers of your left hand on A S D F (1–4) and three of your right hand on J K L (5–7).",
                    "PCでは左手の4本を A S D F（1〜4）、右手の3本を J K L（5〜7）に置きます。指の位置を覚えると楽譜に集中できます。",
                  ),
                  t(
                    "手机版建议左右手分工：左手负责 1 2 3 4，右手负责 5 6 7，遇到 1 跳 5、2 跳 6 这类大跨度音程会稳很多。",
                    "手機版建議左右手分工：左手負責 1 2 3 4，右手負責 5 6 7，遇到 1 跳 5、2 跳 6 這類大跨度音程會穩很多。",
                    "On mobile, use your left hand for 1–4 and your right for 5–7. Wide jumps like 1 to 5 become easier.",
                    "スマホでも左手を1〜4、右手を5〜7と分けると、1から5など離れた音に移りやすくなります。",
                  ),
                ],
                example: t("双手键位", "雙手鍵位", "Hand position", "指の配置"),
                keys: const ['A', 'S', 'D', 'F', '·', 'J', 'K', 'L'],
                note: t(
                  "左手 4 键 + 右手 3 键，刚好各司其职",
                  "左手 4 鍵 + 右手 3 鍵，剛好各司其職",
                  "Four keys on the left, three on the right.",
                  "左手で4つ、右手で3つのキーを担当します。",
                ),
              ),
              tip(
                2,
                t("切键（单音无缝切换）", "切鍵（單音無縫切換）", "Connect two notes smoothly", "音をなめらかに切り替える"),
                t("进阶", "進階", "Technique", "応用"),
                t(
                  "游戏里的竖笛一次只发最后按下的那个音，可以放心提前落指无缝换音。",
                  "遊戲裡的直笛一次只發最後按下的那個音，可以放心提前落指無縫換音。",
                  "Only the last key pressed sounds. Use this to move between notes without a gap.",
                  "ゲームでは最後に押した音だけが鳴ります。早めに次のキーを押すと、音を途切れさせずに切り替えられます。",
                ),
                [
                  t(
                    "按住前一个键不松时直接按下一个键，声音会立刻切到新音，不会两音混在一起；接着再松开前一个键也不会打断当前音，旋律听起来非常连贯。",
                    "按住前一個鍵不鬆開時直接按下一個鍵，聲音會立刻切到新音，不會兩音混在一起；接著再鬆開前一個鍵也不會打斷目前音，旋律聽起來非常連貫。",
                    "Press the next key while holding the first one. The sound changes immediately. Release the first key without interrupting the second note.",
                    "最初のキーを押したまま次のキーを押すと、音がすぐに切り替わります。その後で最初のキーを離しても次の音は途切れません。",
                  ),
                  t(
                    "如果按住 1 不松、再按下 2 后松开 2，声音会自动切回 1——遇到两个音快速来回交替（如 [AS] [AS]）时，可以按住底音不松，只反复点按另一个键来轻松连吹。",
                    "如果按住 1 不鬆開、再按下 2 後鬆開 2，聲音會自動切回 1——遇到兩個音快速來回交替（如 [AS] [AS]）時，可以按住底音不鬆開，只反覆點按另一個鍵來輕鬆連吹。",
                    "Hold 1, press 2, then release 2. The sound returns to 1. For a pattern like [AS] [AS], hold A and tap S repeatedly.",
                    "1を押したまま2を押して離すと、1の音に戻ります。[AS] [AS] のように速く交互に弾くときは、Aを押したままSを繰り返しタップしましょう。",
                  ),
                ],
                example: t("按住切音", "按住切音", "Try it", "指の動き"),
                keys: [
                  t("A（按住）", "A（按住）", "Hold A", "Aを長押し"),
                  '→',
                  t("点按 S", "點按 S", "Tap S", "Sを押す"),
                  '→',
                  t("松开 S 回 A", "鬆開 S 回 A", "Release S to return to A", "Sを離してAに戻る"),
                ],
                note: t(
                  "单音后按优先，快速交替音不用两只手指反复抬落",
                  "單音以最後按下的鍵為準，快速交替音不用兩隻手指反覆抬落",
                  "Keep the lower note held while the other finger taps.",
                  "低い音を押し続け、もう一本の指だけで切り替えます。",
                ),
              ),
              tip(
                3,
                t(
                  "长按延音与同音断奏",
                  "長按延音與同音斷奏",
                  "Hold notes and separate repeats",
                  "ロングトーンとスタッカート",
                ),
                t("手感", "手感", "Timing", "タイミング"),
                t(
                  "竖笛按住持续发声、松开即停，控制好「按多久」和「何时抬手」最有韵味。",
                  "直笛按住持續發聲、鬆開即停，控制好「按多久」和「何時抬手」最有韻味。",
                  "A note lasts until you release its key. When you let go matters as much as when you press.",
                  "キーを押すと音が鳴り、離すと止まります。音の長さと指を離すタイミングで表情をつけましょう。",
                ),
                [
                  t(
                    "看到延长记号（-）时按住键不松，把长音拍子吹满；看到休止记号（0）时及时抬手留白，句子才会有呼吸感。",
                    "看到延長記號（-）時按住鍵不鬆開，把長音拍子吹滿；看到休止記號（0）時及時抬手留白，句子才會有呼吸感。",
                    "Hold through each dash (-). Release on a rest (0) to leave room for a breath.",
                    "延音記号（-）では指を離さず、休符（0）では音を止めてフレーズに間を作ります。",
                  ),
                  t(
                    "遇到连续相同的音（如 A A J J）时，每次按下后要利落抬指再敲第二下，避免粘连成一个长音。",
                    "遇到連續相同的音（如 A A J J）時，每次按下後要利落抬指再敲第二下，避免粘連成一個長音。",
                    "For repeated notes such as A A J J, lift your finger briefly between presses so each note sounds distinct.",
                    "A A J J のように同じ音が続くときは、毎回指をきちんと離してから押し直しましょう。",
                  ),
                ],
                example: t("延音与断奏", "延音與斷奏", "Repeated notes and a hold", "連打と延音"),
                keys: const ['A', 'A', 'J', '—'],
                note: t(
                  "同音干脆分开按，长音按住不提前松手",
                  "同音乾脆分開按，長音按住不提前鬆手",
                  "Separate the two As. Hold the final J for two beats.",
                  "同じ音は区切り、最後のJは2拍分伸ばします。",
                ),
              ),
            ] else if (current == Instrument.guitar) ...[
              tip(
                1,
                t("认识 7 个和弦键位", "認識 7 個和弦鍵位", "Learn the seven chord keys", "7つのコード配置を覚える"),
                t("基础", "基礎", "Basics", "基本"),
                t(
                  "从左到右依次对应 C、Dm、Em、F、G、Am、G7 七个常用调内和弦。",
                  "從左到右依次對應 C、Dm、Em、F、G、Am、G7 七個常用調內和弦。",
                  "From left to right, the keys play C, Dm, Em, F, G, Am and G7.",
                  "左から順に C・Dm・Em・F・G・Am・G7 の7つのコードを鳴らせます。",
                ),
                [
                  t(
                    "PC 版同样固定使用左手 A S D F（C、Dm、Em、F）与右手 J K L（G、Am、G7）。",
                    "PC 版同樣固定使用左手 A S D F（C、Dm、Em、F）與右手 J K L（G、Am、G7）。",
                    "On PC, place your left hand on A S D F (C, Dm, Em, F) and your right hand on J K L (G, Am, G7).",
                    "PC版は左手 A S D F（C・Dm・Em・F）、右手 J K L（G・Am・G7）で弾きます。",
                  ),
                  t(
                    "手机版键位直接显示和弦名，左手负责前四个和弦，右手负责后三个和弦。",
                    "手機版鍵位直接顯示和弦名，左手負責前四個和弦，右手負責後三個和弦。",
                    "On mobile, each button shows its chord name: left hand for the first four, right hand for the last three.",
                    "スマホ版はボタンにコード名が表示されるので、左手で左4つ、右手で右3つを担当すると安定します。",
                  ),
                ],
                example: t("7 键和弦", "7 鍵和弦", "Seven chords", "7コード配列"),
                keys: const ['C', 'Dm', 'Em', 'F', '·', 'G', 'Am', 'G7'],
                note: t(
                  "常见流行进行如 C → G → Am → F、C → Am → F → G 都能直接弹出",
                  "常見流行進行如 C → G → Am → F、C → Am → F → G 都能直接彈出",
                  "Classic progressions like C → G → Am → F and C → Am → F → G fit right in.",
                  "C → G → Am → F や C → Am → F → G などの定番進行がそのまま弾けます。",
                ),
              ),
              tip(
                2,
                t(
                  "单点自然余音与切弦",
                  "單點自然餘音與切弦",
                  "Single-tap decay and clean chord cuts",
                  "単押し余韻とコード切り替え",
                ),
                t("手感", "手感", "Timing", "弾き方"),
                t(
                  "吉他与竖笛不同，点一下就会自然衰减出完整扫弦余音，不需要长按。",
                  "吉他與直笛不同，點一下就會自然衰減出完整掃弦餘音，不需要長按。",
                  "Unlike the recorder, each tap lets the chord ring naturally—holding the key does not extend it.",
                  "リコーダーと違い、長押しは不要で1回押すだけで自然な余韻が響きます。",
                ),
                [
                  t(
                    "谱面里的延长记号（-）表示让当前和弦自然响着、空出拍子，不用一直按住按键。",
                    "譜面裡的延長記號（-）表示讓目前和弦自然響著、空出拍子，不用一直按住按鍵。",
                    "Dashes (-) in the score simply hold the beat while the chord rings out—just tap once at the start.",
                    "楽譜の「-」はコードの余韻を伸ばしながら拍を数える合図で、押し続ける必要はありません。",
                  ),
                  t(
                    "按下新和弦时会立刻切断上一个和弦的余音，换和弦干脆利落，不会糊成一团。",
                    "按下新和弦時會立刻切斷上一個和弦的餘音，換和弦乾脆利落，不會糊成一團。",
                    "Pressing a new chord immediately cuts off the previous ring so chord changes stay crisp.",
                    "次のコードを押すと前の余韻がすぐ切れるので、濁らずきれいに切り替えられます。",
                  ),
                ],
                example: t("扫弦留白", "掃弦留白", "Let chords ring", "ストロークの間合い"),
                keys: const ['C', '—', 'G', '—', 'Am', '—', 'F', '—'],
                note: t(
                  "每小节在重拍点一下和弦，遇到 - 跟着节拍自然留出余音",
                  "每小節在重拍點一下和弦，遇到 - 跟著節拍自然留出餘音",
                  "Tap on the beat and let dashes ring out cleanly.",
                  "拍の頭でコードを押さえ、「-」は余韻を聴きながら拍を保ちましょう。",
                ),
              ),
            ] else
              tip(
                1,
                t("曲谱", "曲譜", "Score", "楽譜"),
                t("音乐地砖", "音樂地磚", "Music tiles", "音楽タイル"),
                t(
                  "1–7 表示 do 到 ti，1' 表示高音 do。[15] 先后响，(15) 同时响，[(15)(26)] 每组半拍。延音和休止不加砖。",
                  "1–7 表示 do 到 ti，1' 表示高音 do。[15] 先後響，(15) 同時響，[(15)(26)] 每組半拍。延音和休止不加磚。",
                  "1–7 are do through ti. 1' is high do. [15] plays in sequence, (15) together. [(15)(26)] plays two pairs in one beat. Holds and rests add no tiles.",
                  "1〜7 はド〜シ、1' は高いド。[15] は順番に、(15) は同時に鳴ります。[(15)(26)] は各組が半拍。伸ばしと休符にはタイルを置きません。",
                ),
                [
                  t(
                    "每块砖占 2×2 小格。沿虚线跑，左右对齐是双音，前后错开一小格是连音。",
                    "每塊磚佔 2×2 小格。沿虛線跑，左右對齊是雙音，前後錯開一小格是連音。",
                    "Each tile covers 2×2 cells. Follow the dashed line. Aligned pairs sound together. Offset tiles by one cell for quick notes.",
                    "タイルは1枚2×2マス。点線に沿って走ります。左右を揃えると同時に、1マスずらすと順番に鳴ります。",
                  ),
                  t(
                    "按直线跑速估算，转弯可能有偏差。空格不会延长发声。",
                    "按直線跑速估算，轉彎可能有偏差。空格不會延長發聲。",
                    "Based on straight runs. Turns may affect timing. Empty cells do not sustain notes.",
                    "直線走行で推定。曲がり角でずれることがあります。空きマスで音は伸びません。",
                  ),
                ],
              ),
            if (current != Instrument.musicTiles)
              tip(
                current == Instrument.recorder ? 4 : 3,
                t("配合慢速与选小节攻克难段", "配合慢速與選小節攻克難段", "Slow down tricky bars", "難しい小節をゆっくり練習"),
                t("练歌", "練歌", "Practice", "練習"),
                t(
                  "不要每次卡壳都从第 1 小节重头弹，把难段拆开慢练进步最快。",
                  "不要每次卡殼都從第 1 小節重頭彈，把難段拆開慢練進步最快。",
                  "Work on the part that trips you up instead of starting from the first bar every time.",
                  "つまずくたびに最初から弾き直さず、難しい箇所だけを選んで練習します。",
                ),
                [
                  t(
                    "在谱面页直接点击小节即可选中单小节或连续区间，切到试听模式勾选「循环播放」，先把这段旋律听熟。",
                    "在譜面頁直接點選小節即可選取單小節或連續區間，切到試聽模式勾選「循環播放」，先把這段旋律聽熟。",
                    "Tap a bar on the score, or tap two bars to select a range. In Listen mode, turn on Loop playback to learn the phrase by ear.",
                    "楽譜で1小節をタップするか、2つの小節をタップして範囲を選びます。「試聴」で「ループ再生」をオンにして、耳で覚えましょう。",
                  ),
                  t(
                    "把速度切到 0.5x 或 0.75x，在「跟弹」和「节奏」模式下反复练稳，再逐步提回原速，最后恢复全曲串联整首。",
                    "把速度切到 0.5x 或 0.75x，在「跟彈」和「節奏」模式下反覆練穩，再逐步提回原速，最後恢復全曲串聯整首。",
                    "Try 0.5× or 0.75× in Play along and Rhythm modes. Gradually return to normal speed, then play the full song.",
                    "「演奏」と「リズム」で0.5倍速や0.75倍速から練習します。慣れたら原速に戻し、最後に全曲を通して弾きましょう。",
                  ),
                ],
              ),
          ]);
        },
      ),
    );
  }
}
