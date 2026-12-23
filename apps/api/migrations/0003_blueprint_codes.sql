-- 投稿稿件与公开曲谱分别保存蓝图码。
ALTER TABLE song_submissions ADD COLUMN blueprint_codes_json TEXT;
ALTER TABLE community_songs ADD COLUMN blueprint_codes_json TEXT;
