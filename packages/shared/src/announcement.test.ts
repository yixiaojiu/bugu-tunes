import { describe, expect, it } from "vitest";
import { announcements } from "./announcement";

const item = {
  id: "winter-event",
  type: "event",
  priority: "normal",
  title: "冬日活动",
  content: "**开始了**",
  publishedAt: "2026-12-25T08:00:00+08:00",
};

describe("静态公告清单", () => {
  it("允许空清单、全平台公告和按版本定向的多语言公告", () => {
    expect(announcements.parse([])).toEqual([]);
    const list = [
      item,
      {
        ...item,
        id: "special",
        priority: "important",
        targets: [
          { platform: "web" },
          { platform: "windows", minVersionCode: 2, maxVersionCode: 2 },
        ],
        translations: { ja: { title: "イベント", content: "本文", actionLabel: "詳細" } },
        action: { label: "详情", url: "https://example.org/" },
      },
    ];
    expect(announcements.parse(list)).toEqual(list);
  });

  it("报告重复 ID 的位置", () => {
    const result = announcements.safeParse([item, item]);
    expect(result.error?.issues[0].path).toEqual([1, "id"]);
  });

  it.each([
    { publishedAt: "2026-12-25T08:00:00" },
    { expiresAt: "2026-12-25T00:00:00Z" },
    { targets: [] },
    { targets: [{ platform: "android" }, { platform: "android" }] },
    { targets: [{ platform: "web", minVersionCode: 2 }] },
    { targets: [{ platform: "android", minVersionCode: 3, maxVersionCode: 2 }] },
    { action: { label: "详情", url: "invalid" } },
    { action: { label: "详情", url: "http://example.org/" } },
    {
      action: { label: "详情", url: "https://example.org/" },
      translations: { en: { title: "Title", content: "Details" } },
    },
    { content: "  " },
    { target: "android" },
  ])("在构建时拦截错误字段 %j", (fields) => {
    expect(announcements.safeParse([{ ...item, ...fields }]).success).toBe(false);
  });
});
