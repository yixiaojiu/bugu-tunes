import { describe, expect, it } from "vitest";
import { parseSheet } from "@/features/sheet/notation";
import { songList } from "@/songs/song-list";

describe("parseSheet", () => {
  it("每个记号占一拍，- 延长上一个音", () => {
    const sheet = parseSheet("A S - D | J - - -");

    expect(sheet.notes).toEqual([
      { key: "A", start: 0, duration: 1, barIndex: 0 },
      { key: "S", start: 1, duration: 2, barIndex: 0 },
      { key: "D", start: 3, duration: 1, barIndex: 0 },
      { key: "J", start: 4, duration: 4, barIndex: 1 },
    ]);
    expect(sheet.totalBeats).toBe(8);
    expect(sheet.bars[0][2]).toEqual([{ symbol: "-", noteIndex: 1 }]);
  });

  it("方括号把一拍平分，括号内的 - 可以写附点", () => {
    const sheet = parseSheet("[AS] A [-S]");

    expect(sheet.notes.map(({ key, start, duration }) => ({ key, start, duration }))).toEqual([
      { key: "A", start: 0, duration: 0.5 },
      { key: "S", start: 0.5, duration: 0.5 },
      { key: "A", start: 1, duration: 1.5 },
      { key: "S", start: 2.5, duration: 0.5 },
    ]);
    expect(sheet.bars[0][0]).toHaveLength(2);
  });

  it("0 是休止，休止后的 - 延长休止", () => {
    const sheet = parseSheet("A 0 - S");

    expect(sheet.notes.map(({ start, duration }) => ({ start, duration }))).toEqual([
      { start: 0, duration: 1 },
      { start: 3, duration: 1 },
    ]);
    expect(sheet.bars[0][2]).toEqual([{ symbol: "-", noteIndex: null }]);
  });

  it("多行和首尾小节线不会产生空小节", () => {
    const sheet = parseSheet(`
A S | D F |
J K | L - |
`);

    expect(sheet.bars).toHaveLength(4);
  });

  it("无法识别的记号直接报错", () => {
    expect(() => parseSheet("A Q")).toThrow("Q");
  });

  it("曲库里的谱面 id 格式正确且不重复", () => {
    const ids = songList.map((song) => song.id);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]{8}$/);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("曲库里所有谱面都能解析", () => {
    for (const song of songList) {
      expect(parseSheet(song.sheet).notes.length).toBeGreaterThan(0);
    }
  });
});
