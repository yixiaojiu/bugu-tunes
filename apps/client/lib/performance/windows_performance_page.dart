part of '../main.dart';

extension _WindowsPerformance on _RecorderPageState {
  static const _probeSheet = 'A A 0 [SD] | F - J K L';

  String _integrityLabel(int? rid) {
    if (rid == null) return t('无法读取', '無法讀取', 'Unreadable', '取得不可');
    final hex = '0x${rid.toRadixString(16)}';
    if (rid >= 0x4000) return '${t('系统权限', '系統權限', 'System', 'システム')} ($hex)';
    if (rid >= 0x3000) return '${t('管理员权限', '管理員權限', 'High / Admin', '管理者')} ($hex)';
    if (rid >= 0x2000) return '${t('普通权限', '一般權限', 'Medium / Normal', '通常')} ($hex)';
    return '${t('低权限', '低權限', 'Low', '低')} ($hex)';
  }

  String _stopReasonText(String reason) => switch (reason) {
    'completed' => t(
      '本轮按键已全部发送完成。请对照游戏内角色吹奏动作与实际声音核对。',
      '本輪按鍵已全部傳送完畢。請對照遊戲內角色吹奏動作與實際聲音核對。',
      'All key events sent. Verify in-game animation and audio.',
      'すべてのキー送信が完了しました。ゲーム内の動作と音を確認してください。',
    ),
    'hotkey' => t('已通过 F8 热键停止。', '已通過 F8 熱鍵停止。', 'Stopped by F8 hotkey.', 'F8 ホットキーで停止しました。'),
    'focus_lost' => t(
      '检测到窗口切换，已自动停止并释放按住的键。',
      '偵測到視窗切換，已自動停止並釋放按住的鍵。',
      'Window focus lost. Stopped and released held keys.',
      'ウィンドウが切り替わったため停止し、キーを離しました。',
    ),
    'drift_exceeded' => t(
      '系统调度延迟超过 100 ms，已自动停止并释放按键。',
      '系統排程延遲超過 100 ms，已自動停止並釋放按鍵。',
      'Schedule drift exceeded 100 ms. Stopped and released keys.',
      '遅延が 100 ms を超えたため停止し、キーを離しました。',
    ),
    'integrity_low' => t(
      '权限不足：游戏以更高权限运行，Windows 会拦截 SendInput 输入。请让双方同以普通权限运行，或以管理员身份重启客户端。',
      '權限不足：遊戲以更高權限執行，Windows 會攔截 SendInput 輸入。請讓雙方同以一般權限執行，或以管理員身分重新啟動用戶端。',
      'Permission mismatch: the game runs at a higher integrity level, so Windows blocks SendInput. Run both normally or relaunch as Administrator.',
      '権限不足：ゲームの方が高い権限で動作しているため SendInput が遮断されます。両方を通常権限で起動するか、管理者として再起動してください。',
    ),
    'integrity_unreadable' => t(
      '无法读取游戏进程权限级别（通常因为游戏以管理员权限运行）。已阻止发送，请让两者以相同权限运行。',
      '無法讀取遊戲處理程序權限等級（通常因為遊戲以管理員權限執行）。已阻止傳送，請讓兩者以相同權限執行。',
      'Could not read the game process integrity level (usually elevated). Blocked for safety; match privilege levels.',
      'ゲームの整合性レベルを読み取れませんでした（管理者実行の可能性）。安全のため送信を停止しました。',
    ),
    'wrong_window' => t(
      '当前前台窗口不是《星布谷地》(PetitPlanet.exe)，请切回游戏后再按 F8。',
      '目前前景視窗不是《星布穀地》(PetitPlanet.exe)，請切回遊戲後再按 F8。',
      'Foreground window is not PetitPlanet.exe. Switch to the game before pressing F8.',
      'アクティブウィンドウが PetitPlanet.exe ではありません。ゲームに切り替えてから F8 を押してください。',
    ),
    'keys_held' => t(
      '检测到修饰键或演奏键仍处于按下状态，请松开后再试。',
      '偵測到修飾鍵或演奏鍵仍處於按下狀態，請鬆開後再試。',
      'Modifier or play keys are still held down. Release them and try again.',
      '修飾キーまたは演奏キーが押されたままです。離してから再試行してください。',
    ),
    'timeout' => t(
      '15 秒内未切换到《星布谷地》窗口，已取消等待。',
      '15 秒內未切換到《星布穀地》視窗，已取消等待。',
      'Did not switch to PetitPlanet.exe within 15 seconds.',
      '15 秒以内にゲームウィンドウへ切り替わらなかったため待機を終了しました。',
    ),
    'send_failed' => t(
      'SendInput 发送失败，已停止并尝试释放按键。',
      'SendInput 傳送失敗，已停止並嘗試釋放按鍵。',
      'SendInput failed. Stopped and attempted key release.',
      'SendInput に失敗したため停止しました。',
    ),
    'no_song' => t('请先选择一首曲谱。', '請先選擇一首曲譜。', 'Select a song first.', '先に曲を選択してください。'),
    'user_stop' => t('已停止自动演奏。', '已停止自動演奏。', 'Auto-play stopped.', '自動演奏を停止しました。'),
    _ => '',
  };

