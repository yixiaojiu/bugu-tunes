import { describe, expect, it } from "vitest";
import {
  DEFAULT_INSTRUMENT,
  getInstrumentGuide,
  INSTRUMENT_GUIDE_LIST,
} from "@/features/guide/guides";

describe("getInstrumentGuide", () => {
  it("不传 instrument 参数时默认返回竖笛指南", () => {
    expect(getInstrumentGuide(null)?.id).toBe(DEFAULT_INSTRUMENT);
    expect(getInstrumentGuide("")?.id).toBe(DEFAULT_INSTRUMENT);
  });

  it("传入 recorder 返回竖笛指南，传入未知乐器返回 undefined", () => {
    const recorderGuide = getInstrumentGuide("recorder");
    expect(recorderGuide?.id).toBe("recorder");
    expect(recorderGuide?.tips.length).toBeGreaterThan(0);

    expect(getInstrumentGuide("unknown-instrument")).toBeUndefined();
  });

  it("每份指南的技巧条目 id 不重复且包含要点", () => {
    for (const guide of INSTRUMENT_GUIDE_LIST) {
      const tipIds = guide.tips.map((tip) => tip.id);
      expect(new Set(tipIds).size).toBe(tipIds.length);
      for (const tip of guide.tips) {
        expect(tip.points.length).toBeGreaterThan(0);
      }
    }
  });
});
