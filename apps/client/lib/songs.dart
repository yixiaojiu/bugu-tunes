import 'dart:convert';

const noteLetters = 'ASDFJKL';
const noteDigits = '1234567';
const guitarChords = ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'G7'];
const maxEnsembleLinks = 8;
const maxOffsetBeats = 64;

Map<String, double> ensembleLinks(Map<String, dynamic> data) {
  final result = <String, double>{};
  if (!data.containsKey('ensemble')) return result;
  final links = data['ensemble'];
  if (data['instrument'] == 'music_tiles' ||
      links is! List ||
      links.length > maxEnsembleLinks) {
    throw const FormatException('ensemble');
  }
  for (final link in links) {
    if (link is! Map<String, dynamic> ||
        link.keys.any((key) => key != 'song_id' && key != 'offset_beats')) {
      throw const FormatException('ensemble');
    }
    final id = link['song_id'];
    final offset = link.containsKey('offset_beats') ? link['offset_beats'] : 0;
    if (id is! String ||
        !RegExp(r'^[a-z0-9]{8}$').hasMatch(id) ||
        id == data['id'] ||
        result.containsKey(id) ||
        offset is! num ||
        offset.abs() > maxOffsetBeats ||
        offset % .5 != 0) {
      throw const FormatException('ensemble');
    }
    result[id] = offset.toDouble();
  }
  return result;
}

enum Instrument {
  recorder,
  guitar,
  musicTiles;

  String get id => this == musicTiles ? 'music_tiles' : name;

  static Instrument parse(Object? value) => switch (value) {
    null || 'recorder' => recorder,
    'guitar' => guitar,
    'music_tiles' => musicTiles,
    _ => throw const FormatException('instrument'),
  };
}

// 编辑中的谱面可能还没闭合括号，逐字符转换以保留原有排版和选区。
String displaySheet(String text, bool letters) => text.replaceAllMapped(
  RegExp('[$noteLetters$noteDigits]', caseSensitive: false),
  (match) {
    final symbol = match[0]!.toUpperCase();
    final index = noteLetters.indexOf(symbol);
    final key = index < 0 ? noteDigits.indexOf(symbol) : index;
    return letters ? noteLetters[key] : noteDigits[key];
  },
);

// 一个音格属于一拍，延音沿用前一个音符的索引，休止没有对应的音符。
typedef SheetStep = ({String symbol, int? noteIndex});

class Song {
  final Map<String, dynamic> data;
  final Map<String, double> ensemble;
  final Instrument instrument;
  final List<List<List<SheetStep>>> measures = [];
  final String id, title, author, subtitle, published;
  final int bpm;
  final List<String> tags;
  // 与 Web 的 parseSheet 一致，每个小节记录起始拍，每个音记录键号和起止拍。
  final List<int> bars = [];
  final List<List<num>> notes = [];
  int beats = 0;

