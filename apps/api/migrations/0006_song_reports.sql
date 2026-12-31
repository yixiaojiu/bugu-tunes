-- 每个发布版本按问题类型归组。内置曲谱没有投稿人，由维护者处理。
CREATE TABLE song_report_groups (
  id TEXT PRIMARY KEY,
  song_id TEXT NOT NULL,
  version TEXT NOT NULL,
  title TEXT NOT NULL,
  owner_user_id TEXT REFERENCES users(id),
  reason TEXT NOT NULL,
  read_through INTEGER NOT NULL DEFAULT 0,
  resolved_through INTEGER NOT NULL DEFAULT 0,
  alert_claimed_at TEXT,
  alerted_at TEXT,
  UNIQUE(song_id, version, reason)
);

CREATE INDEX idx_report_groups_owner ON song_report_groups(owner_user_id);
CREATE INDEX idx_report_groups_waiting ON song_report_groups(song_id, version)
  WHERE owner_user_id IS NOT NULL AND alerted_at IS NULL;

CREATE TABLE song_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id TEXT NOT NULL REFERENCES song_report_groups(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL REFERENCES users(id),
  description TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_song_reports_group ON song_reports(group_id, id);
