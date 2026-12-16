part of '../main.dart';

extension _Guide on _RecorderPageState {
  void instrumentGuide() {
    showPanel(t('弹奏指南', 'Guide', 'ガイド'), [
      Text(
        instrumentName(Instrument.recorder),
        style: const TextStyle(fontWeight: FontWeight.w900),
      ),
      const SizedBox(height: 10),
      Row(
        spacing: 6,
        children: [
          for (var i = 0; i < 7; i++) Expanded(child: RoundKey(index: i)),
        ],
      ),
      const SizedBox(height: 18),
      Text(
        t(
          '从左到右是 do 到 ti。左手负责 1–4，右手负责 5–7。按住延音，切换时先按新键再松开旧键。',
          'Keys run from do to ti. Use your left hand for 1–4 and your right for 5–7. Hold a note to sustain it. Press the next key before releasing the last.',
          '左からド〜シ。1〜4 は左手、5〜7 は右手で。音をつなぐには次のキーを押してから前のキーを離します。',
        ),
      ),
      const SizedBox(height: 18),
      Text(
        instrumentName(Instrument.guitar),
        style: const TextStyle(fontWeight: FontWeight.w900),
      ),
      const SizedBox(height: 10),
      Row(
        spacing: 6,
        children: [
          for (var i = 0; i < 7; i++)
            Expanded(
              child: RoundKey(index: i, instrument: Instrument.guitar),
            ),
        ],
      ),
      const SizedBox(height: 12),
      Text(
        t(
          '点一下拨响和弦，松手后自然衰减。下一个和弦会切断余音。写谱时用 1–7 或 ASDFJKL 表示这七个键，延音只占拍，不重复拨弦。',
          'Tap once per chord. It rings until it fades or another chord starts. Write 1–7 or ASDFJKL. A hold adds time without another strum.',
          'タップでコードを鳴らします。余韻は次のコードで止まります。入力は 1〜7 または ASDFJKL で、延長では弾き直しません。',
        ),
      ),
      const SizedBox(height: 16),
      const Text(
        '1 2 [34] - | 5 0 5 -',
        style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
      ),
      const SizedBox(height: 8),
      Text(
        t(
          '每个空格分隔一拍，| 分小节。0 休止，- 延长前一拍，[34] 在一拍内平均弹两个音。先用半速试听，点两个小节可循环练习一段。',
          'Spaces separate beats, | separates bars. 0 rests, - extends the previous beat, [34] splits a beat in two. Start at half speed and select two bars to loop a passage.',
          '空白は拍、| は小節の区切り。0 は休符、- は延長、[34] は1拍を2分割。半速で聴き、2つの小節を選ぶと区間を反復できます。',
        ),
      ),
    ]);
  }
}
