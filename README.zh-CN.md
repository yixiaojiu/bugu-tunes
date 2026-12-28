<div align="center">

[English](README.md) · **简体中文** · [日本語](README.ja.md)

<img src="apps/web/public/icons/icon-192.png" alt="布谷小调" width="96" height="96" />

# 布谷小调

**《星布谷地》玩家曲库，练竖笛、弹吉他，也能把旋律铺成音乐地砖。**

[逛曲库](https://bugu-tunes.yixiaojiu.top) · [弹一首《小星星》](https://bugu-tunes.yixiaojiu.top/song?id=plgvcyls) · [自己写谱](https://bugu-tunes.yixiaojiu.top/create) · [客户端下载](https://bugu-tunes.yixiaojiu.top/download) · [开发者文档](https://bugu-tunes.yixiaojiu.top/usage)

💗 在爱发电支持布谷小调 · <https://ifdian.net/a/yixiaojiu>

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)

<img src="docs/screenshot.png" alt="布谷小调谱面页，试听时当前音符与按键同步高亮" width="860" />

</div>

## 🎧 弹第一首曲子

打开一份谱面，点「试听」听旋律。竖笛从 do 到 ti 共七个音，电脑上对应 `A S D F J K L`，手机上对应 `1–7`。试试 `A A J J | K K J -`，最后一个 J 多按一拍，就弹出了《小星星》的开头。

| 模式 | 怎么练 |
| --- | --- |
| 试听 | 跟着高亮的谱面和按键听旋律。可以选 0.5 倍速、0.75 倍速或原速，难弹的段落可以循环播放。 |
| 跟弹 | 按高亮的键，按对了才往下走，按自己的速度练。 |
| 节奏 | 先听 4 拍预备，再跟着光标弹。每个音判定为「准 / 还行 / 漏」，结束后给出 1–3 颗星。 |
| 看谱 | 紧凑排版，方便把横屏平板放在一旁当谱架。 |

点一个小节可以单独练，再点另一个小节就能选中连续区间。按键标注可以在字母（ASD）和数字（123）之间切换，触屏设备默认显示数字，浏览器会记住选择。支持屏幕常亮的设备在看谱时会保持唤醒。

## 🎵 找谱、合奏和音乐地砖

- **找谱**　按曲名、整理者或标签搜索，用乐器、难度和来源缩小范围。点爱心收藏，之后可筛选「仅看收藏」。网页上的收藏、最近练习和本机谱面保存在当前浏览器。
- **合奏**　选「仅看合奏」找到已搭配的谱面，或自己从曲库选两份谱面一起试听。可以分别调节音量，复制合奏链接分享给朋友。
- **音乐地砖**　查看摆放图，点「试听」让悠乃沿路线走一遍，或点「试玩」自己踩响地砖。选择音乐地砖后，可以筛出带蓝图码的谱面。
- **语言**　支持简体中文、繁体中文、英文和日文。网站会记住手动选择。首次访问时优先匹配中文，按浏览器偏好中的第一个中文选项区分简繁。

## 📱 Android 和 Windows