  Future<void> _toggleWinGameInput(bool enable) async {
    if (!enable) {
      await winAction('winDisableInput');
      return;
    }
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        scrollable: true,
        title: Text(
          t('启用 Windows 游戏输入？', '啟用 Windows 遊戲輸入？', 'Enable Windows game input?', 'Windows ゲーム入力を有効にしますか？'),
        ),
        content: Text(
          t(
            '启用后会注册全局 F8 热键，仅在你点击「切回后开始」或切回《星布谷地》(PetitPlanet.exe) 后按 F8 时，通过 Windows SendInput 发送七键扫描码。\n\n• 播放前会校验客户端与游戏的权限级别，权限不足或无法读取时自动阻止。\n• 播放期间实时监测窗口焦点与调度延迟，切窗或延迟超过 100 ms 会立即停止并松开所有按键。\n• 程序只能识别游戏窗口，无法判断是否已打开演奏界面，请务必先关闭聊天框。\n\n自动演奏可能违反游戏公平运营规则，导致账号受限或封禁。',
            '啟用後會註冊全域 F8 熱鍵，僅在你點選「切回後開始」或切回《星布穀地》(PetitPlanet.exe) 後按 F8 時，透過 Windows SendInput 傳送七鍵掃描碼。\n\n• 播放前會驗證用戶端與遊戲的權限等級，權限不足或無法讀取時自動阻止。\n• 播放期間即時監測視窗焦點與排程延遲，切窗或延遲超過 100 ms 會立即停止並鬆開所有按鍵。\n• 程式只能識別遊戲視窗，無法判斷是否已開啟演奏介面，請務必先關閉聊天框。\n\n自動演奏可能違反遊戲公平營運規則，導致帳號受限或遭停權。',
            'Enabling registers the global F8 hotkey and sends 7-key hardware scan codes via Windows SendInput only when you arm playback or press F8 while PetitPlanet.exe is focused.\n\n• Verifies process integrity levels before sending and blocks if lower or unreadable.\n• Monitors foreground window and timing drift; stops immediately and releases held keys on window switch or >100 ms drift.\n• Cannot detect whether the in-game instrument screen is open—always close chat first.\n\nAuto-play may violate game rules and risk account penalties.',
            '有効にするとグローバル F8 ホットキーを登録し、PetitPlanet.exe がアクティブなときのみ Windows SendInput で 7 キーのスキャンコードを送信します。\n\n• 送信前に整合性レベルを確認し、不足または取得不可の場合は自動停止します。\n• ウィンドウ切替や 100 ms 超の遅延を検知すると即停止し、押下中のキーを解放します。\n• 演奏画面かどうかは判定できないため、事前にチャット欄を閉じてください。\n\n自動演奏は利用規約違反およびアカウント停止のリスクがあります。',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(t('取消', '取消', 'Cancel', 'キャンセル')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(t('了解风险，启用', '瞭解風險，啟用', 'Accept and enable', 'リスクを理解して有効化')),
          ),
        ],
      ),
    );
    if (yes == true && mounted) {
      await syncWinTrack();
      await winAction('winEnableInput');
    }
  }

  Widget windowsPerformancePage() {
    final song = current;
    final status = winStatus;
    final inputEnabled = status['inputEnabled'] == true;
    final hotkeyRegistered = status['hotkeyRegistered'] == true;
    final phase = status['phase'] as String? ?? 'idle';
    final armSeconds = (status['armSecondsLeft'] as num?)?.toInt() ?? 0;
    final sentEvents = (status['sentEvents'] as num?)?.toInt() ?? 0;
    final totalEvents = (status['totalEvents'] as num?)?.toInt() ?? 0;
    final maxDriftMs = (status['maxDriftMs'] as num?)?.toInt() ?? 0;
    final stopReason = status['stopReason'] as String? ?? '';
    final gameRunning = status['gameRunning'] == true;
    final clientIl = (status['clientIntegrity'] as num?)?.toInt();
    final gameIl = (status['gameIntegrity'] as num?)?.toInt();
    final integrityOk = status['integrityOk'] == true;
    final integrityReason = status['integrityReason'] as String? ?? '';
    final elevated = status['elevated'] == true;
    final isPlaying = phase == 'playing';
    final isArmed = phase == 'armed';

    final step = !inputEnabled
        ? 0
        : isPlaying || isArmed
        ? 2
        : 1;

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          heading(t('Windows 游戏内自动演奏', 'Windows 遊戲內自動演奏', 'Windows In-Game Auto-Play', 'Windows ゲーム内自動演奏'), [
            IconButton(
              onPressed: () => winAction('winStatus'),
              tooltip: t('刷新游戏状态', '重新整理遊戲狀態', 'Refresh game status', 'ゲーム状態を更新'),
              icon: const Icon(Icons.refresh_rounded),
            ),
            IconButton(
              onPressed: windowsGuide,
              tooltip: t('自动演奏指南', '自動演奏指南', 'Auto-play guide', '自動演奏ガイド'),
              icon: const Icon(Icons.help_outline_rounded),
            ),
          ]),
          const SizedBox(height: 16),
          cushion(
            color: const Color(0xffffe9ea),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.warning_amber_rounded,
                  size: 20,
                  color: Color(0xffb8324f),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    t(
                      '自动演奏通过 Windows 前台 SendInput 发送扫描码，可能违反《星布谷地》公平运营规则并导致账号受限或封禁。请先关闭游戏内聊天框。',
                      '自動演奏透過 Windows 前景 SendInput 傳送掃描碼，可能違反《星布穀地》公平營運規則並導致帳號受限或遭停權。請先關閉遊戲內聊天框。',
                      'Auto-play sends foreground Windows SendInput scan codes and may violate game fair-play rules. Always close in-game chat first.',
                      '自動演奏は Windows の前面 SendInput でスキャンコードを送信します。規約違反やアカウント停止のリスクがあります。必ずチャット欄を閉じてください。',
                    ),
                    style: const TextStyle(
                      color: Color(0xffa02a45),
                      fontWeight: FontWeight.w800,
                      fontSize: 13,
                      height: 1.45,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          LayoutBuilder(
            builder: (ctx, box) {
              final twoCol = box.maxWidth >= 780;
              final statusCard = _winGameStatusCard(
                gameRunning: gameRunning,
                clientIl: clientIl,
                gameIl: gameIl,
                integrityOk: integrityOk,
                integrityReason: integrityReason,
                elevated: elevated,
              );
              final songCard = _winSelectedSongCard(song, isPlaying || isArmed);
              if (!twoCol) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    statusCard,
                    const SizedBox(height: 14),
                    songCard,
                  ],
                );
              }
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(child: songCard),
                  const SizedBox(width: 14),
                  Expanded(child: statusCard),
                ],
              );
            },
          ),
          sectionTitle(t('游戏输入控制', '遊戲輸入控制', 'Game input controls', 'ゲーム入力コントロール'), mint),
          cushion(
            padding: const EdgeInsets.fromLTRB(18, 16, 18, 18),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    t('启用游戏输入（注册全局 F8 热键）', '啟用遊戲輸入（註冊全域 F8 熱鍵）', 'Enable game input (Global F8 hotkey)', 'ゲーム入力を有効化（グローバル F8）'),
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
                  ),
                  subtitle: Text(
                    inputEnabled
                        ? (hotkeyRegistered
                            ? t(
                                'F8 热键已注册：切回游戏按 F8 启动，演奏中按 F8 或切窗立即停止。',
                                'F8 熱鍵已註冊：切回遊戲按 F8 啟動，演奏中按 F8 或切窗立即停止。',
                                'F8 registered: press F8 in-game to start; press F8 or switch windows to stop.',
                                'F8 登録済み：ゲーム内で F8 開始、演奏中に F8 またはウィンドウ切替で即停止。',
                              )
                            : t(
                                'F8 热键注册失败（可能被其他程序占用），仍可使用「切回后开始」。',
                                'F8 熱鍵註冊失敗（可能被其他程式佔用），仍可使用「切回後開始」。',
                                'F8 hotkey registration failed (in use by another app). Use "Switch & start" instead.',
                                'F8 の登録に失敗しました（他アプリと競合）。「切替後に開始」を使用できます。',
                              ))
                        : t(
                            '默认关闭，不向任何其他窗口发送按键。结束后建议关闭以释放全局热键。',
                            '預設關閉，不向任何其他視窗傳送按鍵。結束後建議關閉以釋放全域熱鍵。',
                            'Off by default—no input is sent to other windows. Turn off when finished to release F8.',
                            '既定ではオフです。終了後はオフにしてグローバルホットキーを解放してください。',
                          ),
                    style: const TextStyle(fontSize: 13, height: 1.4),
                  ),
                  value: inputEnabled,
                  onChanged: (v) => _toggleWinGameInput(v),
                ),
                const Divider(height: 22, color: Color(0xfff3e9ee)),
                Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Chunky(
                      height: 46,
                      fontSize: 14,
                      icon: isArmed
                          ? Icons.hourglass_top_rounded
                          : Icons.play_arrow_rounded,
                      label: isArmed
                          ? t(
                              '等待切回游戏（$armSeconds 秒）',
                              '等待切回遊戲（$armSeconds 秒）',
                              'Switch to game (${armSeconds}s)',
                              'ゲームへ切替待ち（$armSeconds 秒）',
                            )
                          : t('切回后开始（15 秒）', '切回後開始（15 秒）', 'Switch & start (15s)', '切替後に開始（15秒）'),
                      onPressed: inputEnabled && !isPlaying && !isArmed && song != null
                          ? () async {
                              await syncWinTrack();
                              await winAction('winArmStart');
                            }
                          : null,
                    ),
                    if (isPlaying || isArmed)
                      Chunky(
                        height: 46,
                        fontSize: 14,
                        tone: Tone.danger,
                        icon: Icons.stop_rounded,
                        label: t('立即停止', '立即停止', 'Stop now', '今すぐ停止'),
                        onPressed: () => winAction('winStop'),
                      ),
                    FilterChip(
                      selected: winAlwaysOnTop,
                      avatar: Icon(
                        winAlwaysOnTop
                            ? Icons.push_pin_rounded
                            : Icons.push_pin_outlined,
                        size: 16,
                        color: winAlwaysOnTop ? Colors.white : ink,
                      ),
                      label: Text(
                        t('窗口置顶', '視窗置頂', 'Always on top', '最前面に表示'),
                      ),
                      onSelected: (v) => setWinAlwaysOnTop(v),
                    ),
                  ],
                ),
                if (isPlaying || sentEvents > 0 || stopReason.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: isPlaying
                          ? const Color(0xffe6f7ee)
                          : stopReason == 'completed'
                          ? const Color(0xffe6f3ff)
                          : stopReason.isNotEmpty && stopReason != 'user_stop' && stopReason != 'hotkey'
                          ? const Color(0xffffe7ef)
                          : cream,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: Colors.white),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(
                              isPlaying
                                  ? Icons.music_note_rounded
                                  : stopReason == 'completed'
                                  ? Icons.check_circle_rounded
                                  : Icons.info_outline_rounded,
                              size: 18,
                              color: isPlaying
                                  ? const Color(0xff1f7a4c)
                                  : stopReason == 'completed'
                                  ? const Color(0xff286399)
                                  : orange,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                isPlaying
                                    ? t(
                                        '正在向 PetitPlanet.exe 发送按键（按 F8 或切窗即停）',
                                        '正在向 PetitPlanet.exe 傳送按鍵（按 F8 或切窗即停）',
                                        'Sending keys to PetitPlanet.exe (press F8 or switch window to stop)',
                                        'PetitPlanet.exe へ送信中（F8 またはウィンドウ切替で停止）',
                                      )
                                    : _stopReasonText(stopReason),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13,
                                ),
                              ),
                            ),
                          ],
                        ),
                        if (totalEvents > 0) ...[
                          const SizedBox(height: 8),
                          ClipRRect(
                            borderRadius: BorderRadius.circular(6),
                            child: LinearProgressIndicator(
                              value: (sentEvents / totalEvents).clamp(0.0, 1.0),
                              minHeight: 7,
                              backgroundColor: Colors.white,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            t(
                              '已发送 $sentEvents / $totalEvents 个按键事件 · 最大调度延迟 $maxDriftMs ms',
                              '已傳送 $sentEvents / $totalEvents 個按鍵事件 · 最大排程延遲 $maxDriftMs ms',
                              'Sent $sentEvents / $totalEvents events · Max drift $maxDriftMs ms',
                              '送信済み $sentEvents / $totalEvents · 最大遅延 $maxDriftMs ms',
                            ),
                            style: const TextStyle(
                              fontSize: 12,
                              color: softInk,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
          sectionTitle(t('三步上手', '三步上手', 'Three steps', '3 ステップ'), peach),
          cushion(
            padding: const EdgeInsets.fromLTRB(16, 18, 16, 8),
            Column(
              children: [
                stepRow(
                  0,
                  step,
                  t('在游戏内打开乐器演奏界面并关闭聊天框', '在遊戲內開啟樂器演奏介面並關閉聊天框', 'Open in-game instrument & close chat', '楽器画面を開きチャットを閉じる'),
                  t(
                    '确认《星布谷地》(PetitPlanet.exe) 处于竖笛或吉他界面。程序仅核验进程与焦点，无法判断是否在演奏。',
                    '確認《星布穀地》(PetitPlanet.exe) 處於直笛或吉他介面。程式僅核驗程序與焦點，無法判斷是否在演奏。',
                    'Open recorder or guitar in PetitPlanet.exe. The client verifies process & focus only.',
                    'PetitPlanet.exe で楽器画面を開きます。アプリはウィンドウのフォーカスのみを確認します。',
                  ),
                  null,
                ),
                stepRow(
                  1,
                  step,
                  t('勾选「启用游戏输入」并确认权限匹配', '勾選「啟用遊戲輸入」並確認權限匹配', 'Enable game input & verify privilege level', 'ゲーム入力を有効化し権限を確認'),
                  t(
                    '若游戏以管理员权限运行而客户端为普通权限，Windows 会静默拦截输入，本页会在发送前自动提示并阻止。',
                    '若遊戲以管理員權限執行而用戶端為一般權限，Windows 會靜默攔截輸入，本頁會在傳送前自動提示並阻止。',
                    'Windows blocks SendInput from a lower integrity level. This page checks and warns before sending.',
                    'ゲームが管理者権限の場合、通常権限からの入力は遮断されます。送信前に自動で警告します。',
                  ),
                  null,
                ),
                stepRow(
                  2,
                  step,
                  t('点击「切回后开始」或切回游戏按 F8', '點選「切回後開始」或切回遊戲按 F8', 'Click Switch & start, or press F8 in-game', '「切替後に開始」またはゲーム内で F8'),
                  t(
                    '松开修饰键和演奏键后自动开弹。演奏中随时按 F8 或切换窗口立即停止并释放所有按键。',
                    '鬆開修飾鍵和演奏鍵後自動開彈。演奏中隨時按 F8 或切換視窗立即停止並釋放所有按鍵。',
                    'Release modifier/play keys to begin. Press F8 or switch windows anytime to stop cleanly.',
                    'キーを離すと自動開始します。演奏中は F8 またはウィンドウ切替で即停止します。',
                  ),
                  null,
                  last: true,
                ),
              ],
            ),
          ),
          sectionTitle(
            t('本机安全按键演示（不发送到游戏）', '本機安全按鍵示範（不傳送到遊戲）', 'Local key visualizer (safe dry-run)', 'ローカルキー動作テスト（ゲーム送信なし）'),
            lilac,
          ),
          _LocalKeyProbeCard(home: this, song: song),
        ],
      ),
    );
  }

  Widget _winSelectedSongCard(Song? song, bool locked) => cushion(
    padding: const EdgeInsets.fromLTRB(18, 16, 18, 18),
    Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              width: 10,
              height: 10,
              decoration: const BoxDecoration(color: peach, shape: BoxShape.circle),
            ),
            const SizedBox(width: 8),
            Text(
              t('当前曲目', '目前曲目', 'Selected song', '選択中の曲'),
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w900, color: softInk),
            ),
            const Spacer(),
            if (song != null) instrumentBadge(song.instrument, instrumentName(song.instrument)),
          ],
        ),
        const SizedBox(height: 10),
        Text(
          song?.title ?? t('尚未选曲', '尚未選曲', 'No song selected', '曲がありません'),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 22,
            height: 1.2,
            fontWeight: FontWeight.w900,
          ),
        ),
        if (song != null) ...[
          const SizedBox(height: 6),
          Text(
            [
              '${player['bpm']} BPM',
              t(
                '从第 ${(player['bar'] as int? ?? 0) + 1} 小节',
                '從第 ${(player['bar'] as int? ?? 0) + 1} 小節',
                'From bar ${(player['bar'] as int? ?? 0) + 1}',
                '${(player['bar'] as int? ?? 0) + 1} 小節から',
              ),
              if (player['repeat'] == true) t('单曲循环', '單曲循環', 'Repeat', 'リピート'),
            ].join(' · '),
            style: const TextStyle(
              color: softInk,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
        const SizedBox(height: 14),
        Row(
          spacing: 10,
          children: [
            Expanded(
              child: Chunky(
                tone: Tone.white,
                height: 42,
                fontSize: 14,
                icon: Icons.queue_music_rounded,
                label: t('换一首', '換一首', 'Change song', '曲を変更'),
                onPressed: current == null || locked ? null : chooseSong,
              ),
            ),
            Expanded(
              child: Chunky(
                tone: Tone.white,
                height: 42,
                fontSize: 14,
                icon: Icons.tune_rounded,
                label: t('演奏设置', '演奏設定', 'Settings', '演奏設定'),
                onPressed: song == null || locked ? null : () => sheetOptions(song),
              ),
            ),
          ],
        ),
      ],
    ),
  );

  Widget _winGameStatusCard({
    required bool gameRunning,
    required int? clientIl,
    required int? gameIl,
    required bool integrityOk,
    required String integrityReason,
    required bool elevated,
  }) {
    final badgeColor = !gameRunning
        ? const Color(0xfff5e7dc)
        : integrityOk
        ? const Color(0xffe6f7ee)
        : const Color(0xffffe7ef);
    final badgeTextColor = !gameRunning
        ? softInk
        : integrityOk
        ? const Color(0xff1f7a4c)
        : const Color(0xffc0446b);
    final badgeLabel = !gameRunning
        ? t('未检测到 PetitPlanet.exe', '未偵測到 PetitPlanet.exe', 'PetitPlanet.exe not running', 'PetitPlanet.exe 未起動')
        : integrityOk
        ? t('权限匹配，可安全发送', '權限匹配，可安全傳送', 'Privilege OK', '権限一致・送信可能')
        : t('权限不匹配，已拦截', '權限不匹配，已攔截', 'Privilege mismatch', '権限不一致・送信ブロック');

    return cushion(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 18),
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 10,
                height: 10,
                decoration: BoxDecoration(
                  color: gameRunning && integrityOk ? mint : sunny,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 8),
              Text(
                t('游戏与权限检测', '遊戲與權限檢測', 'Game & privilege check', 'ゲーム・権限チェック'),
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w900, color: softInk),
              ),
              const Spacer(),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: ShapeDecoration(color: badgeColor, shape: const StadiumBorder()),
                child: Text(
                  badgeLabel,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: badgeTextColor,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            '${t('客户端权限', '用戶端權限', 'Client level', 'クライアント権限')}：${_integrityLabel(clientIl)}',
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(
            '${t('游戏进程权限', '遊戲處理程序權限', 'Game level', 'ゲーム権限')}：${gameRunning ? _integrityLabel(gameIl) : t('未运行', '未執行', 'Not running', '未起動')}',
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
          ),
          if (gameRunning && !integrityOk) ...[
            const SizedBox(height: 10),
            Text(
              _stopReasonText(integrityReason),
              style: const TextStyle(
                fontSize: 12,
                color: Color(0xffb8324f),
                fontWeight: FontWeight.w700,
                height: 1.4,
              ),
            ),
          ],
          if (!elevated) ...[
            const SizedBox(height: 10),
            Chunky(
              height: 40,
              fontSize: 13,
              tone: gameRunning && !integrityOk ? Tone.peach : Tone.white,
              icon: Icons.admin_panel_settings_rounded,
              label: t(
                '以管理员身份重启客户端',
                '以管理員身分重新啟動用戶端',
                'Relaunch as Administrator',
                '管理者として再起動',
              ),
              onPressed: () async {
                final ok = await controls.invokeMethod<bool>(
                  'winRelaunchAdmin',
                );
                if (ok != true && mounted) {
                  notice(
                    t(
                      '已取消或无法提权重启',
                      '已取消或無法提權重啟',
                      'Elevation cancelled or failed',
                      '再起動がキャンセルされました',
                    ),
                  );
                }
              },
            ),
            if (!gameRunning)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(
                  t(
                    '如果游戏是以管理员权限启动的，点此一键提权重启即可，无需手动右键。',
                    '如果遊戲是以管理員權限啟動的，點此一鍵提權重啟即可，無需手動右鍵。',
                    'If the game runs as Administrator, click above to elevate automatically.',
                    'ゲームが管理者権限で起動している場合は、上のボタンからワンクリックで再起動できます。',
                  ),
                  style: const TextStyle(
                    fontSize: 12,
                    color: softInk,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
          ],
        ],
      ),
    );
  }

  Future<void> windowsGuide() => page(
    Backdrop(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: Text(t('Windows 自动演奏指南', 'Windows 自動演奏指南', 'Windows Auto-Play Guide', 'Windows 自動演奏ガイド'))),
        body: SafeArea(
          top: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 760),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 28),
                children: [
                  cushion(
                    padding: const EdgeInsets.all(18),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          t('1. 准备游戏演奏界面', '1. 準備遊戲演奏介面', '1. Prepare the in-game instrument', '1. ゲーム内の楽器画面を準備'),
                          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          t(
                            '在 PC 版《星布谷地》(PetitPlanet.exe) 中打开竖笛或吉他演奏界面，并确认聊天框已关闭。客户端只能校验前台进程，无法识别游戏内是否正处于演奏界面。',
                            '在 PC 版《星布穀地》(PetitPlanet.exe) 中開啟直笛或吉他演奏介面，並確認聊天框已關閉。用戶端只能驗證前景處理程序，無法辨識遊戲內是否正處於演奏介面。',
                            'Open recorder or guitar in PetitPlanet.exe and ensure chat is closed. The client checks foreground process only.',
                            'PC版 PetitPlanet.exe で楽器画面を開き、チャット欄を閉じてください。',
                          ),
                          style: const TextStyle(height: 1.55, color: softInk, fontWeight: FontWeight.w600),
                        ),
                        const Divider(height: 28, color: Color(0xfff3e9ee)),
                        Text(
                          t('2. 进程权限（完整性级别）要求', '2. 程序權限（完整性級別）要求', '2. Windows Integrity Level', '2. プロセス権限（整合性レベル）'),
                          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          t(
                            '受 Windows UIPI 安全限制，普通权限进程 (0x2000) 无法通过 SendInput 向管理员权限进程 (0x3000) 发送键盘输入。建议优先让游戏和客户端都以普通权限运行；若游戏为管理员权限，可点本页的「以管理员身份重启客户端」。',
                            '受 Windows UIPI 安全限制，一般權限程序 (0x2000) 無法透過 SendInput 向管理員權限程序 (0x3000) 傳送鍵盤輸入。建議優先讓遊戲和用戶端都以一般權限執行；若遊戲為管理員權限，可點本頁的「以管理員身分重新啟動用戶端」。',
                            'Windows UIPI blocks SendInput from Medium (0x2000) to High (0x3000) processes. Prefer running both at normal privileges, or relaunch Bugu Tunes as Administrator.',
                            'Windows UIPI の制限により、通常権限(0x2000)から管理者権限(0x3000)へは SendInput が届きません。両方通常権限で起動するか、管理者として再起動してください。',
                          ),
                          style: const TextStyle(height: 1.55, color: softInk, fontWeight: FontWeight.w600),
                        ),
                        const Divider(height: 28, color: Color(0xfff3e9ee)),
                        Text(
                          t('3. 启动与安全停止机制', '3. 啟動與安全停止機制', '3. Starting & safety stops', '3. 開始と安全停止'),
                          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          t(
                            '• 勾选「启用游戏输入」后，可点「切回后开始」在 15 秒内切回游戏自动启动，或切回游戏后直接按 F8 启动。\n• 播放期间按 F8、切换窗口、或系统卡顿导致调度延迟超过 100 ms 时，程序会立即停止并主动发送抬键事件释放所有按住的键。\n• 竖笛自动按住延音并在重复音间留出最多 30 ms 抬键间隔；吉他每次拨弦发送短按。',
                            '• 勾選「啟用遊戲輸入」後，可點「切回後開始」在 15 秒內切回遊戲自動啟動，或切回遊戲後直接按 F8 啟動。\n• 播放期間按 F8、切換視窗、或系統卡頓導致排程延遲超過 100 ms 時，程式會立即停止並主動傳送抬鍵事件釋放所有按住的鍵。\n• 直笛自動按住延音並在重複音間留出最多 30 ms 抬鍵間隔；吉他每次撥弦傳送短按。',
                            '• Enable game input, then either click "Switch & start" (15s window) or press F8 in-game.\n• Pressing F8, switching windows, or timing drift >100 ms stops playback immediately and releases held keys.\n• Recorder holds sustain with up to 30 ms gap between repeated notes; guitar sends short strum taps.',
                            '• 「ゲーム入力」有効後、「切替後に開始」またはゲーム内で F8 で開始します。\n• F8、ウィンドウ切替、または 100 ms 超の遅延で即停止し、押下中のキーを解放します。\n• リコーダーは長押し対応、ギターは短押しで演奏します。',
                          ),
                          style: const TextStyle(height: 1.6, color: softInk, fontWeight: FontWeight.w600),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

/// 本机按键演示卡片：复刻 docs/windows.md 中的安全演示模式，不向游戏发任何按键。
class _LocalKeyProbeCard extends StatefulWidget {
  const _LocalKeyProbeCard({required this.home, required this.song});
  final _RecorderPageState home;
  final Song? song;
  @override
  State<_LocalKeyProbeCard> createState() => _LocalKeyProbeCardState();
}

class _LocalKeyProbeCardState extends State<_LocalKeyProbeCard> {
  bool useProbe = true;
  bool running = false;
  final pressed = List<bool>.filled(7, false);
  final timers = <Timer>[];
  int eventsDone = 0;
  int eventsTotal = 0;

  @override
  void dispose() {
    _stop();
    super.dispose();
  }

  void _stop() {
    for (final timer in timers) {
      timer.cancel();
    }
    timers.clear();
    for (var i = 0; i < 7; i++) {
      pressed[i] = false;
    }
    running = false;
  }

  void _start() {
    _stop();
    final t = widget.home;
    final Song source = useProbe || widget.song == null
        ? Song({
            'id': 'probe000',
            'title': t.t('按键测试', '按鍵測試', 'Key probe', 'キーテスト'),
            'bpm': 120,
            'sheet': _WindowsPerformance._probeSheet,
            'published_at': '2026-12-19T00:00:00Z',
          })
        : widget.song!;
    final bpm = useProbe || widget.song == null
        ? 120
        : (t.player['bpm'] as int? ?? source.bpm);
    final startBeat = useProbe || widget.song == null
        ? 0
        : source.bars[(t.player['bar'] as int? ?? 0).clamp(0, source.bars.length - 1)];

    final events = <({int ms, int key, bool down})>[];
    for (final [key, s, e] in source.notes) {
      if (e <= startBeat) continue;
      if (source.instrument == Instrument.guitar && s < startBeat) continue;
      final a = math.max(s.toDouble(), startBeat.toDouble());
      final downMs = ((a - startBeat) * 60000 / bpm).round();
      final endMs = ((e - startBeat) * 60000 / bpm).round();
      if (endMs <= downMs) continue;
      final int gap = source.instrument == Instrument.guitar
          ? (endMs - downMs) - math.min(35, math.max(15, (endMs - downMs) ~/ 2))
          : math.min(30, ((endMs - downMs) / 4).ceil());
      final int upMs = math.max(downMs + 1, endMs - gap);
      events.add((ms: downMs, key: key.toInt(), down: true));
      events.add((ms: upMs, key: key.toInt(), down: false));
    }
    events.sort((a, b) => a.ms != b.ms ? a.ms.compareTo(b.ms) : (a.down ? 1 : -1));
    if (events.isEmpty) return;

    setState(() {
      running = true;
      eventsDone = 0;
      eventsTotal = events.length;
    });

    for (final ev in events) {
      timers.add(
        Timer(Duration(milliseconds: ev.ms), () {
          if (!mounted) return;
          setState(() {
            pressed[ev.key] = ev.down;
            eventsDone++;
          });
        }),
      );
    }
    final endMs = events.last.ms + 120;
    timers.add(
      Timer(Duration(milliseconds: endMs), () {
        if (!mounted) return;
        setState(() => _stop());
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final h = widget.home;
    final instrument = useProbe || widget.song == null
        ? Instrument.recorder
        : widget.song!.instrument;
    final letters = h.player['sheetLetters'] as bool? ?? true;
    return cushion(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 18),
      Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              ChoiceChip(
                label: Text(h.t('内置按键测试（120 BPM）', '內建按鍵測試（120 BPM）', 'Built-in key probe (120 BPM)', 'キーテスト（120 BPM）')),
                selected: useProbe,
                onSelected: running ? null : (_) => setState(() => useProbe = true),
              ),
              if (widget.song != null)
                ChoiceChip(
                  label: Text(widget.song!.title),
                  selected: !useProbe,
                  onSelected: running ? null : (_) => setState(() => useProbe = false),
                ),
              const SizedBox(width: 6),
              Chunky(
                height: 38,
                fontSize: 13,
                tone: running ? Tone.danger : Tone.white,
                icon: running ? Icons.stop_rounded : Icons.play_arrow_rounded,
                label: running
                    ? h.t('停止演示', '停止示範', 'Stop demo', 'テスト停止')
                    : h.t('开始本机演示', '開始本機示範', 'Start local test', 'ローカルテスト開始'),
                onPressed: running ? () => setState(_stop) : _start,
              ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            spacing: 10,
            children: [
              for (var i = 0; i < 7; i++)
                Expanded(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxHeight: 72),
                    child: RoundKey(
                      index: i,
                      instrument: instrument,
                      letters: letters,
                      pressed: pressed[i],
                      onTap: () async {
                        try {
                          await h.audio.play(
                            [[i, 0, instrument == Instrument.guitar ? 2800 : 350]],
                            instrument == Instrument.guitar ? 2800 : 350,
                            instrument: instrument,
                            audition: true,
                          );
                        } on PlatformException {
                          h.notice(
                            h.t('请先停止自动演奏', '請先停止自動演奏', 'Stop auto-play first', '自動演奏を停止してください'),
                          );
                        }
                      },
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            running
                ? h.t(
                    '仅在本窗口演示按键按下/抬起（$eventsDone / $eventsTotal），不向游戏发送任何输入。',
                    '僅在本視窗示範按鍵按下/抬起（$eventsDone / $eventsTotal），不向遊戲傳送任何輸入。',
                    'Visualizing key down/up locally ($eventsDone / $eventsTotal). No input sent to the game.',
                    'このウィンドウ内のみで表示中（$eventsDone / $eventsTotal）。ゲームへは送信しません。',
                  )
                : h.t(
                    '可点击上方任意琴键试听单音，或点击「开始本机演示」核对按键时序与重复音间隔。',
                    '可點選上方任意琴鍵試聽單音，或點選「開始本機示範」核對按鍵時序與重複音間隔。',
                    'Click any key to audition a note, or run a safe local timing visualization.',
                    'キーをクリックして試聴するか、ローカルテストでタイミングを確認できます。',
                  ),
            style: const TextStyle(fontSize: 12, color: softInk, fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}