  Song(this.data)
    : ensemble = ensembleLinks(data),
      instrument = Instrument.parse(data['instrument']),
      id = data['id'] as String,
      title = (data['title'] as String).trim(),
      author = data['author'] as String? ?? '',
      subtitle = data['subtitle'] as String? ?? '',
      published = data['published_at'] as String,
      tags = List<String>.from(data['tags'] ?? const []),
      bpm = data['bpm'] as int {
    if (title.isEmpty || bpm <= 0) {
      throw const FormatException('title / bpm');
    }
    int? held;
    final pairPattern = RegExp(r"^\((1'|[1-7])(1'|[1-7])\)$");
    for (final chunk in (data['sheet'] as String).split('|')) {
      if (chunk.trim().isEmpty) continue;
      bars.add(beats);
      final bar = <List<SheetStep>>[];
      measures.add(bar);
      for (final token in chunk.trim().split(RegExp(r'\s+'))) {
        final steps = <SheetStep>[];
        bar.add(steps);
        final inside = RegExp(r'^\[([^\]]+)\]$').firstMatch(token)?.group(1);
        final group = inside == null
            ? [token]
            : RegExp(r"\([^()]*\)|[1-7](?:'+|,+)?|.")
                  .allMatches(inside)
                  .map((m) => m[0]!)
                  .toList();
        for (var i = 0; i < group.length; i++) {
          var symbol = group[i].toUpperCase();
          final end = beats + (i + 1) / group.length;
          final pair = instrument == Instrument.musicTiles
              ? pairPattern.firstMatch(symbol)
              : null;
          if (symbol == '-') {
            if (held != null) {
              for (int k = held; k < notes.length; k++) {
                notes[k][2] = end;
              }
            }
          } else if (symbol == '0') {
            held = null;
          } else if (pair != null) {
            held = notes.length;
            for (final pitch in [pair[1]!, pair[2]!]) {
              notes.add([
                pitch == "1'" ? 7 : int.parse(pitch) - 1,
                beats + i / group.length,
                end,
              ]);
            }
          } else {
            final int key;
            if (symbol == "1'" && instrument == Instrument.musicTiles) {
              key = 7;
            } else {
              if (symbol.length != 1) throw FormatException(token);
              key = noteDigits.contains(symbol)
                  ? int.parse(symbol) - 1
                  : noteLetters.indexOf(symbol);
            }
            if (key < 0) throw FormatException(token);
            if (key < 7) symbol = noteLetters[key];
            held = notes.length;
            notes.add([key, beats + i / group.length, end]);
          }
          steps.add((symbol: symbol, noteIndex: held));
        }
        beats++;
      }
    }
    if (notes.isEmpty) throw const FormatException('sheet');
  }

  int get seconds => (beats * 60 / bpm).round();
  String get duration =>
      '${seconds ~/ 60}:${(seconds % 60).toString().padLeft(2, '0')}';
  bool get local => id.startsWith('local-');
  Map<String, dynamic> get payload => Map.of(data)
    ..removeWhere(
      (k, _) => const [
        'published_at',
        'updated_at',
        'id',
        'owner_username',
        'owner_user_id',
        'source',
      ].contains(k),
    );
  String get owner => data['owner_username'] ?? '';
  // 早期由玩家贡献的收录曲只有来源与署名。站内投稿另有账号。
  bool get fromPlayer => data['source'] == 'player' || owner.isNotEmpty;
  String get submitter =>
      data['source'] == 'player' && owner.isEmpty ? author : owner;
  int? get difficulty => data['difficulty'];
  int rank(String query) {
    final q = query.trim().toLowerCase();
    if (q.isEmpty || q == title.toLowerCase() || q == id.toLowerCase()) {
      return 0;
    }
    final info = [
      author,
      owner,
      ...tags,
      instrument == Instrument.musicTiles
          ? "音乐地砖 music tiles 音楽タイル"
          : instrument == Instrument.guitar
          ? '吉他 guitar ギター'
          : '竖笛 recorder リコーダー',
      if (difficulty != null)
        const ['', '入门 easy 入門', '进阶 medium 中級', '挑战 hard 上級'][difficulty!],
    ].join(' ').toLowerCase();
    var result = 1;
    for (final word in q.split(RegExp(r'\s+'))) {
      if (title.toLowerCase().contains(word)) continue;
      if (subtitle.toLowerCase().contains(word)) {
        if (result < 2) result = 2;
      } else if (info.contains(word)) {
        result = 3;
      } else {
        return -1;
      }
    }
    return result;
  }

  bool matches(String query) => rank(query) >= 0;

  Map<String, dynamic> toJson() => {
    'id': id,
    if (instrument == Instrument.guitar) 'instrument': instrument.name,
    'title': title,
    'author': author,
    'bpm': bpm,
    'bars': bars,
    'beats': beats,
    'notes': notes,
  };
}

