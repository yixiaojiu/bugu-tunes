-- 只保存作者在本谱设置的关联。反向推荐由曲库计算。
ALTER TABLE song_submissions ADD COLUMN ensemble_json TEXT;
ALTER TABLE community_songs ADD COLUMN ensemble_json TEXT;
