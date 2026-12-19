part of 'main.dart';

/// Windows 桌面端本机状态存储（与 Android PlayerStore.kt 保持相同字段结构），
/// 持久化至 `<dir>/state.json`，避免在 C++ 侧重复实现 JSON 读写。
class WindowsPlayerStore {
  WindowsPlayerStore(this.dir);
  final Directory dir;

  File get _file => File('${dir.path}${Platform.pathSeparator}state.json');

  String? song;
  int bpm = 0;
  int bar = 0;
  bool repeat = false;
  // Windows 桌面端默认显示 ASDFJKL 字母标注，与 Web 桌面端一致。
  bool sheetLetters = true;
  String language = 'auto';
  List<String> favorites = [];
  List<String> recent = [];

  Future<void> load() async {
    if (!await _file.exists()) return;
    try {
      final raw = jsonDecode(await _file.readAsString());
      if (raw is! Map<String, dynamic>) return;
      song = raw['song'] as String?;
      bpm = (raw['bpm'] as num?)?.toInt() ?? 0;
      bar = (raw['bar'] as num?)?.toInt() ?? 0;
      repeat = raw['repeat'] == true;
      sheetLetters = raw['sheetLetters'] as bool? ?? true;
      language = raw['language'] as String? ?? 'auto';
      favorites = List<String>.from(raw['favorites'] as List? ?? const []);
      recent = List<String>.from(raw['recent'] as List? ?? const []);
    } catch (_) {
      // 忽略损坏的旧状态文件，使用安全默认值。
    }
  }

  Map<String, dynamic> state({
    bool connected = false,
    bool floating = false,
  }) => {
    'connected': connected,
    'floating': floating,
    'song': song,
    'bpm': bpm,
    'bar': bar,
    'repeat': repeat,
    'sheetLetters': sheetLetters,
    'language': language,
    'favorites': List<String>.from(favorites),
    'recent': List<String>.from(recent),
  };

  Future<void> _save() => saveJson(_file, {
    'song': song,
    'bpm': bpm,
    'bar': bar,
    'repeat': repeat,
    'sheetLetters': sheetLetters,
    'language': language,
    'favorites': favorites,
    'recent': recent,
  });

  Future<Map<String, dynamic>> handle(
    String method,
    Object? args, {
    bool connected = false,
    bool floating = false,
  }) async {
    switch (method) {
      case 'status':
        return state(connected: connected, floating: floating);
      case 'view':
        final id = args as String;
        recent = [id, ...recent.where((e) => e != id)].take(30).toList();
        await _save();
        return state(connected: connected, floating: floating);
      case 'favorite':
        final id = args as String;
        if (favorites.contains(id)) {
          favorites = favorites.where((e) => e != id).toList();
        } else {
          favorites = [id, ...favorites];
        }
        await _save();
        return state(connected: connected, floating: floating);
      case 'select':
        final map = Map<String, dynamic>.from(args! as Map);
        song = map['song'] as String;
        bpm = (map['bpm'] as num).toInt();
        bar = (map['bar'] as num).toInt();
        repeat = map['repeat'] == true;
        await _save();
        return state(connected: connected, floating: floating);
      case 'sheetLetters':
        sheetLetters = args as bool;
        await _save();
        return state(connected: connected, floating: floating);
      case 'language':
        language = args as String;
        await _save();
        return state(connected: connected, floating: floating);
      case 'catalog':
        final map = Map<String, dynamic>.from(args! as Map);
        final known = Set<String>.from(map['ids'] as List);
        var changed = false;
        if (map['complete'] == true) {
          final nextFav = favorites.where(known.contains).toList();
          if (nextFav.length != favorites.length) {
            favorites = nextFav;
            changed = true;
          }
          final nextRec = recent.where(known.contains).toList();
          if (nextRec.length != recent.length) {
            recent = nextRec;
            changed = true;
          }
        }
        if (known.isEmpty) {
          song = null;
          bpm = 0;
          bar = 0;
          repeat = false;
          changed = true;
        } else if (map['reset'] == true) {
          song = map['song'] as String?;
          bpm = (map['bpm'] as num?)?.toInt() ?? 0;
          bar = 0;
          repeat = false;
          changed = true;
        }
        if (changed) await _save();
        return state(connected: connected, floating: floating);
      default:
        return state(connected: connected, floating: floating);
    }
  }
}