Map<String, dynamic> parseImport(String input, DateTime now) {
  final data = jsonDecode(input);
  const fields = {
    'title',
    'sheet',
    'bpm',
    'instrument',
    'blueprint_codes',
    'ensemble',
    'author',
    'author_url',
    'subtitle',
    'notes',
    'tags',
    'difficulty',
  };
  if (data is! Map<String, dynamic> || !fields.containsAll(data.keys)) {
    throw const FormatException('JSON');
  }
  if (data['title'] is! String ||
      data['sheet'] is! String ||
      data['bpm'] is! int) {
    throw const FormatException('title / sheet / bpm');
  }
  for (final key in ['author', 'subtitle', 'notes']) {
    if (data[key] != null && data[key] is! String) throw FormatException(key);
  }
  if (data['author_url'] != null) {
    final url = Uri.tryParse(data['author_url'].toString());
    if (url == null ||
        !['http', 'https'].contains(url.scheme) ||
        url.host.isEmpty ||
        (data['author'] as String? ?? '').trim().isEmpty) {
      throw const FormatException('author_url');
    }
  }
  if (data['tags'] != null &&
      (data['tags'] is! List ||
          !(data['tags'] as List).every(
            (v) => v is String && v.trim().isNotEmpty,
          ))) {
    throw const FormatException('tags');
  }
  if (data['difficulty'] != null && ![1, 2, 3].contains(data['difficulty'])) {
    throw const FormatException('difficulty');
  }
  if (data.containsKey('blueprint_codes')) {
    final codes = data['blueprint_codes'];
    if (data['instrument'] != 'music_tiles' ||
        codes is! List ||
        codes.any(
          (v) =>
              v is! String ||
              v.trim().isEmpty ||
              RegExp(r'\s').hasMatch(v.trim()),
        )) {
      throw const FormatException('blueprint_codes');
    }
    if (codes.isEmpty) {
      data.remove('blueprint_codes');
    } else {
      data['blueprint_codes'] = codes
          .cast<String>()
          .map((s) => s.trim())
          .toList();
    }
  }
  data['sheet'] = displaySheet(data['sheet'], false);
  data['id'] = 'local-${now.microsecondsSinceEpoch}';
  data['published_at'] = now.toUtc().toIso8601String();
  Song(data);
  return data;
}

List<Song> readSongs(Map<String, dynamic> data) => [
  for (final item in data['songs'] as List) Song(item as Map<String, dynamic>),
];

List<Song> mergeSongs(
  List<Song> builtIn,
  List<Song> community,
  List<Song> imported,
) {
  final all = [...builtIn, ...community, ...imported];
  if (all.map((s) => s.id).toSet().length != all.length) {
    throw const FormatException('Duplicate song ID');
  }
  return all..sort((a, b) {
    final date = b.published.compareTo(a.published);
    return date != 0 ? date : a.id.compareTo(b.id);
  });
}

List<Song> dailySongs(List<Song> songs, DateTime now) {
  if (songs.length <= 12) return songs;
  final pool = songs.skip(3).toList()..sort((a, b) => a.id.compareTo(b.id));
  final day =
      now.add(const Duration(hours: 8)).millisecondsSinceEpoch ~/
      Duration.millisecondsPerDay;
  final start = (day * 9) % pool.length;
  return [...songs.take(3), ...pool.skip(start), ...pool.take(start)];
}

List<Song> searchSongs(Iterable<Song> songs, String query) {
  final ranked = List.generate(4, (_) => <Song>[]);
  for (final song in songs) {
    final rank = song.rank(query);
    if (rank >= 0) ranked[rank].add(song);
  }
  return ranked.expand((items) => items).toList();
}

enum LibrarySort { recommended, published, updated, difficulty, bpm }

List<Song> orderLibrary(
  List<Song> songs,
  LibrarySort sort,
  String query,
  DateTime now,
) {
  final Comparator<Song> compare;
  switch (sort) {
    case LibrarySort.recommended:
      return query.trim().isEmpty ? dailySongs(songs, now) : songs;
    case LibrarySort.published:
      compare = (a, b) => b.published.compareTo(a.published);
    case LibrarySort.updated:
      compare = (a, b) => (b.data['updated_at'] as String).compareTo(
        a.data['updated_at'] as String,
      );
    case LibrarySort.difficulty:
      compare = (a, b) => (a.difficulty ?? 4).compareTo(b.difficulty ?? 4);
    case LibrarySort.bpm:
      compare = (a, b) => a.bpm.compareTo(b.bpm);
  }
  // Dart 的 List.sort 不保证稳定，同值时保留搜索结果原有的顺序。
  final ordered = songs.indexed.toList();
  ordered.sort((left, right) {
    final result = compare(left.$2, right.$2);
    return result != 0 ? result : left.$1.compareTo(right.$1);
  });
  return [for (final entry in ordered) entry.$2];
}
