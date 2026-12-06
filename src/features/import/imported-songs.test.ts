import { describe, expect, it } from "vitest";
import { PROMPT_EXAMPLE } from "@/features/import/import-prompt";
import { parseSongJson } from "@/features/import/imported-songs";

function withFields(fields: Record<string, unknown>) {
  return JSON.stringify({ ...PROMPT_EXAMPLE, ...fields });
}

describe("parseSongJson", () => {
  it("提示词里的示例能通过校验", () => {
    expect(parseSongJson(JSON.stringify(PROMPT_EXAMPLE))).toEqual(PROMPT_EXAMPLE);
  });

  it("不是 JSON 时提示只粘贴 JSON", () => {
    expect(() => parseSongJson("```json\n{}\n```")).toThrow("不是合法的 JSON");
  });

  it("一次只能导入一首", () => {
    expect(() => parseSongJson(`[${JSON.stringify(PROMPT_EXAMPLE)}]`)).toThrow("JSON 对象");
  });

  it("多出字段报错", () => {
    expect(() => parseSongJson(withFields({ id: "abcdefgh" }))).toThrow("「id」");
  });

  it("缺少必填字段报错", () => {
    const { title: _title, ...rest } = PROMPT_EXAMPLE;
    expect(() => parseSongJson(JSON.stringify(rest))).toThrow("「title」必填");
    expect(() => parseSongJson(withFields({ bpm: null }))).toThrow("「bpm」必填");
    expect(() => parseSongJson(withFields({ sheet: " " }))).toThrow("「sheet」必填");
  });

  it("只填必填字段也能导入", () => {
    const song = { title: "两只老虎", bpm: 100, sheet: "A S D A |" };
    expect(parseSongJson(JSON.stringify(song))).toEqual(song);
  });

  it("可选字段写成 null、空字符串或空数组时当作没填", () => {
    const song = parseSongJson(
      withFields({ subtitle: null, author: "  ", tags: [], difficulty: null }),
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

  it("谱面里没有音报错", () => {
    expect(() => parseSongJson(withFields({ sheet: "0 - - - |" }))).toThrow("没有任何音");
  });
});
