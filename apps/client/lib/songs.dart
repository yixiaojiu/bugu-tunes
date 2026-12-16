import 'dart:convert';

const noteLetters = 'ASDFJKL';
const noteDigits = '1234567';
const guitarChords = ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'G7'];

enum Instrument {
  recorder,
  guitar;

  static Instrument parse(Object? value) => switch (value) {
    null || 'recorder' => recorder,
    'guitar' => guitar,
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
    : instrument = Instrument.parse(data['instrument']),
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
    for (final chunk in (data['sheet'] as String).split('|')) {
      if (chunk.trim().isEmpty) continue;
      bars.add(beats);
      final bar = <List<SheetStep>>[];
      measures.add(bar);
      for (final token in chunk.trim().split(RegExp(r'\s+'))) {
        final steps = <SheetStep>[];
        bar.add(steps);
        final inside = RegExp(r'^\[([^\]]+)\]$').firstMatch(token)?.group(1);
        if (inside == null && token.length != 1) throw FormatException(token);
        final group = inside ?? token;
        for (var i = 0; i < group.length; i++) {
          var symbol = group[i].toUpperCase();
          final end = beats + (i + 1) / group.length;
          if (symbol == '-') {
            if (held != null) notes[held][2] = end;
          } else if (symbol == '0') {
            held = null;
          } else {
            final key = noteDigits.contains(symbol)
                ? int.parse(symbol) - 1
                : noteLetters.indexOf(symbol);
            if (key < 0) throw FormatException(token);
            symbol = noteLetters[key];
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
      ].contains(k),
    );
  String get owner => data['owner_username'] ?? '';
  int? get difficulty => data['difficulty'];
  int rank(String query) {
    final q = query.trim().toLowerCase();
    if (q.isEmpty || q == title.toLowerCase()) return 0;
    final info = [
      author,
      owner,
      ...tags,
      instrument == Instrument.guitar ? '吉他 guitar ギター' : '竖笛 recorder リコーダー',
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
