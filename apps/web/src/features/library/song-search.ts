import { DEFAULT_INSTRUMENT, INSTRUMENT_GUIDES, type InstrumentId } from "@/features/guide/guides";
import type { SongSummary } from "./saved-songs";

export const DIFFICULTIES = { 1: "入门", 2: "进阶", 3: "挑战" } as const;

export function searchSongs(
  songs: SongSummary[],
  query: string,
  filters: { difficulty?: SongSummary["difficulty"]; tag?: string; instrument?: InstrumentId },
): SongSummary[] {
  const text = query.trim().toLowerCase();
  const keywords = text.split(/\s+/);
  const matches: { song: SongSummary; rank: number }[] = [];

  for (const song of songs) {
    const instrument = song.instrument ?? DEFAULT_INSTRUMENT;
    if (filters.instrument && instrument !== filters.instrument) continue;
    if (filters.difficulty && song.difficulty !== filters.difficulty) continue;
    if (filters.tag && !song.tags?.includes(filters.tag)) continue;

    const title = song.title.toLowerCase();
    if (!text || title === text) {
      matches.push({ song, rank: 0 });
      continue;
    }
    const subtitle = song.subtitle?.toLowerCase();
    const details = [
      song.author,
      song.owner_username,
      song.tags?.join(" "),
      INSTRUMENT_GUIDES[instrument].name,
      song.difficulty && DIFFICULTIES[song.difficulty],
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
