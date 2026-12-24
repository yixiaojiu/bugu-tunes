class Announcement {
  Announcement(Map<String, dynamic> data)
    : id = data['id'],
      type = data['type'],
      important = data['priority'] == 'important',
      publishedAt = DateTime.parse(data['publishedAt']),
      expiresAt = data['expiresAt'] == null
          ? null
          : DateTime.parse(data['expiresAt']),
      targets = data['targets'],
      title = data['title'],
      content = data['content'],
      actionUrl = data['action']?['url'],
      actionLabel = data['action']?['label'],
      translations = data['translations'];

  final String id, type, title, content;
  final bool important;
  final DateTime publishedAt;
  final DateTime? expiresAt;
  final String? actionUrl, actionLabel;
  final List<dynamic>? targets;
  final Map<String, dynamic>? translations;

  bool appliesTo(String platform, int code) =>
      targets == null ||
      targets!.any(
        (t) =>
            t['platform'] == platform &&
            (t['minVersionCode'] == null || code >= t['minVersionCode']) &&
            (t['maxVersionCode'] == null || code <= t['maxVersionCode']),
      );

  bool expired(DateTime now) => expiresAt != null && !now.isBefore(expiresAt!);

  ({String title, String content, String? label}) text(String language) {
    final translated = translations?[language];
    if (translated == null) {
      return (title: title, content: content, label: actionLabel);
    }
    return (
      title: translated['title'] as String,
      content: translated['content'] as String,
      label: translated['actionLabel'] as String?,
    );
  }
}
