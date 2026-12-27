import { parseSongJson } from "@bugu-tunes/shared";
import { describe, expect, it } from "vitest";
import { getInstrumentGuide, instrumentGuides } from "@/features/guide/guides";
import {
  GUITAR_PROMPTS,
  IMPORT_PROMPTS,
  PROMPT_EXAMPLE,
  TILE_PROMPTS,
} from "@/features/import/import-prompt";
import { browserLanguage, i18n, resources } from "./index";

describe("语言选择", () => {
  it.each([
    [["en-US", "zh-CN"], "zh-CN"],
    [["ja-JP", "en-US", "zh-Hant-TW"], "zh-TW"],
    [["zh-TW", "zh-CN"], "zh-TW"],
    [["zh-CN", "zh-TW"], "zh-CN"],
    [["zh-HK"], "zh-TW"],
    [["zh-MO"], "zh-TW"],
    [["ZH-hant-CN"], "zh-TW"],
    [["zh-Hans-TW"], "zh-CN"],
    [["fr", "ZH-hans", "en"], "zh-CN"],
    [["zh", "ja"], "zh-CN"],
    [["en-US", "ja-JP"], "en"],
    [["fr", "ja-JP", "en"], "ja"],
    [["de"], "zh-CN"],
    [[], "zh-CN"],
  ] as const)("浏览器偏好 %j 中优先匹配中文，其余按顺序匹配", (languages, result) => {
    expect(browserLanguage(languages)).toBe(result);
  });

  it("繁体中文沿用原曲名并使用繁体界面文案", () => {
    const t = i18n.getFixedT("zh-TW");
    expect(t("site.language")).toBe("語言");
    expect(t("library.add", { title: "风与云" })).toBe("收藏《风与云》");
  });

  it("曲库数量使用对应语言的单复数", () => {
    const t = i18n.getFixedT("en");
    expect(t("library.count", { count: 1 })).toBe("1 song");
    expect(t("library.count", { count: 2 })).toBe("2 songs");
    expect(t("sheet.barCount", { count: 1 })).toBe("1 bar");
    expect(t("sheet.noteCount", { count: 1 })).toBe("1 note");
    expect(i18n.getFixedT("ja")("library.count", { count: 2 })).toBe("2曲");
  });

  it("各语种保留相同的插值参数，不把曲名当作翻译键", () => {
    for (const { translation } of Object.values(resources)) {
      for (const [section, texts] of Object.entries(translation)) {
        const chinese: Record<string, string> =
          resources["zh-CN"].translation[section as keyof typeof translation];
        for (const [key, value] of Object.entries(texts)) {
          const original = chinese[key.replace(/_(one|other)$/, "")];
          expect(value.trim(), key).not.toBe("");
          expect(value.match(/{{\w+}}/g)?.sort(), key).toEqual(original.match(/{{\w+}}/g)?.sort());
        }
      }
    }
    expect(i18n.getFixedT("ja")("library.add", { title: "A&B <春>" })).toContain("A&B <春>");
  });
});

it("各语言的导入提示词都包含可解析的谱面示例", () => {
  for (const prompt of Object.values(GUITAR_PROMPTS)) {
    expect(prompt).toContain("1=C 2=Dm 3=Em 4=F 5=G 6=Am 7=G7");
    const example = prompt.split("```json")[1].split("```")[0];
    expect(parseSongJson(example)).toMatchObject({
      instrument: "guitar",
      sheet: expect.stringContaining("[11]"),
    });
  }
  for (const prompt of Object.values(TILE_PROMPTS)) {
    expect(prompt).toContain("blueprint_codes");
    const example = prompt.split("```json")[1].split("```")[0];
    expect(parseSongJson(example)).toMatchObject({
      instrument: "music_tiles",
      sheet: expect.stringContaining("1'"),
    });
  }
  for (const prompt of Object.values(IMPORT_PROMPTS)) {
    const example = prompt.split("```json")[1].split("```")[0];
    expect(parseSongJson(example)).toEqual(PROMPT_EXAMPLE);
  }
});

it("切换语言不影响指南的默认乐器和按乐器查询", () => {
  for (const language of Object.keys(resources)) {
    const guides = instrumentGuides(i18n.getFixedT(language));
    expect(getInstrumentGuide(null, guides)?.id).toBe("recorder");
    expect(getInstrumentGuide("", guides)?.id).toBe("recorder");
    expect(getInstrumentGuide("guitar", guides)?.id).toBe("guitar");
    expect(getInstrumentGuide("unknown", guides)).toBeUndefined();
  }
});
