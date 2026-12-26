-- 领取时写入。仍为 pending 表示还在处理或已交人工，改稿换 ID 时清空。
ALTER TABLE song_submissions ADD COLUMN ai_reviewed_at TEXT;
