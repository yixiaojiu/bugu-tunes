import { describe, expect, it } from "vitest";
import { browserLanguage, i18n, resources } from "./index";

describe("语言选择", () => {
  it.each([
    [["en-US", "zh-CN"], "zh-CN"],
    [["ja-JP", "en-US", "zh-Hant-TW"], "zh-CN"],
    [["fr", "ZH-hans", "en"], "zh-CN"],
    [["zh", "ja"], "zh-CN"],
    [["en-US", "ja-JP"], "en"],
    [["fr", "ja-JP", "en"], "ja"],
    [["de"], "zh-CN"],
    [[], "zh-CN"],
  ] as const)("浏览器偏好 %j 中优先匹配中文，其余按顺序匹配", (languages, result) => {
    expect(browserLanguage(languages)).toBe(result);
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
