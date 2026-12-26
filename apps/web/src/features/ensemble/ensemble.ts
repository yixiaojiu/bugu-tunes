import type { EnsemblePick } from "@bugu-tunes/shared";
import { searchSongs } from "@/features/library/song-search";
import {
  type InstrumentId,
  type ParsedSheet,
  parseSheet,
  resolveInstrument,
  type Song,
  type StepSymbol,
} from "@/features/sheet/notation";
import { ensemblePicks } from "@/songs/ensemble-picks";

export type PickerBase = Pick<Song, "title" | "bpm" | "instrument" | "ensemble"> & { id?: string };

type Score = Pick<Song, "id" | "instrument" | "ensemble">;

/** 站长搭配可从任一端进入。作者推荐仅标在主动关联的一侧。 */
export function partnerIds(song: Score, picks: readonly EnsemblePick[] = ensemblePicks) {
  const ids = new Set<string>();
  if (song.instrument !== "music_tiles") {
    for (const { base_id, song_id } of picks) {
      if (base_id === song.id) ids.add(song_id);
      if (song_id === song.id) ids.add(base_id);
    }
    for (const link of song.ensemble ?? []) ids.add(link.song_id);
  }
  return [...ids];
}

export function availablePartners(songs: Score[]) {
  return new Set(songs.filter((song) => song.instrument !== "music_tiles").map((song) => song.id));
}

/** 站长搭配固定基准速度，作者搭配按先选的谱定速。反向进入取相反拍差。 */
export function pairing(
  base: PickerBase,
  other: Song,
  picks: readonly EnsemblePick[] = ensemblePicks,
) {
  for (const { base_id, song_id, offset_beats = 0 } of picks) {
    if (base_id === base.id && song_id === other.id)
      return { group: "station" as const, offset: offset_beats, bpm: base.bpm };
    if (base_id === other.id && song_id === base.id)
      return {
        group: "station" as const,
        offset: offset_beats === 0 ? 0 : -offset_beats,
        bpm: other.bpm,
      };
  }
  const direct = base.ensemble?.find((link) => link.song_id === other.id);
  if (direct) return { group: "linked" as const, offset: direct.offset_beats ?? 0 };
  const reverse = other.ensemble?.find((link) => link.song_id === base.id);
  if (reverse)
    return { group: "reverse" as const, offset: reverse.offset_beats ? -reverse.offset_beats : 0 };
}

function titleStem(title: string) {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/\([^()]+\)$/, "");
}

export function pickerSongs(
  songs: Song[],
  base: PickerBase | undefined,
  excluded: string[],
  query: string,
  filter?: InstrumentId,
) {
  const matches = searchSongs(songs, query, { instrument: filter });
  const stem = base && titleStem(base.title);
  const groups: Record<"station" | "linked" | "reverse" | "same" | "library", Song[]> = {
    station: [],
    linked: [],
    reverse: [],
    same: [],
    library: [],
  };
  for (const song of matches) {
    if (song.instrument === "music_tiles" || song.id === base?.id || excluded.includes(song.id))
      continue;
    const association = base && pairing(base, song);
    if (association) groups[association.group].push(song);
    else if (stem && titleStem(song.title) === stem) groups.same.push(song);
    else groups.library.push(song);
  }
  if (base) {
    const instrument = resolveInstrument(base.instrument);
    groups.same.sort(
      (a, b) =>
        Number(resolveInstrument(a.instrument) === instrument) -
          Number(resolveInstrument(b.instrument) === instrument) ||
        Math.abs(a.bpm - base.bpm) - Math.abs(b.bpm - base.bpm),
    );
  }
  return groups;
}

function part(song: Song, start: number) {
  const instrument = resolveInstrument(song.instrument);
  const sheet = parseSheet(song.sheet, instrument);
  return {
    instrument,
    sheet,
    start,
    slice: {
      totalBeats: sheet.totalBeats + start,
      notes: sheet.notes.map((note, originalIndex) => ({
        ...note,
        start: start + note.start,
        originalIndex,
      })),
    },
  };
}

export function alignParts(a: Song, b: Song, offset: number) {
  return [part(a, Math.max(0, -offset)), part(b, Math.max(0, offset))];
}

export interface BeatCell {
  symbol: StepSymbol;
  start: number;
  end: number;
  bar?: number;
}

/** 小节长度可以不同。按拍位换行，跨行音只在起音处标一次按键。 */
export function beatLines(sheet: ParsedSheet, start: number, beatsPerLine: number) {
  const lines: BeatCell[][] = [];
  let beatStart = start;
  for (const [barIndex, bar] of sheet.bars.entries()) {
    for (const [beatIndex, beat] of bar.entries()) {
      for (const [index, step] of beat.entries()) {
        const from = beatStart + index / beat.length;
        const end = beatStart + (index + 1) / beat.length;
        const row = Math.floor(from / beatsPerLine);
        const boundary = (row + 1) * beatsPerLine;
        lines[row] ??= [];
        lines[row].push({
          start: from,
          end: Math.min(end, boundary),
          symbol: step.symbol,
          bar: beatIndex === 0 && index === 0 ? barIndex + 1 : undefined,
        });
        if (end > boundary) {
          lines[row + 1] ??= [];
          lines[row + 1].push({
            start: boundary,
            end,
            symbol: step.symbol === "0" ? "0" : "-",
          });
        }
      }
      beatStart++;
    }
  }
  return lines;
}
