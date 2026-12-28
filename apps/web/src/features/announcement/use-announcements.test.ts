import type { Announcement } from "@bugu-tunes/shared";
import { expect, it } from "vitest";
import { announcementText, selectAnnouncements } from "./use-announcements";

const item: Announcement = {
  id: "normal",
  type: "community",
  priority: "normal",
  title: "新活动",
  content: "正文",
  publishedAt: "2026-12-03T00:00:00Z",
  action: { label: "详情", url: "https://example.org/" },
  translations: {
    "zh-TW": { title: "新活動", content: "內文", actionLabel: "詳情" },
    en: { title: "New event", content: "Join us", actionLabel: "Details" },
  },
};

it("重要优先，已读和已结束可回看，定时发布不提前展示", () => {
  const now = Date.parse(item.publishedAt);
  const important = {
    ...item,
    id: "important",
    priority: "important",
    publishedAt: "2026-12-02T00:00:00Z",
  } as const;
  const expired = { ...important, id: "expired", expiresAt: item.publishedAt };
  const future = { ...important, id: "future", publishedAt: "2026-12-04T00:00:00Z" };
  const list = [future, item, important, expired];
  expect(selectAnnouncements(list, now, [], [])).toEqual({
    history: [item, important, expired],
    unread: [item, important],
    banner: important,
  });
  expect(selectAnnouncements(list, now, ["important"], ["normal"]).banner).toBeUndefined();
  expect(selectAnnouncements(list, now, ["important"], []).banner).toBe(item);
  expect(
    selectAnnouncements(list, Date.parse(future.publishedAt), ["important"], ["normal"]).banner,
  ).toBe(future);
});

it("文案和操作按钮一起切换，没有译文时展示原文", () => {
  expect(announcementText(item, "zh-TW")).toEqual(item.translations?.["zh-TW"]);
  expect(announcementText(item, "en")).toEqual(item.translations?.en);
  expect(announcementText(item, "ja")).toEqual({
    title: item.title,
    content: item.content,
    actionLabel: item.action?.label,
  });
});
