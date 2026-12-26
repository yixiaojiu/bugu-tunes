import { describe, expect, it } from "vitest";
import { generateSongId, MAX_ENSEMBLE_LINKS, parseSongJson } from "./song-validation";

const SAMPLE_SONG = {
  title: "小星星",
  subtitle: "きらきら星 · 法国民谣",
  author: "布谷小调",
  tags: ["童谣", "入门"],
  difficulty: 1,
  bpm: 90,
  sheet: "A A J J | K K J - |",
};

function withFields(fields: Record<string, unknown>) {
  return JSON.stringify({ ...SAMPLE_SONG, ...fields });
}

describe("parseSongJson", () => {
  it("合奏支持提前半拍、延后和显式清空，不接收重复 ID、任意字段或地砖关联", () => {
    const links = [
      { song_id: "abc12345", offset_beats: -0.5 },
      { song_id: "def67890", offset_beats: 4 },
    ];
    expect(parseSongJson(withFields({ ensemble: links })).ensemble).toEqual(links);
    expect(parseSongJson(withFields({ ensemble: [] })).ensemble).toEqual([]);
    for (const ensemble of [
      {},
      [null],
      [links[0], links[0]],
      [{ song_id: "A" }],
      [{ ...links[1], title: "extra" }],
      ...[1.3, "1", null, 65].map((offset_beats) => [{ ...links[0], offset_beats }]),
      Array.from({ length: MAX_ENSEMBLE_LINKS + 1 }, (_, i) => ({
        song_id: String(i).padStart(8, "0"),
      })),
    ]) {
      expect(() => parseSongJson(withFields({ ensemble }))).toThrow();
    }
    expect(() =>
      parseSongJson(withFields({ instrument: "music_tiles", ensemble: links })),
    ).toThrow();
  });

  it("不是 JSON 时提示只粘贴 JSON", () => {
    expect(() => parseSongJson("```json\n{}\n```")).toThrow("不是合法的 JSON");
  });

  it("一次只能导入一首", () => {
    expect(() => parseSongJson(`[${JSON.stringify(SAMPLE_SONG)}]`)).toThrow("JSON 对象");
  });

  it("多出字段报错", () => {
    expect(() => parseSongJson(withFields({ id: "abcdefgh" }))).toThrow("「id」");
  });

  it("缺少必填字段报错", () => {
    const { title: _title, ...rest } = SAMPLE_SONG;
    expect(() => parseSongJson(JSON.stringify(rest))).toThrow("「title」必填");
    expect(() => parseSongJson(withFields({ bpm: null }))).toThrow("「bpm」必填");
    expect(() => parseSongJson(withFields({ sheet: " " }))).toThrow("「sheet」必填");
  });

  it("只填必填字段也能导入，并兼容数字 1–7 与小写字母自动归一化", () => {
    const song = { title: "两只老虎", bpm: 100, sheet: "1 2 [3d] a |" };
    expect(parseSongJson(JSON.stringify(song))).toEqual({
      title: "两只老虎",
      bpm: 100,
      sheet: "1 2 [33] 1 |",
    });
  });

  it("可选字段写成 null、空字符串或空数组时当作没填", () => {
    const song = parseSongJson(
      withFields({
        instrument: "",
        subtitle: null,
        author: "  ",
        author_url: "  ",
        notes: "   ",
        tags: [],
        difficulty: null,
      }),
    );
    expect(Object.keys(song).sort()).toEqual(["bpm", "sheet", "title"]);
  });

  it("可选字段填了值仍然校验类型", () => {
    expect(() => parseSongJson(withFields({ subtitle: 1 }))).toThrow("「subtitle」");
    expect(() => parseSongJson(withFields({ tags: "童谣" }))).toThrow("「tags」");
    expect(() => parseSongJson(withFields({ tags: ["童谣", ""] }))).toThrow("「tags」");
    expect(() => parseSongJson(withFields({ difficulty: 4 }))).toThrow("「difficulty」");
    expect(() => parseSongJson(withFields({ bpm: 90.5 }))).toThrow("「bpm」");
  });

  it("谱面记号有误时带上小节号", () => {
    expect(() => parseSongJson(withFields({ sheet: "A S | D Q" }))).toThrow(
      "字段「sheet」有误：无法识别的谱面记号「Q」，出现在第 2 小节",
    );
  });

  it("author_url 支持合法的 http/https 链接，拒绝非法协议或缺少 author", () => {
    const song = parseSongJson(
      withFields({ author: "界", author_url: " https://space.bilibili.com/12345 " }),
    );
    expect(song.author_url).toBe("https://space.bilibili.com/12345");

    expect(() => parseSongJson(withFields({ author_url: 123 }))).toThrow("「author_url」");
    expect(() => parseSongJson(withFields({ author_url: "javascript:alert(1)" }))).toThrow(
      "http:// 或 https://",
    );
    expect(() => parseSongJson(withFields({ author_url: "not-a-url" }))).toThrow(
      "http:// 或 https://",
    );
    expect(() =>
      parseSongJson(withFields({ author: null, author_url: "https://github.com/wwq133585" })),
    ).toThrow("同时填写「author」");
  });

  it("支持可选字段 instrument 与 notes，并拒绝不支持的乐器", () => {
    const song = parseSongJson(
      withFields({ instrument: "recorder", notes: " 参考 B 站简谱改编 " }),
    );
    expect(song.instrument).toBe("recorder");
    expect(song.notes).toBe("参考 B 站简谱改编");

    const guitarSong = parseSongJson(withFields({ instrument: "guitar" }));
    expect(guitarSong.instrument).toBe("guitar");

    expect(() => parseSongJson(withFields({ instrument: "piano" }))).toThrow("「instrument」");
    expect(() => parseSongJson(withFields({ notes: 123 }))).toThrow("「notes」");
  });

  it("谱面里没有音报错", () => {
    expect(() => parseSongJson(withFields({ sheet: "0 - - - |" }))).toThrow("没有任何音");
  });
});

describe("generateSongId", () => {
  it("生成 8 位小写字母或数字 ID", () => {
    const id = generateSongId();
    expect(id).toMatch(/^[a-z0-9]{8}$/);
  });
});
