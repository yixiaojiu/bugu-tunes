import { generateSongId, parseSongJson, type Song, validateSongRecord } from "@bugu-tunes/shared";
import { removeSavedSong } from "@/features/library/saved-songs";

export { parseSongJson, validateSongRecord };

/** 玩家导入的谱面只保存在本机浏览器里，值为 Song[] 的 JSON，新导入的在前。 */
const IMPORTED_SONGS_STORAGE_KEY = "bugu-tunes:imported-songs";

export function loadImportedSongs(): Song[] {
  return JSON.parse(localStorage.getItem(IMPORTED_SONGS_STORAGE_KEY) ?? "[]");
}

export function findImportedSong(id: string): Song | undefined {
  return loadImportedSongs().find((song) => song.id === id);
}

/**
 * 保存一份本机谱面（新建或覆盖更新）：
 * 传入 existingId 且能在本机找到时保留原 ID 原地更新，否则生成新 ID 插入顶部。
 */
export function saveLocalSong(record: Record<string, unknown>, existingId?: string): Song {
  const validated = validateSongRecord(record);
  const currentSongs = loadImportedSongs();

  if (existingId !== undefined) {
    const index = currentSongs.findIndex((item) => item.id === existingId);
    if (index !== -1) {
      const updated: Song = { id: existingId, ...validated };
      const nextSongs = [...currentSongs];
      nextSongs[index] = updated;
      localStorage.setItem(IMPORTED_SONGS_STORAGE_KEY, JSON.stringify(nextSongs));
      return updated;
    }
  }

  const id = generateSongId(new Set(currentSongs.map((item) => item.id)));
  const created: Song = { id, ...validated };
  localStorage.setItem(IMPORTED_SONGS_STORAGE_KEY, JSON.stringify([created, ...currentSongs]));
  return created;
}

/** 校验通过后生成 id 并写入本机，返回导入的谱面。 */
export function importSong(text: string): Song {
  return saveLocalSong(parseSongJson(text));
}

/** 从本机删除一份导入的谱面，返回删除后的列表。 */
export function deleteImportedSong(id: string): Song[] {
  const songs = loadImportedSongs().filter((song) => song.id !== id);
  localStorage.setItem(IMPORTED_SONGS_STORAGE_KEY, JSON.stringify(songs));
  removeSavedSong(id);
  return songs;
}
