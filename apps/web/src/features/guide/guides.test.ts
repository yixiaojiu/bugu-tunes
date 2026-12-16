import { describe, expect, it } from "vitest";
import { DEFAULT_INSTRUMENT, getInstrumentGuide, instrumentGuides } from "@/features/guide/guides";
import { i18n } from "@/i18n";

const guides = instrumentGuides(i18n.t);
describe("getInstrumentGuide", () => {
  it("不传 instrument 参数时默认返回竖笛指南", () => {
    expect(getInstrumentGuide(null, guides)?.id).toBe(DEFAULT_INSTRUMENT);
    expect(getInstrumentGuide("", guides)?.id).toBe(DEFAULT_INSTRUMENT);
  });

  it("传入 recorder / guitar 返回对应指南，传入未知乐器返回 undefined", () => {
    const recorderGuide = getInstrumentGuide("recorder", guides);
    expect(recorderGuide?.id).toBe("recorder");
    expect(recorderGuide?.tips.length).toBeGreaterThan(0);

    const guitarGuide = getInstrumentGuide("guitar", guides);
    expect(guitarGuide?.id).toBe("guitar");
    expect(guitarGuide?.tips.length).toBeGreaterThan(0);

    expect(getInstrumentGuide("unknown-instrument", guides)).toBeUndefined();
  });

  it("每份指南的技巧条目 id 不重复且包含要点", () => {
    for (const guide of Object.values(guides)) {
      const tipIds = guide.tips.map((tip) => tip.id);
      expect(new Set(tipIds).size).toBe(tipIds.length);
      for (const tip of guide.tips) {
        expect(tip.points.length).toBeGreaterThan(0);
      }
    }
  });
});
