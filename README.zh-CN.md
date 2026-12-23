<div align="center">

[English](README.md) · **简体中文** · [日本語](README.ja.md)

<img src="apps/web/public/icons/icon-192.png" alt="布谷小调" width="96" height="96" />

# 布谷小调

**跟着按键提示，弹会《星布谷地》里的第一首竖笛曲。**

[逛曲库](https://bugu-tunes.yixiaojiu.top) · [弹一首《小星星》](https://bugu-tunes.yixiaojiu.top/song?id=plgvcyls) · [自己写谱](https://bugu-tunes.yixiaojiu.top/create)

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

## 🎵 找歌和收藏

[曲库](https://bugu-tunes.yixiaojiu.top) 合并展示内置曲目和已通过审核的站内投稿。首页先展示最新 3 首，再展示每日轮换的 9 首。可按曲名、作者、出处或标签搜索，也可以按难度和来源筛选。点击爱心即可收藏。收藏、最近练习和本机谱面保存在当前浏览器，清除网站数据后会丢失。

在首页顶部或其他页面底部，可以切换 **English、简体中文、日本語**。手动选择会保存在本机，之后优先使用。未手动选择时，如果浏览器偏好中有中文，就显示简体中文。否则按偏好顺序匹配英文或日文，均不匹配时使用简体中文。切换语言不会改变网址、曲名和玩家填写的内容。

游戏内的竖笛只有一个八度的七个音，不能演奏半音。改编时会整段移调，把超出范围的音折回同一个八度，再把半音换成相邻的音。部分曲子只收录了副歌。

## ✍️ 写谱、导入和投稿

- **[自己写谱](https://bugu-tunes.yixiaojiu.top/create)** 支持点按发声键盘或直接输入记号。边写边预览，选中几个小节循环试听，保存后可在「我的曲谱 → 本机谱面」编辑或删除。
- **[AI 导入](https://bugu-tunes.yixiaojiu.top/import)** 提供当前语言的提示词。把提示词和曲名发给 AI，有简谱也可以附上。只把回答里的 JSON 粘贴回来，再试听核对。
- **投稿到公共曲库** 可以从编辑器或本机谱面页发起。投稿需要创作者账号，邮箱选填。「我的曲谱 → 我的投稿」可以查看审核状态、提交修订、撤回待审核投稿或下架已发布谱面。修订审核期间，旧版继续公开。
- 已发布的谱面可以通过 `/song?id=xxxxxxxx` 分享。改标题不会改变 ID。本机谱面的链接只能在保存它的浏览器中打开。
- 在[客户端下载页](https://bugu-tunes.yixiaojiu.top/download)查看 Android 版发布进度，发布后可在这里下载安装包。
- 在非商业项目中引用公开曲谱时，请保留整理者署名、主页和原谱链接。[曲谱使用说明](https://bugu-tunes.yixiaojiu.top/usage)提供署名示例、两份曲库的接口和同步建议。

## 📝 谱面格式与 JSON

| 记号 | 含义 |
| --- | --- |
| `A S D F J K L` | do re mi fa sol la ti，空格分隔的每一块占一拍，也可以输入数字 `1–7`。 |
| `-` | 上一个音或休止延长一拍。 |
| `0` | 休止一拍。 |
| `[AS]` | 方括号内平分一拍，这里 A 和 S 各半拍。 |
| `A [-S]` | A 持续一拍半，接着弹半拍 S。 |
| `\|` | 小节线，不占拍。 |

导入时 `title`、`bpm`、`sheet` 必填，ID 由网站生成。`instrument`（`recorder`、`guitar`、`music_tiles`）、`subtitle`、`author`、`author_url`、`notes`、`tags`、`difficulty`（1–3）可选。填写主页链接时需同时提供 `author`，并使用 HTTP 或 HTTPS 地址。不需要的字段可以省略。未知字段和无效谱面记号都会报错。

新谱面统一保存为数字谱，旧字母谱仍可导入。音乐地砖使用 `instrument: "music_tiles"`，`1'` 是高音 do，`[71']` 表示 ti 和高音 do 各半拍。用 `(15)` 表示并排同时踩响 do 和 so，`[(15)(26)]` 表示两组双音各半拍。沿两块砖的中缝跑，单砖放在中线上。可选字段 `blueprint_codes` 是字符串数组，保留分享顺序。每行填一个。上架后仅增删或调整蓝图码会直接生效，其他修订仍需审核。按摆放图的箭头跑过，空格不要铺砖。

```json
{
  "title": "团子大家族",
  "subtitle": "だんご大家族 · 《CLANNAD》· 作曲 麻枝准",
  "author": "布谷小调",
  "tags": ["动漫", "治愈"],
  "difficulty": 2,
  "bpm": 120,
  "sheet": "[21] 4 4 5 | 5 6 4 1 |\n[21] 4 4 5 | 5 6 4 - |\n[21] 4 4 5 | 5 6 4 1 |\n[21] 4 4 5 | 4 - - - |"
}
```

[三语提示词](apps/web/src/features/import/import-prompt.ts) 共用一个经过导入测试的示例。内置谱面格式见 [小星星](apps/web/src/songs/twinkle-star.ts) 和 [曲目索引](apps/web/src/songs/song-list.ts)，需要唯一 ID、`published_at` 和 `updated_at`。玩家可以直接在网站投稿。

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
| [apps/web/src/features](apps/web/src/features) | 曲库、播放器、弹奏指南、编辑、导入、安装、账号及审核 |
| [apps/web/src/i18n](apps/web/src/i18n) | i18next 词典和语言选择 |
| [apps/web/src/songs](apps/web/src/songs) | 内置谱面 |
| [apps/api](apps/api) | Hono API 和 [D1 建表 SQL](apps/api/migrations) |
| [packages/shared](packages/shared) | 曲谱类型、解析和校验 |

构建产物位于 `apps/web/out/`。Cloudflare Pages 仅将 `/api/*` 交给 Worker 处理，其他页面和资源走静态托管。

## 📜 声明

玩家自制的非官方琴谱站，与《星布谷地》及米哈游无关。曲谱为简化改编的旋律，原曲版权归原作者所有，仅供交流学习。
