# 发布公告

编辑 [public/announcements.json](public/announcements.json)，在数组里加一条，走正常的 Web PR 和部署流程。Android、Windows 从同一地址读取，支持公告的客户端无需为每条公告重新发版。在仓库根目录执行 `node apps/web/scripts/check-announcements.mjs` 可提前校验，Web 构建时也会自动检查。

## 最简示例

```json
[
  {
    "id": "community-2027-01",
    "type": "community",
    "priority": "normal",
    "publishedAt": "2027-01-01T10:00:00+08:00",
    "title": "新年征谱开始啦",
    "content": "欢迎分享你喜欢的曲谱。\n\n**投稿前请确认署名和出处。**"
  }
]
```

- `id` 由英文字母、数字、短横线或下划线组成。改错字保留 ID，需要重新通知时用新 ID。已撤下的 ID 也不要复用。
- `type` 可选 `update` 功能更新、`maintenance` 维护、`event` 活动、`warning` 风险提醒或 `community` 社区。客户端版本检查仍使用独立的版本清单。
- `priority` 可选 `normal` 或 `important`。首页一次只显示一条，重要优先，同级取最新。打开或关闭即在当前浏览器或客户端记为已读，其他设备独立。
- `publishedAt` 必须含时区。未到时间的公告不会在界面出现，但静态文件公开可读，不能放保密内容或私人通知。
- `content` 支持 Markdown，正文链接与图片使用完整 HTTPS 地址。不要嵌入 HTML。

## 可选字段

以下字段可以按需加到同一条公告中。

```json
{
  "expiresAt": "2027-01-08T00:00:00+08:00",
  "targets": [
    { "platform": "web" },
    { "platform": "android", "minVersionCode": 2, "maxVersionCode": 5 },
    { "platform": "windows" }
  ],
  "action": { "label": "查看投稿说明", "url": "https://bugu-tunes.yixiaojiu.top/usage" },
  "translations": {
    "zh-TW": { "title": "新年徵稿", "content": "請註明作者。", "actionLabel": "投稿說明" },
    "en": { "title": "New Year submissions", "content": "Please credit the author.", "actionLabel": "Submission guide" },
    "ja": { "title": "新年の楽譜募集", "content": "作者名を明記してください。", "actionLabel": "投稿ガイド" }
  }
}
```

- 不填 `targets` 时全平台可见。填写时每个平台只能出现一次。客户端按整数版本号筛选，包含上下限，任一端都可省略。Web 不填版本号。
- 不填译文时使用简体中文。若有 `action`，每份译文都要填 `actionLabel`。没有按钮时省略该字段。
- 到达 `expiresAt` 后停止提醒，隐藏操作按钮，历史仍可回看。需彻底撤下时从数组删除。清单为空时保留 `[]`。
- 在 Web「更多 → 公告」或客户端「我的 → 公告」查看历史。清单缓存 15 分钟，不轮询。定时公告建议提前部署，已加载清单会在到点时更新显示。新部署的内容在缓存到期后下次加载或回到前台时获取。
