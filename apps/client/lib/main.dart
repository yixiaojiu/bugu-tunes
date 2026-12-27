import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'dart:math' as math;

import 'package:webview_flutter/webview_flutter.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter/scheduler.dart' show Ticker;

import 'announcement/announcement.dart';
import 'catalog.dart';
import 'diagnostics.dart';
import 'ensemble/ensemble.dart';
import 'songs.dart';
import 'music_tiles/plan.dart';
import 'sheet/song_export.dart';
import 'windows_updater.dart';

part 'ui.dart';
part 'music_tiles/tiles.dart';
part 'music_tiles/game.dart';
part 'windows_store.dart';
part 'settings.dart';
part 'home.dart';
part 'announcement/announcement_ui.dart';
part 'library/library_page.dart';
part 'library/guide_page.dart';
part 'performance/performance_page.dart';
part 'performance/windows_performance_page.dart';
part 'performance/guide.dart';
part 'sheet/song_page.dart';
part 'sheet/sheet_view.dart';
part 'sheet/preview.dart';
part 'sheet/practice_pad.dart';
part 'ensemble/ensemble_page.dart';
part 'ensemble/ensemble_sheet.dart';
part 'ensemble/song_picker.dart';
part 'editor/creation_page.dart';
part 'editor/song_editor.dart';
part 'account/profile_page.dart';
part 'account/auth_page.dart';
part 'account/submissions_page.dart';
part 'account/community_api.dart';
part 'account/turnstile.dart';

const controls = MethodChannel('top.yixiaojiu.bugu_tunes/recorder');

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  FlutterError.onError = (details) {
    diagnostic?.call(
      'flutter ${diagnosticError(details.exception, details.stack)}',
    );
    FlutterError.presentError(details);
  };
  ui.PlatformDispatcher.instance.onError = (error, stack) {
    diagnostic?.call('uncaught ${diagnosticError(error, stack)}');
    return false;
  };
  runApp(const BuguTunes());
}

String appName(BuildContext context) =>
    switch (Localizations.localeOf(context).toLanguageTag()) {
      'zh-TW' => '布穀小調',
      'en' => 'Bugu Tunes',
      'ja' => 'ブグメロディ',
      _ => '布谷小调',
    };

Locale preferredLocale(List<Locale> locales) {
  for (final locale in locales) {
    if (locale.languageCode != 'zh') continue;
    final traditional = locale.scriptCode == 'Hant' ||
        (locale.scriptCode == null && const ['TW', 'HK', 'MO'].contains(locale.countryCode));
    return traditional ? const Locale('zh', 'TW') : const Locale('zh');
  }
  for (final locale in locales) {
    if (['en', 'ja'].contains(locale.languageCode)) {
      return Locale(locale.languageCode);
    }
  }
  return const Locale('zh');
}

class BuguTunes extends StatefulWidget {
  const BuguTunes({super.key});
  @override
  State<BuguTunes> createState() => _BuguTunesState();
}

class _BuguTunesState extends State<BuguTunes> {
  String language = 'auto';
  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    onGenerateTitle: appName,
    localizationsDelegates: GlobalMaterialLocalizations.delegates,
    supportedLocales: const [Locale('zh'), Locale('zh', 'TW'), Locale('en'), Locale('ja')],
    locale: switch (language) {
      'auto' => null,
      'zh-TW' => const Locale('zh', 'TW'),
      _ => Locale(language),
    },
    localeListResolutionCallback: (locales, _) =>
        preferredLocale(locales ?? const []),
    theme: theme,
    home: RecorderPage(
      onLanguage: (value) {
        if (language != value) setState(() => language = value);
      },
    ),
  );
}

