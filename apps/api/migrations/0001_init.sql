-- 已审核发布的玩家社区曲库（软删除，便于作者即时下架与数据留痕）
CREATE TABLE IF NOT EXISTS community_songs (
  id TEXT PRIMARY KEY,
  instrument TEXT NOT NULL DEFAULT 'recorder',
  title TEXT NOT NULL,
  subtitle TEXT,
  author TEXT,
  author_url TEXT,
  notes TEXT,
  tags_json TEXT,
  difficulty INTEGER,
  bpm INTEGER NOT NULL,
  sheet TEXT NOT NULL,
  edit_token_hash TEXT NOT NULL,
  author_email TEXT,
  published_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_community_songs_active
  ON community_songs (deleted_at, published_at DESC);

-- 玩家新建投稿与编辑修订审核队列（新建与编辑均先入队审核，过审后写入或覆盖 community_songs）
CREATE TABLE IF NOT EXISTS song_submissions (
  id TEXT PRIMARY KEY,
  song_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'update')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  instrument TEXT NOT NULL DEFAULT 'recorder',
  title TEXT NOT NULL,
  subtitle TEXT,
  author TEXT,
  author_url TEXT,
  notes TEXT,
  tags_json TEXT,
  difficulty INTEGER,
  bpm INTEGER NOT NULL,
  sheet TEXT NOT NULL,
  edit_token_hash TEXT NOT NULL,
  author_email TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_song_submissions_status_created
  ON song_submissions (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_song_submissions_song_id
  ON song_submissions (song_id, created_at DESC);
