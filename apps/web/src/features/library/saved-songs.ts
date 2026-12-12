import type { PublishedSong, Song } from "@/features/sheet/notation";
import type { SongSource } from "@/songs/song-list";

export type SongSummary = Pick<
  Song,
  "id" | "title" | "subtitle" | "author" | "instrument" | "difficulty" | "tags" | "bpm"
> & { owner_username?: string; source?: SongSource };

export type PublishedSongSummary = SongSummary & Pick<PublishedSong, "published_at" | "updated_at">;

export function songSummary(song: PublishedSongSummary): PublishedSongSummary {
  return { ...cardSummary(song), published_at: song.published_at, updated_at: song.updated_at };
}

// 收藏和最近练习只存卡片字段，打开谱面时仍按 id 查找。
function cardSummary(song: SongSummary): SongSummary {
  const { id, title, subtitle, author, instrument, difficulty, tags, bpm, owner_username, source } =
    song;
  return { id, title, subtitle, author, instrument, difficulty, tags, bpm, owner_username, source };
}

const FAVORITES_KEY = "bugu-tunes:favorites";
const RECENT_KEY = "bugu-tunes:recent-songs";

// 同一批卡片共享一次解析，数据不变时为 useSyncExternalStore 返回同一份快照。
let favoritesJson = "[]";
let favorites: SongSummary[] = [];

export function readFavorites(): SongSummary[] {
  const json = localStorage.getItem(FAVORITES_KEY) ?? "[]";
  if (json !== favoritesJson) {
    favorites = JSON.parse(json);
    favoritesJson = json;
  }
  return favorites;
}

export function subscribeFavorites(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(FAVORITES_KEY, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(FAVORITES_KEY, onChange);
  };
}

function writeFavorites(songs: SongSummary[]) {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(songs));
  window.dispatchEvent(new Event(FAVORITES_KEY));
}

export function toggleFavorite(song: SongSummary) {
  const saved = readFavorites();
  const others = saved.filter((item) => item.id !== song.id);
  writeFavorites(others.length === saved.length ? [cardSummary(song), ...saved] : others);
}

export function readRecentSongs(): SongSummary[] {
  return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
}

export function recordRecentSong(song: SongSummary) {
  const summary = cardSummary(song);
  const others = readRecentSongs().filter((item) => item.id !== song.id);
  localStorage.setItem(RECENT_KEY, JSON.stringify([summary, ...others.slice(0, 5)]));

  const saved = readFavorites();
  const index = saved.findIndex((item) => item.id === song.id);
  if (index !== -1 && JSON.stringify(saved[index]) !== JSON.stringify(summary)) {
    writeFavorites(saved.with(index, summary));
  }
}

export function removeSavedSong(id: string) {
  const saved = readFavorites();
  if (saved.some((item) => item.id === id)) {
    writeFavorites(saved.filter((item) => item.id !== id));
  }
  const recent = readRecentSongs().filter((item) => item.id !== id);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
}