final theme = ThemeData(
  useMaterial3: true,
  fontFamily: 'Nunito',
  colorScheme: ColorScheme.fromSeed(
    seedColor: peach,
    primary: peachDeep,
    onPrimary: Colors.white,
    secondary: orange,
    surface: cream,
    onSurface: ink,
  ),
  scaffoldBackgroundColor: cream,
  splashFactory: InkSparkle.splashFactory,
  appBarTheme: const AppBarTheme(
    backgroundColor: Colors.transparent,
    surfaceTintColor: Colors.transparent,
    scrolledUnderElevation: 0,
    foregroundColor: ink,
    systemOverlayStyle: SystemUiOverlayStyle.dark,
    titleTextStyle: TextStyle(
      fontFamily: 'Nunito',
      color: ink,
      fontSize: 20,
      fontWeight: FontWeight.w900,
    ),
  ),
  textButtonTheme: TextButtonThemeData(
    style: TextButton.styleFrom(
      foregroundColor: orange,
      textStyle: const TextStyle(
        fontFamily: 'Nunito',
        fontSize: 14,
        height: 20 / 14,
        fontWeight: FontWeight.w800,
      ),
    ),
  ),
  filledButtonTheme: FilledButtonThemeData(
    style: FilledButton.styleFrom(
      backgroundColor: peach,
      foregroundColor: Colors.white,
      minimumSize: const Size(48, 48),
      textStyle: const TextStyle(
        fontFamily: 'Nunito',
        fontSize: 14,
        height: 20 / 14,
        fontWeight: FontWeight.w900,
      ),
    ),
  ),
  inputDecorationTheme: InputDecorationTheme(
    filled: true,
    fillColor: Colors.white,
    hintStyle: const TextStyle(color: softInk),
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(18),
      borderSide: BorderSide.none,
    ),
    focusedBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(18),
      borderSide: const BorderSide(color: peach, width: 2),
    ),
  ),
  chipTheme: ChipThemeData(
    showCheckmark: false,
    side: BorderSide.none,
    shape: const StadiumBorder(),
    color: WidgetStateProperty.resolveWith(
      (states) => states.contains(WidgetState.selected) ? peach : Colors.white,
    ),
    labelStyle: const TextStyle(color: ink, fontWeight: FontWeight.w800),
    secondaryLabelStyle: const TextStyle(
      color: Colors.white,
      fontWeight: FontWeight.w900,
    ),
  ),
  sliderTheme: const SliderThemeData(
    activeTrackColor: peach,
    inactiveTrackColor: keyShadow,
    thumbColor: peachDeep,
    trackHeight: 6,
  ),
  switchTheme: SwitchThemeData(
    trackColor: WidgetStateProperty.resolveWith(
      (states) => states.contains(WidgetState.selected) ? peach : keyShadow,
    ),
    thumbColor: const WidgetStatePropertyAll(Colors.white),
    trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
  ),
  progressIndicatorTheme: const ProgressIndicatorThemeData(color: peach),
  bottomSheetTheme: const BottomSheetThemeData(
    backgroundColor: cream,
    surfaceTintColor: Colors.transparent,
    dragHandleColor: keyShadow,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
    ),
  ),
  dialogTheme: const DialogThemeData(
    backgroundColor: cream,
    surfaceTintColor: Colors.transparent,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.all(Radius.circular(28)),
    ),
    titleTextStyle: TextStyle(
      fontFamily: 'Nunito',
      color: ink,
      fontSize: 20,
      fontWeight: FontWeight.w900,
    ),
  ),
  popupMenuTheme: PopupMenuThemeData(
    color: Colors.white,
    surfaceTintColor: Colors.transparent,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
    textStyle: const TextStyle(color: ink, fontWeight: FontWeight.w700),
  ),
  snackBarTheme: SnackBarThemeData(
    behavior: SnackBarBehavior.floating,
    backgroundColor: ink,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    contentTextStyle: const TextStyle(
      fontFamily: 'Nunito',
      color: Colors.white,
      fontWeight: FontWeight.w700,
    ),
  ),
  listTileTheme: const ListTileThemeData(
    iconColor: ink,
    titleTextStyle: TextStyle(
      fontFamily: 'Nunito',
      color: ink,
      fontSize: 16,
      fontWeight: FontWeight.w800,
    ),
    subtitleTextStyle: TextStyle(
      fontFamily: 'Nunito',
      color: softInk,
      fontSize: 13,
    ),
  ),
  textTheme: ThemeData.light().textTheme.apply(
    fontFamily: 'Nunito',
    bodyColor: ink,
    displayColor: ink,
  ),
);

