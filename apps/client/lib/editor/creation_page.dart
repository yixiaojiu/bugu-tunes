part of '../main.dart';

extension _Creation on _RecorderPageState {
  /// 返回值只表示是否已投稿，保存到本机后直接打开刚保存的曲谱。
  Future<bool> edit({
    Map<String, dynamic>? initial,
    String? localId,
    String? revision,
    bool fromDetail = false,
  }) async {
    await audio.stop();
    if (!mounted) return false;
    final result = await page<({String? savedId})>(
      _Editor(this, initial, localId, revision),
    );
    if (result == null || !mounted) return false;
    if (fromDetail) Navigator.pop(context);
    if (result.savedId case final String id) {
      await detail(songs.firstWhere((song) => song.id == id));
      return false;
    }
    return true;
  }

  Widget creationPage() {
    final desktopNav =
        isDesktopPlatform && MediaQuery.sizeOf(context).width >= 740;
    final android = defaultTargetPlatform == TargetPlatform.android;
    final title = t('创作', '創作', 'Create', '作成');
    final guide = _pageLink(t('弹奏指南 →', '彈奏指南 →', 'Guide →', '演奏ガイド →'), instrumentGuide);
    return CustomScrollView(
      slivers: [
        if (!desktopNav) const SliverToBoxAdapter(child: BuntingBar()),
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(16, 16, 16, android ? 24 : 4),
            child: android
                ? Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      Text(
                        title,
                        style: _subheading.copyWith(fontSize: 30, height: 1.2),
                      ),
                      guide,
                    ],
                  )
                : _PageIntro(
                    title: title,
                    back: t('← 曲库', '← 曲庫', '← Library', '← 曲集'),
                    onBack: () => change(() => section = 0),
                    action: guide,
                  ),
          ),
        ),
        ...localScores(),
      ],
    );
  }

  List<Widget> localScores() {
    final local = songs.where((song) => song.local).toList();
    return [
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 8,
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    t(
                      '本机谱面 · ${local.length} 首',
                      '本機譜面 · ${local.length} 首',
                      'Local scores · ${local.length}',
                      '端末の楽譜 · ${local.length} 曲',
                    ),
                    style: const TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 20,
                    ),
                  ),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      _toolLink(
                        t('自己写谱', '自己寫譜', 'Write a score', '楽譜を作る'),
                        () => edit(),
                        icon: Icons.edit_outlined,
                        primary: true,
                      ),
                      _toolLink(t('AI 导入', 'AI 匯入', 'AI import', 'AI 読み込み'), importSong),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                t(
                  '包含你新建和导入的谱面，只保存在这台设备上。清除应用数据后会丢失。',
                  '包含你新增和匯入的譜面，只儲存在這台裝置上。清除應用程式資料後會遺失。',
                  'Scores you create and import are stored on this device. Clearing app data removes them.',
                  '作成・読み込んだ楽譜はこの端末のみに保存されます。アプリのデータを消去すると失われます。',
                ),
                style: _supportingText,
              ),
              if (local.isEmpty) ...[
                const SizedBox(height: 16),
                _softPanel(
                  Column(
                    children: [
                      Image.asset(
                        'assets/yuno/write.webp',
                        width: 112,
                        height: 112,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        t(
                          '还没有本机谱面。试试写一首，或导入已有的谱面。',
                          '還沒有本機譜面。試試寫一首，或匯入已有的譜面。',
                          'No scores on this device yet. Write one or import a score.',
                          'まだ楽譜がありません。作成するか、楽譜を読み込んでみましょう。',
                        ),
                        textAlign: TextAlign.center,
                        style: _supportingText,
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
      SliverPadding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
        sliver: songGrid(local, manage: true),
      ),
    ];
  }

  String _importError(FormatException error) {
    if (error.source != null) {
      return t(
        'JSON 格式有误，请只复制代码块里的内容，检查引号和逗号。',
        'JSON 格式有誤，請只複製程式碼區塊裡的內容，檢查引號和逗號。',
        'Copy only the JSON inside the code block and check the quotes and commas.',
        'コードブロック内の JSON だけをコピーし、引用符とカンマを確認してください。',
      );
    }
    return switch (error.message) {
      'JSON' => t(
        '请按提示词里的格式粘贴一首曲谱，去掉多余的字段。',
        '請按提示詞裡的格式貼上一首曲譜，去掉多餘的欄位。',
        'Paste one score using only the fields shown in the prompt.',
        'プロンプトにある項目だけを使い、楽譜を1曲ずつ貼り付けてください。',
      ),
      'title / sheet / bpm' || 'title / bpm' => t(
        '请填写曲名和谱面，BPM 需要是正整数。',
        '請填寫曲名和譜面，BPM 需要是正整數。',
        'Enter a title, notation and a positive whole number for BPM.',
        '曲名と楽譜を入力し、BPM は正の整数にしてください。',
      ),
      'instrument' => t(
        '乐器请填 recorder、guitar 或 music_tiles。',
        '樂器請填 recorder、guitar 或 music_tiles。',
        'Use recorder, guitar or music_tiles for the instrument.',
        '楽器は recorder、guitar、music_tiles のいずれかを指定してください。',
      ),
      'sheet' => t(
        '谱面里至少要有一个音符。',
        '譜面裡至少要有一個音符。',
        'Include at least one note.',
        '楽譜には音符が1つ以上必要です。',
      ),
      'author_url' => t(
        '请同时填写作者名和完整的主页链接，或删除作者主页字段。',
        '請同時填寫作者名和完整的首頁連結，或刪除作者首頁欄位。',
        'Add the author’s name and a full website URL, or remove the link.',
        '作者名とホームページの完全な URL を入力するか、リンクを削除してください。',
      ),
      'subtitle' || 'author' || 'notes' => t(
        '副标题、作者和说明请使用文本。',
        '副標題、作者和說明請使用文字。',
        'Use text for the subtitle, author and notes.',
        'サブタイトル、作者、説明は文字列で入力してください。',
      ),
      'tags' => t(
        '请把标签放在数组里，每个标签都要有文字。',
        '請把標籤放在數組裡，每個標籤都要有文字。',
        'Use a list of non-empty strings for tags.',
        'タグは空でない文字列の配列にしてください。',
      ),
      'difficulty' => t(
        '难度请填数字 1、2 或 3。',
        '難度請填數字 1、2 或 3。',
        'Use 1, 2 or 3 for difficulty.',
        '難易度は数字の 1、2、3 のいずれかにしてください。',
      ),
      'blueprint_codes' => t(
        '只有音乐地砖可填蓝图码，请用数组列出，每个码内不能有空格。',
        '只有音樂地磚可填藍圖碼，請用陣列列出，每個碼內不能有空格。',
        'Only music tiles support blueprints. List each code separately without spaces.',
        '設計図コードは音楽タイルのみ対応です。空白を入れず配列で指定してください。',
      ),
      final token => t(
        '无法识别「$token」，请检查音符和括号。',
        '無法辨識「$token」，請檢查音符和括號。',
        'Check the notes and brackets in “$token”.',
        '「$token」の音符と括弧を確認してください。',
      ),
    };
  }

  /// AI 导入：与网站 /import 一样先展示完整提示词，再粘贴 AI 回复的 JSON。
  Future<void> importSong({bool fromEditor = false}) async {
    final recorderPrompt =
        (jsonDecode(await rootBundle.loadString('assets/import-prompts.json'))
                as Map<String, dynamic>)[api.locale]
            as String;
    if (!mounted) return;
    String input = '';
    var selected = Instrument.recorder;
    final tilePrompt =
        (jsonDecode(await rootBundle.loadString('assets/tile-prompts.json'))
                as Map<String, dynamic>)[api.locale]
            as String;
    if (!mounted) return;
    final guitarInstructions = t(
      '请把我指定的歌曲改编为吉他和弦伴奏，只输出一个 JSON 对象。空格分拍，| 分小节，- 延续，0 休止，[12] 均分一拍。只用下列数字代表和弦。',
      '請把我指定的歌曲改編為吉他和弦伴奏，只輸出一個 JSON 物件。空格分拍，| 分小節，- 延續，0 休止，[12] 均分一拍。只用下列數字代表和弦。',
      'Arrange my song for guitar accompaniment as JSON. Spaces separate beats, | bars, - holds, 0 rests, [12] splits a beat. Use chord numbers only.',
      'ギター伴奏のJSONのみ。空白は拍、| は小節、- は余韻、0 は休符、[12] は1拍を2等分。コードは数字のみ。',
    );
    final guitarPrompt =
        '$guitarInstructions\n1=C 2=Dm 3=Em 4=F 5=G 6=Am 7=G7\n{"title":"…","instrument":"guitar","bpm":100,"sheet":"1 - 5 - | 6 - 4 -"}';
    String prompt() => switch (selected) {
      Instrument.recorder => recorderPrompt,
      Instrument.guitar => guitarPrompt,
      Instrument.musicTiles => tilePrompt,
    };
    String? error;
    bool copied = false;

    await page<void>(
      StatefulBuilder(
        builder: (ctx, redraw) {
          return _scrollPage([
            _PageIntro(
              title: t('导入谱面', '匯入譜面', 'Import a score', '楽譜の読み込み'),
              back: t('← 返回', '← 返回', '← Back', '← 戻る'),
              onBack: () => Navigator.pop(ctx),
              action: _pageLink(
                t('想自己写谱？→', '想自己寫譜？→', 'Write your own →', '自分で作る →'),
                () {
                  Navigator.pop(ctx);
                  if (!fromEditor) edit();
                },
              ),
              description: t(
                '选好乐器，让 AI 帮你写谱，再把谱面导入这里试听。',
                '選好樂器，讓 AI 幫你寫譜，再把譜面匯入這裡試聽。',
                'Choose an instrument, ask AI for a score and import it here to listen.',
                '楽器を選び、AI に作成してもらった楽譜をここに読み込んで試聴できます。',
              ),
            ),
            _softPanel(
              padding: const EdgeInsets.all(16),
              Column(
                spacing: 12,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _stepHeading(
                    1,
                    t(
                      '复制提示词，发给 AI',
                      '複製提示詞，發給 AI',
                      'Copy the prompt and send it to AI',
                      'プロンプトをコピーして AI に送る',
                    ),
                  ),
                  _InstrumentPicker(
                    this,
                    selected,
                    (instrument) => redraw(() {
                      selected = instrument;
                      copied = false;
                    }),
                    importing: true,
                  ),
                  Text(
                    t(
                      '把提示词和歌名一起发给 ChatGPT、DeepSeek 或 Claude 等 AI。有简谱或和弦谱也可以一起发。',
                      '把提示詞和歌名一起發給 ChatGPT、DeepSeek 或 Claude 等 AI。有簡譜或和弦譜也可以一起發。',
                      'Send the prompt, song title and any notes or chords you have to ChatGPT, DeepSeek or Claude.',
                      '曲名とプロンプトを ChatGPT、DeepSeek、Claude などに送ってください。数字譜やコード譜も一緒に送れます。',
                    ),
                    style: _supportingText,
                  ),
                  Container(
                    constraints: const BoxConstraints(maxHeight: 256),
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      color: cream.withValues(alpha: .8),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: SingleChildScrollView(
                      key: ValueKey(selected),
                      primary: false,
                      padding: const EdgeInsets.all(12),
                      child: SelectableText(
                        prompt(),
                        style: const TextStyle(
                          fontSize: 12,
                          height: 1.625,
                          color: Color(0xbf4b3a55),
                        ),
                      ),
                    ),
                  ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Chunky(
                      height: 44,
                      fontSize: 14,
                      label: copied
                          ? t('已复制 ✓', '已複製 ✓', 'Copied ✓', 'コピーしました ✓')
                          : t('复制提示词', '複製提示詞', 'Copy prompt', 'プロンプトをコピー'),
                      tone: copied ? Tone.white : Tone.peach,
                      onPressed: () async {
                        final instrument = selected;
                        await Clipboard.setData(ClipboardData(text: prompt()));
                        if (ctx.mounted && selected == instrument) {
                          redraw(() => copied = true);
                        }
                      },
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            _softPanel(
              padding: const EdgeInsets.all(16),
              Column(
                spacing: 12,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _stepHeading(
                    2,
                    t(
                      '粘贴 AI 给出的 JSON',
                      '貼上 AI 給出的 JSON',
                      'Paste the JSON from AI',
                      'AI が出力した JSON を貼り付ける',
                    ),
                  ),
                  Text(
                    t(
                      '点 AI 回复里代码块的复制按钮，只粘贴 JSON 本身。导入的谱面只保存在这台设备上。',
                      '點 AI 回覆裡程式碼區塊的複製按鈕，只貼上 JSON 本身。匯入的譜面只儲存在這台裝置上。',
                      'Copy only the JSON from the code block. Imported scores are saved on this device only.',
                      '回答のコードブロックから JSON だけをコピーします。楽譜はこの端末のみに保存されます。',
                    ),
                    style: _supportingText,
                  ),
                  TextField(
                    key: const ValueKey('import-json'),
                    minLines: 9,
                    maxLines: 9,
                    style: const TextStyle(fontSize: 14, height: 1.5),
                    keyboardType: TextInputType.multiline,
                    autocorrect: false,
                    decoration: _textInput(
                      hint: '{\n  "title": "…",\n  "sheet": "…"\n}',
                      invalid: error != null,
                    ),
                    onChanged: (v) => redraw(() {
                      input = v;
                      error = null;
                    }),
                  ),
                  if (error != null)
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xffffe7ef),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Text(
                        error!,
                        style: const TextStyle(
                          color: Color(0xffc0446b),
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Chunky(
                      height: 44,
                      fontSize: 14,
                      label: t('导入并预览', '匯入並預覽', 'Import & preview', '読み込んで確認'),
                      onPressed: input.trim().isEmpty
                          ? null
                          : () {
                              try {
                                final song = Song(
                                  parseImport(input, DateTime.now()),
                                );
                                Navigator.pop(ctx);
                                edit(initial: song.payload);
                              } on FormatException catch (e) {
                                redraw(() => error = _importError(e));
                              }
                            },
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            _softPanel(
              padding: const EdgeInsets.all(16),
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 12,
                children: [
                  _stepHeading(
                    3,
                    t(
                      '分享给其他玩家（可选）',
                      '分享給其他玩家（可選）',
                      'Share with other players (optional)',
                      '他のプレイヤーと共有（任意）',
                    ),
                  ),
                  Text(
                    t(
                      '试听满意后，在写谱页点「提交审核」。审核进度可以在「我的曲谱」里的「我的投稿」查看。',
                      '試聽滿意後，在寫譜頁點「提交審核」。審核進度可以在「我的曲譜」裡的「我的投稿」檢視。',
                      'Tap Submit in the editor when you’re ready. Check progress under My music → My submissions.',
                      '試聴後、楽譜作成画面で「投稿」を押します。審査状況は「マイ楽譜」の「自分の投稿」で確認できます。',
                    ),
                    style: _supportingText,
                  ),
                ],
              ),
            ),
          ]);
        },
      ),
    );
  }
}
