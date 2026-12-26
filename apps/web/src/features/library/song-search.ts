import { DEFAULT_INSTRUMENT, type InstrumentId } from "@/features/guide/guides";
import { resources } from "@/i18n";
import type { LibrarySort } from "./library-filter";
import type { PublishedSongSummary, SongSummary } from "./saved-songs";

export const DIFFICULTIES = { 1: "library.easy", 2: "library.medium", 3: "library.hard" } as const;

const names = Object.values(resources).map(({ translation }) => translation);
const instruments: Record<InstrumentId, string> = {
  recorder: names.map((m) => m.recorder.name).join(" "),
  music_tiles: names.map((m) => m.music_tiles.name).join(" "),
  guitar: names.map((m) => m.guitar.name).join(" "),
};
const difficulties = {
  1: names.map((m) => m.library.easy).join(" "),
  2: names.map((m) => m.library.medium).join(" "),
  3: names.map((m) => m.library.hard).join(" "),
};

export const LATEST_COUNT = 3;
export const PREVIEW_SIZE = LATEST_COUNT + 9;

/** 同 ID 时与谱面页一样保留静态版本。按首次上架时间倒序，同一批上架的按 ID 升序。 */
export function mergeSongs<T extends PublishedSongSummary>(
  staticSongs: T[],
  community: T[] | null,
): T[] {
  const songs = [...staticSongs];
  if (community !== null) {
    const ids = new Set(staticSongs.map((song) => song.id));
    for (const song of community) {
      if (!ids.has(song.id)) songs.push(song);
    }
  }
  return songs.sort(
    (a, b) => b.published_at.localeCompare(a.published_at) || a.id.localeCompare(b.id),
  );
}

/** 保留最新上架的三首。其余按曲目 ID 打散收录批次，每天轮换九首。 */
export function dailySongOrder<T extends SongSummary>(songs: T[], day: number): T[] {
  if (songs.length <= PREVIEW_SIZE) return songs;
  const pool = songs.slice(LATEST_COUNT).sort((a, b) => a.id.localeCompare(b.id));
  const start = (day * (PREVIEW_SIZE - LATEST_COUNT)) % pool.length;
  return songs.slice(0, LATEST_COUNT).concat(pool.slice(start), pool.slice(0, start));
}

export function searchSongs<T extends SongSummary>(
  songs: T[],
  query: string,
  filters: {
    source?: string;
    difficulty?: SongSummary["difficulty"];
    tag?: string;
    instrument?: InstrumentId;
  },
): T[] {
  const text = query.trim().toLowerCase();
  const keywords = text.split(/\s+/);
  const matches: { song: T; rank: number }[] = [];

  for (const song of songs) {
    if (filters.source && song.source !== filters.source) continue;
    const instrument = song.instrument ?? DEFAULT_INSTRUMENT;
    if (filters.instrument && instrument !== filters.instrument) continue;
    if (filters.difficulty && song.difficulty !== filters.difficulty) continue;
    if (filters.tag && !song.tags?.includes(filters.tag)) continue;

    const title = song.title.toLowerCase();
    if (!text || title === text || song.id.toLowerCase() === text) {
      matches.push({ song, rank: 0 });
      continue;
    }
    const subtitle = song.subtitle?.toLowerCase();
    const details = [
      song.author,
      song.owner_username,
      song.tags?.join(" "),
      instruments[instrument],
      song.difficulty && difficulties[song.difficulty],
    ]
      .join(" ")
      .toLowerCase();

    let rank = 1;
    for (const keyword of keywords) {
      if (title.includes(keyword)) continue;
      if (subtitle?.includes(keyword)) rank = Math.max(rank, 2);
      else if (details.includes(keyword)) rank = 3;
      else {
        rank = -1;
        break;
      }
    }
    if (rank !== -1) matches.push({ song, rank });
  }
  return matches.sort((a, b) => a.rank - b.rank).map(({ song }) => song);
}

// 输入已按上架时间和 ID 排好。同一排序值保留原来的搜索相关度和上架顺序。
export function orderLibrary(
  songs: PublishedSongSummary[],
  sort: LibrarySort,
  query: string,
  day: number,
) {
  switch (sort) {
    case "default":
      return query.trim() ? songs : dailySongOrder(songs, day);
    case "published":
      return songs.toSorted((a, b) => b.published_at.localeCompare(a.published_at));
    case "updated":
      return songs.toSorted((a, b) => b.updated_at.localeCompare(a.updated_at));
    case "difficulty":
      return songs.toSorted((a, b) => (a.difficulty ?? 4) - (b.difficulty ?? 4));
    case "bpm":
      return songs.toSorted((a, b) => a.bpm - b.bpm);
  }
}
