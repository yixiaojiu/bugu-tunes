import { describe, expect, it } from "vitest";
import { isHttpUrl, parseSheet, sliceSheetByBars } from "@/features/sheet/notation";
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

  it("支持小写字母和数字 1–7，并统一解析为标准大写按键", () => {
    const sheet = parseSheet("1 2 [34] | j k l - | a s 0 -");

    expect(sheet.notes.map((note) => note.key)).toEqual([
      "A",
      "S",
      "D",
      "F",
      "J",
      "K",
      "L",
      "A",
      "S",
    ]);
    expect(sheet.bars[0][0]).toEqual([{ symbol: "A", noteIndex: 0 }]);
  });

  it("无法识别的记号直接报错", () => {
    expect(() => parseSheet("A Q")).toThrow("Q");
    expect(() => parseSheet("1 8")).toThrow("8");
  });

  it("曲库里的谱面 id 格式正确且不重复", () => {
    const ids = songList.map((song) => song.id);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]{8}$/);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("曲库里所有谱面都能解析，author_url 合法且同时有 author", () => {
    for (const song of songList) {
      expect(parseSheet(song.sheet).notes.length).toBeGreaterThan(0);
      if (song.author_url !== undefined) {
        expect(song.author).toBeTruthy();
        expect(isHttpUrl(song.author_url)).toBe(true);
      }
    }
  });
});

describe("sliceSheetByBars", () => {
  it("不选区间时返回整首谱面并保留原始下标", () => {
    const sheet = parseSheet("A S | D F |");
    const slice = sliceSheetByBars(sheet, null);

    expect(slice.totalBeats).toBe(4);
    expect(
      slice.notes.map(({ key, start, originalIndex }) => ({ key, start, originalIndex })),
    ).toEqual([
      { key: "A", start: 0, originalIndex: 0 },
      { key: "S", start: 1, originalIndex: 1 },
      { key: "D", start: 2, originalIndex: 2 },
      { key: "F", start: 3, originalIndex: 3 },
    ]);
  });

  it("按区间截取小节并将起始拍归零，跨小节延音截断到区间末尾", () => {
    const sheet = parseSheet("A S D F | J - - - | - - K L | A - - - |");
    const slice = sliceSheetByBars(sheet, [1, 1]);

    expect(slice.totalBeats).toBe(4);
    expect(slice.notes).toEqual([
      { key: "J", start: 0, duration: 4, barIndex: 1, originalIndex: 4 },
    ]);
  });

  it("选中全是休止的小节时返回空音符列表和正确拍数", () => {
    const sheet = parseSheet("A S | 0 - | D F |");
    const slice = sliceSheetByBars(sheet, [1, 1]);

    expect(slice.totalBeats).toBe(2);
    expect(slice.notes).toEqual([]);
  });
});