在[客户端下载页](https://bugu-tunes.yixiaojiu.top/download)获取 Android ARM64 安装包或 Windows x64 压缩包。首次联网加载曲库后，客户端可离线查看缓存的谱面、写谱和试听。

竖笛和吉他支持游戏内自动演奏。Android 通过无障碍服务和悬浮球操作，Windows 使用快捷键。音乐地砖仅支持摆放和试玩。

**自动演奏可能违反游戏规则，存在账号受限或封禁风险。** 普通试听、练习和写谱无需开启自动演奏。

## ✍️ 写谱、导入和投稿

- **[自己写谱](https://bugu-tunes.yixiaojiu.top/create)** 支持点按发声键盘或直接输入记号。边写边预览，选中几个小节循环试听，保存后可在「我的曲谱 → 本机谱面」编辑或删除。
- **[AI 导入](https://bugu-tunes.yixiaojiu.top/import)** 提供当前语言的提示词。把提示词和曲名发给 AI，有简谱也可以附上。只把回答里的 JSON 粘贴回来，再试听核对。
- **投稿到公共曲库** 可以从编辑器或本机谱面页发起。投稿需要创作者账号，邮箱选填。「我的曲谱 → 我的投稿」可以查看审核状态、提交修订、撤回待审核投稿或下架已发布谱面。修订审核期间，旧版继续公开。
- 已发布的谱面可以通过 `/song?id=xxxxxxxx` 分享。改标题不会改变 ID。本机谱面的链接只能在保存它的浏览器中打开。
- 发现错音、节奏错误或内容不完整时，登录后点公开曲谱详情页的小旗，选择原因并注明有问题的小节，方便审核。

## 🔗 在你的应用中使用曲谱

- **读取数据无需注册。** 用 [单曲接口](https://bugu-tunes.yixiaojiu.top/usage#song) 按 ID 取谱，或[同步完整曲库](https://bugu-tunes.yixiaojiu.top/usage#catalogs)。非商业项目引用时请遵守[使用规范](https://bugu-tunes.yixiaojiu.top/usage#rules)，保留[整理者署名、主页和原谱链接](https://bugu-tunes.yixiaojiu.top/usage#credit)。
- **让玩家直接打开你的应用。** 按[应用接入指南](https://bugu-tunes.yixiaojiu.top/usage#integrations)提交 GitHub Issue。一个应用可同时登记 Web、Android 和 Windows 地址。审核通过后，玩家可在适配的公开曲谱页选择「打开方式」。[跳转链接](https://bugu-tunes.yixiaojiu.top/usage#protocol)仅携带 `from=bugu-tunes` 和 `song_id`。

## 📝 谱面格式与 JSON

导入 JSON 至少需要 `title`、`bpm` 和 `sheet`。新谱面使用数字谱，竖笛和吉他也可导入字母谱。完整说明见[数据结构](https://bugu-tunes.yixiaojiu.top/usage#fields)和[记谱规则](https://bugu-tunes.yixiaojiu.top/usage#notation)。

音乐地砖可用「添加蓝图码」逐条录入，`blueprint_codes` 按顺序保存为字符串数组。已上架作品只改蓝图码时直接生效。

## 🎹 从 MIDI 生成谱面

用 [MIDI 转谱脚本](scripts/midi-to-sheet.ts) 列出小节，再选取需要的片段。第二条命令会把第 34–49 小节按八分音符的精度转换。

```bash
node scripts/midi-to-sheet.ts song.mid --min-pitch 60
node scripts/midi-to-sheet.ts song.mid --min-pitch 60 --from 34 --to 49 --grid 2
```

脚本在每个时刻取最高音作为旋律，自动选择改动较少的调，并报告调整了多少个音。建议在网页上试听后再投稿。

## 🛠 本地开发

使用 Node.js 24 和 pnpm。在仓库根目录执行以下命令。

```bash
pnpm install
pnpm dev:web
```

打开 [localhost:3721](http://localhost:3721)。如需联调投稿功能，参考[环境变量示例](apps/web/.env.example)，在 `apps/web/.env.local` 设置 `NEXT_PUBLIC_API_BASE_URL=http://localhost:8787`，重启前端，再开一个终端运行以下命令。

```bash
pnpm --filter @bugu-tunes/api db:migrate:local
pnpm dev:api
```

测试、检查和生产构建都在根目录执行。

```bash
pnpm test
pnpm type-check
pnpm lint
pnpm build
```

| 路径 | 内容 |
| --- | --- |
| [apps/web/src/app](apps/web/src/app) | Next.js 页面和元数据 |
| [apps/web/src/features](apps/web/src/features) | 曲库、播放器、弹奏指南、编辑、导入、下载、账号及审核 |
| [apps/web/src/i18n](apps/web/src/i18n) | i18next 词典和语言选择 |
| [apps/web/src/songs](apps/web/src/songs) | 内置谱面 |
| [apps/client](apps/client) | Flutter 客户端及 Android、Windows 平台代码 |
| [apps/api](apps/api) | Hono API 和 [D1 建表 SQL](apps/api/migrations) |
| [packages/shared](packages/shared) | 曲谱类型、解析和校验 |

构建产物位于 `apps/web/out/`。Cloudflare Pages 仅将 `/api/*` 交给 Worker 处理，其他页面和资源走静态托管。

## 📜 声明

玩家自制的非官方琴谱站，与《星布谷地》及米哈游无关。曲谱为简化改编的旋律，原曲版权归原作者所有，仅供交流学习。