class RecorderPage extends StatefulWidget {
  const RecorderPage({super.key, required this.onLanguage});
  final ValueChanged<String> onLanguage;
  @override
  State<RecorderPage> createState() => _RecorderPageState();
}

class _RecorderPageState extends State<RecorderPage>
    with WidgetsBindingObserver {
  final changes = ValueNotifier<int>(0);
  final search = TextEditingController();
  final favoriteSearch = TextEditingController();
  String favoriteSort = 'saved';
  final scroll = ScrollController();
  late Catalog catalog;
  Timer? announcementTimer;
  List<Announcement> announcementHistory = [];
  List<Announcement> unreadAnnouncements = [];
  final hiddenBanners = <String>{};
  WindowsPlayerStore? winStore;
  Map<String, dynamic> winStatus = {};
  WindowsDiagnostics? windowsLogs;
  bool exportingLogs = false;
  bool winAlwaysOnTop = false;
  late String version;
  late int code;
  Map<String, dynamic> player = {};
  List<Song> songs = [];
  Map<String, Map<String, EnsemblePartner>> partners = {};
  int section = 0;
  int myTab = 0;
  String source = 'all';
  Instrument? instrumentFilter;
  bool ensembleOnly = false;
  bool blueprintOnly = false;
  bool favoritesOnly = false;
  LibrarySort librarySort = LibrarySort.recommended;
  int libraryLimit = 24;
  String? tag;
  int? difficulty;
  bool expanded = false;
  late final CommunityApi api;
  final audio = PreviewAudio();
  String? link;
  bool busy = false;
  bool syncing = false;
  Future<void> pendingPublish = Future.value();
  bool ready = false;
  String get lang => Localizations.localeOf(context).toLanguageTag();
  String t(String zh, String zhTW, String en, String ja) => switch (lang) {
    'zh-TW' => zhTW,
    'en' => en,
    'ja' => ja,
    _ => zh,
  };
  List<String> ids(String key) => List<String>.from(player[key]);
  bool get enabled => player['connected'] == true;
  bool get floating => player['floating'] == true;
  bool get updateAvailable => (catalog.release?.code ?? 0) > code;
  bool get unreadUpdate =>
      updateAvailable && catalog.seenVersion != catalog.release!.code;
  Song? get current => songs.where((s) => s.id == player['song']).firstOrNull;
  String instrumentName(Instrument instrument) => switch (instrument) {
    Instrument.recorder => t('竖笛', '直笛', 'Recorder', 'リコーダー'),
    Instrument.musicTiles => t("音乐地砖", "音樂地磚", "Music tiles", "音楽タイル"),
    Instrument.guitar => t('吉他', '吉他', 'Guitar', 'ギター'),
  };
  String get target => kDebugMode
      ? t('乐器模拟台', '樂器模擬器', 'Instrument simulator', '楽器シミュレーター')
      : t('游戏内乐器', '遊戲內樂器', 'the in-game instrument', 'ゲーム内の楽器');

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    controls.setMethodCallHandler((call) async {
      switch (call.method) {
        case 'connection':
          if (ready) await action('status');
        case 'position':
          final nextPos = call.arguments as int;
          if (nextPos < 0) audio.auditioning = false;
          if (!audio.auditioning || nextPos < 0) {
            audio.position.value = nextPos;
          }
        case 'playerChanged':
          if (ready) apply(Map<String, dynamic>.from(call.arguments as Map));
        case 'winStateChanged':
          if (mounted) {
            applyWinStatus(Map<String, dynamic>.from(call.arguments as Map));
          }
        case 'openSong':
          link = call.arguments as String;
          if (ready) await resolveLink();
        default:
          throw MissingPluginException();
      }
    });
    initialize();
  }

  @override
  void dispose() {
    announcementTimer?.cancel();
    changes.dispose();
    search.dispose();
    favoriteSearch.dispose();
    scroll.dispose();
    controls.setMethodCallHandler(null);
    diagnostic = null;
    audio.position.dispose();
    audio.ready.dispose();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.inactive && !isDesktopPlatform) {
      audio.stop();
    }
    if (state == AppLifecycleState.detached) audio.stop();
    if (state == AppLifecycleState.resumed && ready) {
      action('status');
      if (isWindowsPlatform) winAction('winStatus');
      sync();
    }
  }

  void apply(Map<String, dynamic> value) {
    if (!mounted) return;
    if (player['song'] != value['song']) {
      diagnostic?.call(
        'playback.selection bpm=${value["bpm"]} bar=${value["bar"]}',
      );
    }
    if (!isWindowsPlatform &&
        (player['connected'] != value['connected'] ||
            player['floating'] != value['floating'])) {
      diagnostic?.call(
        'accessibility.status connected=${value["connected"]} '
        'floating=${value["floating"]}',
      );
    }
    widget.onLanguage(value['language'] as String);
    setState(() => player = value);
    changes.value++;
  }

  Future<void> action(String method, [Object? args]) async {
    if (winStore != null) {
      final result = await winStore!.handle(
        method,
        args,
        connected: winStatus['gameRunning'] == true,
        floating: winStatus['inputEnabled'] == true,
      );
      apply(result);
      if (method == 'select' || method == 'catalog') {
        unawaited(syncWinTrack());
      }
      return;
    }
    final result = await controls.invokeMapMethod<String, dynamic>(
      method,
      args,
    );
    apply(result!);
  }

  void applyWinStatus(Map<String, dynamic> next) {
    const fields = [
      'phase',
      'stopReason',
      'inputEnabled',
      'hotkeyRegistered',
      'gameRunning',
      'integrityOk',
    ];
    if (fields.any((key) => next[key] != winStatus[key])) {
      diagnostic?.call(
        'playback ${[for (final k in fields) "$k=${next[k]}"].join(" ")} '
        'bpm=${player["bpm"]} sent=${next["sentEvents"]} driftMs=${next["maxDriftMs"]}',
      );
    }
    setState(() => winStatus = next);
  }

  Future<void> winAction(String method, [Object? args]) async {
    if (!isWindowsPlatform) return;
    final result = await controls.invokeMapMethod<String, dynamic>(
      method,
      args,
    );
    if (result != null && mounted) {
      applyWinStatus(result);
    }
  }

  Future<void> syncWinTrack() async {
    if (!isWindowsPlatform) return;
    final song = current;
    if (song == null) return;
    final rawBar = (player['bar'] as int? ?? 0).clamp(0, song.bars.length - 1);
    final bpm = (player['bpm'] as int? ?? song.bpm).clamp(1, 600);
    diagnostic?.call(
      'playback.track instrument=${song.instrument.name} bpm=$bpm bar=$rawBar',
    );
    await winAction('winSetTrack', {
      'instrument': song.instrument.name,
      'bpm': bpm,
      'startBeat': song.bars[rawBar].toDouble(),
      'totalBeats': song.beats.toDouble(),
      'repeat': player['repeat'] == true,
      'notes': song.notes,
    });
  }

  Future<void> setWinAlwaysOnTop(bool value) async {
    if (!isWindowsPlatform) return;
    final res = await controls.invokeMethod<bool>('winSetAlwaysOnTop', value);
    if (mounted) setState(() => winAlwaysOnTop = res ?? value);
  }

  Future<void> initialize() async {
    final info = (await controls.invokeMapMethod<String, dynamic>(
      'initialize',
    ))!;
    version = info['version'];
    code = info['code'];
    link ??= info['link'];
    if (!mounted) return;
    final dataDir = Directory(info['dir']);
    if (isWindowsPlatform) {
      windowsLogs = WindowsDiagnostics(dataDir);
      diagnostic = windowsLogs!.write;
    } else if (defaultTargetPlatform == TargetPlatform.android) {
      diagnostic = (event) {
        unawaited(
          controls.invokeMethod<void>('writeDiagnostic', event).catchError((
            Object _,
          ) {
            // 日志通道本身的错误不能再交回全局异常记录，避免循环。
          }),
        );
      };
    }
    final size = View.of(context).display.size;
    diagnostic?.call(
      'app.start version=$version+$code os=${defaultTargetPlatform.name} '
      '${defaultTargetPlatform == TargetPlatform.android ? info["androidVersion"] : Platform.operatingSystemVersion} model=${info["model"]} '
      'screen=${size.width.round()}x${size.height.round()}',
    );
    if (isWindowsPlatform) {
      winStore = WindowsPlayerStore(dataDir);
      await winStore!.load();
    }
    catalog = Catalog(
      dataDir,
      localDir: info['localDir'],
      clientVersion: version,
    );
    api = CommunityApi(() => lang, () {
      if (mounted) setState(() {});
    }, clientVersion: version);
    await Future.wait([catalog.load(), api.restore()]);
    if (!mounted) return;
    refreshAnnouncements();
    unawaited(audio.prepare());
    if (isWindowsPlatform) await winAction('winStatus');
    await action('status');
    await publish();
    if (!mounted) return;
    setState(() => ready = true);
    await resolveLink();
  }

  // 只有快照实际发生变化才更新悬浮球。曲库新增其他曲目时保留当前曲目的进度。
  Future<void> publish() {
    pendingPublish = pendingPublish.then((_) => writePanel());
    return pendingPublish;
  }

  Future<void> writePanel() async {
    final allSongs = catalog.songs;
    final pairs = ensemblePartners(allSongs, catalog.ensemblePicks);
    final next = allSongs
        .where((s) => s.instrument != Instrument.musicTiles)
        .toList();
    final bytes = jsonEncode(next);
    final file = catalog.panel;
    final previous = await file.exists() ? await file.readAsString() : null;
    final selected = next.where((s) => s.id == player['song']).firstOrNull;
    if (bytes != previous || selected == null) {
      final old = previous == null
          ? null
          : (jsonDecode(previous) as List)
                .where((s) => s['id'] == player['song'])
                .firstOrNull;
      final chosen = selected ?? next.firstOrNull;
      final reset = selected == null || jsonEncode(old) != jsonEncode(selected);
      if (bytes != previous) await saveJson(file, next);
      if (!mounted) return;
      final state = winStore != null
          ? await winStore!.handle(
              'catalog',
              {
                'complete': catalog.complete,
                'ids': allSongs.map((s) => s.id).toList(),
                'song': chosen?.id,
                'bpm': chosen?.bpm,
                'reset': reset,
              },
              connected: winStatus['gameRunning'] == true,
              floating: winStatus['inputEnabled'] == true,
            )
          : await controls.invokeMapMethod<String, dynamic>('catalog', {
              'complete': catalog.complete,
              'ids': allSongs.map((s) => s.id).toList(),
              'song': chosen?.id,
              'bpm': chosen?.bpm,
              'reset': reset,
            });
      if (!mounted) return;
      songs = allSongs;
      partners = pairs;
      apply(state!);
      if (isWindowsPlatform) unawaited(syncWinTrack());
    } else if (mounted) {
      setState(() {
        songs = allSongs;
        partners = pairs;
      });
      changes.value++;
    }
  }

  Future<void> sync({bool manual = false}) async {
    if (syncing) return;
    syncing = true;
    try {
      final checks = Future.wait([
        for (final feed in [Feed.builtin, Feed.community])
          catalog.update(feed, force: manual).then((changed) async {
            if (changed && mounted) await publish();
          }),
      ]);
      unawaited(
        catalog.update(Feed.version).then((_) {
          if (mounted) refreshVersion();
        }),
      );
      unawaited(
        catalog.update(Feed.announcements).then((_) {
          if (mounted) refreshAnnouncements();
        }),
      );
      await checks;
    } finally {
      syncing = false;
      if (mounted) setState(() {});
    }
    if (mounted && link != null) await openLink();
  }

  Future<void> resolveLink() async {
    if (link != null && songs.any((s) => s.id == link)) await openLink();
    await sync(manual: link != null);
  }

  Future<void> openLink() async {
    final id = link;
    link = null;
    final song = songs.where((s) => s.id == id).firstOrNull;
    if (song == null) {
      notice(t('未找到这首曲谱', '找不到這首曲譜', 'Song unavailable', '曲が見つかりません'));
      return;
    }
    unawaited(detail(song));
  }

  void notice(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text)));
  }

  Future<void> select(
    Song song, {
    int? speed,
    int bar = 0,
    bool repeat = false,
  }) => action('select', {
    'song': song.id,
    'bpm': speed ?? song.bpm,
    'bar': bar,
    'repeat': repeat,
  });

  void refreshVersion() => setState(() {});

  Future<void> changeImports(List<Map<String, dynamic>> imports) async {
    setState(() => busy = true);
    try {
      await saveJson(catalog.local, imports);
      catalog.imports = imports;
      await publish();
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> toggle() async {
    if (floating) {
      await action('disable');
      return;
    }
    if (!enabled) {
      await controls.invokeMethod<void>('settings');
      return;
    }
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        scrollable: true,
        title: Text(
          t('开启全局悬浮球？', '開啟全域懸浮球？', 'Enable floating controls?', 'フローティングボタンを有効にしますか？'),
        ),
        content: Text(
          t(
            '悬浮球会出现在其他应用上。仅在手动播放后，向$target发送按键。通过无障碍服务检查窗口包名、焦点和位置，不读取文字、不截屏、不上传。\n\n切出或遮挡按键会暂停，返回后手动继续。在游戏内切换界面时，自动按键可能继续。\n\n自动演奏可能违反游戏规则，导致账号受限或封禁。',
            '懸浮球會出現在其他應用程式上。僅在手動播放後，向$target傳送按鍵。透過無障礙服務檢查視窗套件名稱、焦點和位置，不讀取文字、不截圖、不上傳。\n\n切出或遮擋按鍵會暫停，返回後手動繼續。在遊戲內切換介面時，自動按鍵可能繼續。\n\n自動演奏可能違反遊戲規則，導致帳號受限或遭停權。',
            'Controls appear over other apps. Only manual playback sends taps to $target. Accessibility checks package, focus and window bounds. No text is read, captured or uploaded.\n\nSwitching apps or covering keys pauses playback. Resume manually. Taps may continue when you change screens within the game.\n\nAutomation may violate game rules and result in an account ban.',
            'ほかのアプリにも表示されます。手動で再生すると、$targetにタップを送ります。ユーザー補助でパッケージ名、フォーカス、位置だけを確認します。テキストの読み取り、画面収録、送信はしません。\n\nアプリの切り替えやキーの遮りで一時停止し、手動で再開します。ゲーム内で画面を切り替えてもタップが続く場合があります。\n\n自動演奏は規約違反やアカウント停止につながる可能性があります。',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(t('取消', '取消', 'Cancel', 'キャンセル')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(t('了解风险，继续', '瞭解風險，繼續', 'Accept and continue', 'リスクを理解して続行')),
          ),
        ],
      ),
    );
    if (yes == true && mounted) {
      await action('enable');
      if (mounted && !floating) {
        notice(t('请重新连接无障碍服务', '請重新連線無障礙服務', 'Reconnect accessibility', 'ユーザー補助を再接続してください'));
      }
    }
  }

  void change(VoidCallback update) => setState(update);
  @override
  Widget build(BuildContext context) {
    if (!ready) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    return home();
  }
}
