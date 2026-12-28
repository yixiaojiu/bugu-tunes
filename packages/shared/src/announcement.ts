import { z } from "zod";

const text = z.string().refine((value) => value.trim().length > 0, "内容不能为空");
const time = z.iso.datetime({ offset: true }).refine((value) => Number.isFinite(Date.parse(value)));
const version = z.int().positive();
const target = z.discriminatedUnion("platform", [
  z.strictObject({ platform: z.literal("web") }),
  z.strictObject({
    platform: z.enum(["android", "windows"]),
    minVersionCode: version.optional(),
    maxVersionCode: version.optional(),
  }),
]);
const translation = z.strictObject({ title: text, content: text, actionLabel: text.optional() });

const announcement = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  type: z.enum(["update", "maintenance", "event", "warning", "community"]),
  priority: z.enum(["normal", "important"]),
  publishedAt: time,
  expiresAt: time.optional(),
  targets: z.array(target).min(1).optional(),
  title: text,
  content: text,
  translations: z
    .strictObject({
      "zh-TW": translation.optional(),
      en: translation.optional(),
      ja: translation.optional(),
    })
    .optional(),
  action: z
    .strictObject({
      label: text,
      url: z.url({ protocol: /^https$/ }).pipe(
        z.string().refine((url) => {
          const parsed = new URL(url);
          return url.startsWith("https://") && !parsed.username && !parsed.password;
        }),
      ),
    })
    .optional(),
});

export type Announcement = z.infer<typeof announcement>;

// 只在发布前校验。三端消费同一份静态清单，ID 对应用户本机的已读状态。
export const announcements = z.array(announcement).superRefine((items, ctx) => {
  const ids = new Set<string>();
  for (const [index, item] of items.entries()) {
    const report = (field: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [index, field], message: `${item.id}: ${message}` });
    if (ids.has(item.id)) report("id", "公告 ID 重复");
    ids.add(item.id);
    if (item.expiresAt && Date.parse(item.expiresAt) <= Date.parse(item.publishedAt)) {
      report("expiresAt", "结束时间必须晚于发布时间");
    }
    const platforms = new Set<string>();
    for (const entry of item.targets ?? []) {
      if (platforms.has(entry.platform)) report("targets", `${entry.platform} 重复`);
      platforms.add(entry.platform);
      if (
        entry.platform !== "web" &&
        entry.minVersionCode !== undefined &&
        entry.maxVersionCode !== undefined &&
        entry.minVersionCode > entry.maxVersionCode
      ) {
        report("targets", `${entry.platform} 版本范围无效`);
      }
    }
    for (const [lang, value] of Object.entries(item.translations ?? {})) {
      if (Boolean(value?.actionLabel) !== Boolean(item.action)) {
        report("translations", `${lang} 按钮文案与 action 不匹配`);
      }
    }
  }
});
