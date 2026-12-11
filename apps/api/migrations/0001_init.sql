-- 创作者与管理员统一账号表（role 通过环境变量 ADMIN_USERNAMES 同步授予管理员权限）
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  email TEXT,
  created_at TEXT NOT NULL
);

-- 服务端可吊销会话表（浏览器持 HttpOnly Cookie 中的随机令牌，库里仅存 SHA-256 哈希）
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id
  ON sessions (user_id);

-- 已审核发布的玩家社区曲库（软删除，便于作者即时下架与数据留痕）
CREATE TABLE IF NOT EXISTS community_songs (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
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
  published_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_community_songs_active
  ON community_songs (deleted_at, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_community_songs_owner
  ON community_songs (owner_user_id, updated_at DESC);

-- 玩家新建投稿与编辑修订审核队列（新建与编辑均先入队审核，过审后写入或覆盖 community_songs）
CREATE TABLE IF NOT EXISTS song_submissions (
  id TEXT PRIMARY KEY,
  song_id TEXT NOT NULL,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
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
  review_note TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_song_submissions_status_created
  ON song_submissions (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_song_submissions_owner
  ON song_submissions (owner_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_song_submissions_song_id
  ON song_submissions (song_id, created_at DESC);
