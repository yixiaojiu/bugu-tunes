import { isEnsembleOffset } from "@bugu-tunes/shared";
import { describe, expect, it } from "vitest";
import { parseSheet, type Song } from "@/features/sheet/notation";
import { ensemblePicks } from "@/songs/ensemble-picks";
import {
  alignParts,
  availablePartners,
  beatLines,
  pairing,
  partnerIds,
  pickerSongs,
} from "./ensemble";

const first: Song = { id: "first001", title: "合奏练习", sheet: "1 - 0 | [11] 0", bpm: 100 };
const second: Song = {
  id: "second02",
  title: "合奏练习（伴奏）",
  instrument: "guitar",
  sheet: "2 0",
  bpm: 95,
};

describe("合奏选曲", () => {
  it("站长推荐只配置一次，曲谱 ID 和起拍差必须符合合奏协议", () => {
    const seen = new Set<string>();
    for (const { base_id, song_id, offset_beats = 0 } of ensemblePicks) {
      expect(base_id).toMatch(/^[a-z0-9]{8}$/);
      expect(song_id).toMatch(/^[a-z0-9]{8}$/);
      expect(base_id).not.toBe(song_id);
      expect(isEnsembleOffset(offset_beats)).toBe(true);
      const key = [base_id, song_id].sort().join(":");
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });

  it("仅主动关联且仍可用的曲谱有入口，站长搭配两端可用且同一组合只出现一次", () => {
    const a = {
      ...first,
      ensemble: [{ song_id: second.id }, { song_id: "missing1" }, { song_id: "tile0001" }],
    };
    const ids = availablePartners([
      a,
      second,
      { ...first, id: "tile0001", instrument: "music_tiles" },
    ]);
    expect(partnerIds(a).filter((id) => ids.has(id))).toEqual([second.id]);
    expect(partnerIds(second)).toEqual([]);
    const picks = [{ base_id: first.id, song_id: second.id, offset_beats: 1.5 }];
    expect(partnerIds(a, picks).filter((id) => ids.has(id))).toEqual([second.id]);
    expect(partnerIds(second, picks)).toEqual([first.id]);
    expect(pairing(a, second, picks)).toEqual({ group: "station", offset: 1.5, bpm: first.bpm });
    expect(pairing(second, a, picks)).toEqual({ group: "station", offset: -1.5, bpm: first.bpm });
  });
  it("单向推荐在另一谱面反向显示，有双向推荐时采用当前作者的拍差", () => {
    const a = { ...first, ensemble: [{ song_id: second.id, offset_beats: 1.5 }] };
    const b = { ...second, ensemble: [{ song_id: first.id }] };
    expect(pairing(a, second)).toEqual({ group: "linked", offset: 1.5 });
    expect(pairing(second, a)).toEqual({ group: "reverse", offset: -1.5 });
    expect(pairing(b, a)).toEqual({ group: "linked", offset: 0 });
    expect(pairing(first, b)).toEqual({ group: "reverse", offset: 0 });
    expect(pairing(first, second)).toBeUndefined();
  });

  it("同名优先推荐不同乐器、相近 BPM，排除自己、已选项和地砖", () => {
    const other = { ...first, id: "other001" };
    const fast = { ...second, id: "fast0001", bpm: 155 };
    const selected = { ...second, id: "selected" };
    const tiles: Song = { ...first, id: "tiles001", instrument: "music_tiles" };
    const songs = [first, other, fast, selected, tiles, second];
    expect(pickerSongs(songs, first, [selected.id], "")).toEqual({
      station: [],
      linked: [],
      reverse: [],
      same: [second, fast, other],
      library: [],
    });
  });

  it("按整理者和乐器筛选后，作者推荐、反向推荐和其他曲谱分别展示", () => {
    const a = { ...first, ensemble: [{ song_id: second.id }] };
    const b = { ...second, author: "橙子" };
    const c = { ...b, id: "third003", ensemble: [{ song_id: a.id }] };
    const d = { ...b, id: "other004", title: "另一首" };
    const result = pickerSongs(
      [
        d,
        c,
        b,
        { ...first, id: "other005", author: "橙子" },
        { ...second, id: "other006", author: "小雨" },
      ],
      a,
      [],
      "橙子",
      "guitar",
    );
    expect(result).toEqual({ station: [], linked: [b], reverse: [c], same: [], library: [d] });
  });
});

describe("双声部按实际拍位对齐", () => {
  it("提前或延后只移动一个声部，长短不同的小节和细分节拍不变", () => {
    const [a, b] = alignParts(first, second, -0.5);
    expect(a.slice.notes.map((note) => note.start)).toEqual([0.5, 3.5, 4]);
    expect(b.slice.notes[0].start).toBe(0);
    expect([a.slice.totalBeats, b.slice.totalBeats]).toEqual([5.5, 2]);
    const [early, late] = alignParts(first, second, 4);
    expect([early.slice.notes[0].start, late.slice.notes[0].start]).toEqual([0, 4]);
    expect([early.slice.totalBeats, late.slice.totalBeats]).toEqual([5, 6]);
    expect(alignParts(first, second, 0).map((p) => p.start)).toEqual([0, 0]);
  });

  it("半拍错位跨行时只标一次起音和小节号，休止、空白不变为发声", () => {
    const lines = beatLines(parseSheet("1 | 0"), 3.5, 4);
    expect(lines[0]).toEqual([
      { symbol: parseSheet("1").notes[0].key, start: 3.5, end: 4, bar: 1 },
    ]);
    expect(lines[1]).toEqual([
      { symbol: "-", start: 4, end: 4.5 },
      { symbol: "0", start: 4.5, end: 5.5, bar: 2 },
    ]);
    const rests = beatLines(parseSheet("0 1"), 7.5, 4);
    expect(rests[0]).toBeUndefined();
    expect(rests[2][0]).toEqual({ symbol: "0", start: 8, end: 8.5 });
  });
});
