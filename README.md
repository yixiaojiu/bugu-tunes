<div align="center">

# ⭐ 布谷琴谱

**星布谷地竖笛按键谱 · 没学过乐器也能弹出一首歌**

试听旋律、跟着按键一步步弹、按节拍练习，练熟了就去游戏里演奏给朋友听。

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)

<img src="docs/screenshot.png" alt="布谷琴谱谱面页：试听时当前音符与按键同步高亮" width="860" />

</div>

## ✨ 功能

《星布谷地》的竖笛只有 do 到 ti 七个音，电脑上对应键盘 `A S D F J K L`，手机上对应 1–7 号按钮。这里的谱面就是"该按哪个键"，不需要看懂五线谱。

| 模式        | 用来做什么                                                                          |
| ----------- | ----------------------------------------------------------------------------------- |
| 🎧 **试听** | 先听一遍旋律，谱面和按键跟着亮起来，支持 `0.5x`/`0.75x`/原速调速、选小节循环        |
| 👆 **跟弹** | 高亮下一个该按的键，按对了才往下走，不着急，支持选小节局部攻克                      |
| 🥁 **节奏** | 4 拍预备后光标按节拍前进，支持慢速与选小节练习，判定「准 / 还行 / 漏」并给 1–3 颗星 |
| 📖 **看谱** | 紧凑排版，平板横屏一屏看完整首，适合放在旁边当副屏                                  |

- ⌨️ **字母 / 数字切换**：`ASD` 对应 PC 版游戏，`123` 对应手机版游戏；触屏设备默认显示数字，选择会被记住
- 📱 **手机友好**：触屏可以直接点底部的 7 个按钮弹，看谱时屏幕保持常亮
- ✍️ **自己写谱**：在 `/create` 可点按发声按键或直接手敲记号编写竖笛谱，支持实时渲染谱面、选小节试听、保存至本机并在首页「我的谱面」和谱面页随时重新编辑
- 📥 **导入与投稿谱面**：在 `/import` 复制提示词发给任意 AI，把它生成的谱面 JSON 粘贴回来试听和练习；满意后可在谱面页一键带着 JSON 投稿到 GitHub 曲库，或参考 [`CONTRIBUTING.md`](CONTRIBUTING.md) 直接提 PR
- 📲 **装到手机**：支持 PWA，首页「安装到手机」会按环境引导：Android 弹系统安装框，iOS 图文教你添加到主屏幕，微信 / QQ 里提示先换浏览器打开
- 🔗 **每份谱面一个链接**：`/song?id=xxxxxxxx`，ID 与曲名无关，改标题不影响已经分享出去的链接

## 🎵 曲库

| 曲目                            | 出处                              | 难度   |
| ------------------------------- | --------------------------------- | ------ |
| 小星星                          | きらきら星 · 法国民谣             | ⭐     |
| 团子大家族                      | だんご大家族 · 《CLANNAD》        | ⭐⭐   |
| 原神主题曲                      | Genshin Impact Main Theme         | ⭐⭐   |
| 云·原神                         | 《云·原神》动画短片 · HOYO-MIX    | ⭐⭐   |
| Clear Sky Over Liyue 璃月的晴空 | 原神 · 皎月云间之梦               | ⭐⭐   |
| 在银河中孤独摇摆                | 《崩坏：星穹铁道》                | ⭐⭐⭐ |
| 星间旅行                        | 《崩坏：星穹铁道》公测主题曲      | ⭐⭐⭐ |
| 昔涟                            | 张韶涵 / HOYO-MiX                 | ⭐⭐⭐ |
| Sparkle                         | スパークル · 《你的名字。》       | ⭐⭐   |
| 妖精的尾巴                      | FAIRY TAIL メインテーマ           | ⭐⭐   |
| 春日影 (MyGO!!!!! ver.)         | 《BanG Dream! It's MyGO!!!!!》    | ⭐⭐⭐ |
| 向阳路与莲儿                    | 《悠哉日常大王》                  | ⭐     |
| Floral Life                     | 冒险岛 射手村 BGM                 | ⭐⭐⭐ |
| 星际拓荒主题曲                  | Outer Wilds Main Theme            | ⭐⭐   |
| Travelers' Encore（星际拓荒）   | Outer Wilds: Echoes of the Eye    | ⭐     |
| 迷失森林 (Saria's Song)         | 《塞尔达传说：时之笛》 · 近藤浩治 | ⭐⭐⭐ |
| TIAN TIAN                       | 《边狱巴士》第八章插曲            | ⭐⭐⭐ |
| 残酷天使的行动纲领              | 《新世纪福音战士》                | ⭐⭐⭐ |
| only my railgun                 | 《某科学的超电磁炮》              | ⭐⭐⭐ |
| 红莲的弓矢                      | 紅蓮の弓矢 · 《进击的巨人》       | ⭐⭐⭐ |
| 千本樱                          | 千本桜 · 副歌节选                 | ⭐⭐⭐ |
| 千本樱（完整版）                | 千本桜 · 初音未来 · 完整版        | ⭐⭐⭐ |
| 勾指起誓                        | ilem 原创曲 · 洛天依              | ⭐⭐⭐ |
| 坏苹果                          | Bad Apple!! · 《东方Project》     | ⭐⭐⭐ |
| 疯狂果宝·果宝特攻op（星布谷地） | 《果宝特攻》OP · 玩家投稿         | ⭐⭐⭐ |
| 菊次郎的夏天                    | Summer · 久石让                   | ⭐⭐⭐ |
| 诀别书                          | 邓垚 · 竖笛换气版                 | ⭐⭐⭐ |
| 花海                            | 周杰伦                            | ⭐⭐   |
| 向云端                          | 小霞 / 海洋Bo                     | ⭐⭐   |
| 不眠之夜（星布谷地改编）        | 不眠之夜原曲 · 玩家投稿           | ⭐⭐⭐ |
| 这么可爱真是抱歉                | 可愛くてごめん · 完整改编         | ⭐⭐⭐ |
| 朋友的酒                        | 朋友的酒 · 完整改编               | ⭐⭐⭐ |
| 我不曾忘记                      | 玩家投稿改编                      | ⭐⭐   |
| 大东北我的家乡                  | 民族音乐 · 玩家投稿               | ⭐⭐⭐ |
| 生日快乐歌                      | Happy Birthday to You             | ⭐⭐   |
| 蜜雪冰城                        | 《蜜雪冰城主题曲》 · 玩家投稿     | ⭐     |
| 欢乐颂                          | Ode to Joy · 贝多芬               | ⭐     |
| 铃儿响叮当                      | Jingle Bells · 美国民谣           | ⭐     |
| 两只老虎                        | Frère Jacques · 法国童谣          | ⭐⭐   |
| 青蛙之歌                        | かえるのうた · 德国民谣           | ⭐     |
| 玛丽的小羊                      | メリーさんのひつじ · 美国童谣     | ⭐     |
| 康定情歌                        | 中国四川民谣 · 五声音阶           | ⭐⭐   |
| 噢！苏珊娜                      | Oh! Susanna · 美国民谣            | ⭐⭐   |
| 蝴蝶                            | ちょうちょう · 德国民谣           | ⭐⭐   |
| 夏祭之夜                        | 原创 · 日式五声音阶               | ⭐⭐   |
| 黄昏田埂                        | 原创 · 日式都节音阶               | ⭐⭐   |

动漫曲只截取副歌段。游戏不能切换八度、也没有半音，所以这些谱面都是**改编版**：整段移调后，个别超出范围的音折叠进同一个八度，半音换成相邻的音。

## 📝 谱面格式

每份谱面是 [`apps/web/src/songs/`](apps/web/src/songs) 下的一个文件，谱面本身是一段纯文本：

```ts
export const twinkleStar: Song = {
  id: "plgvcyls",
  title: "小星星",
  subtitle: "きらきら星 · 法国民谣",
  author: "布谷琴谱",
  tags: ["童谣", "入门"],
  difficulty: 1,
  bpm: 90,
  sheet: `
A A J J | K K J - |
F F D D | S S A - |
`,
};
```

| 记号                        | 含义                                 |
| --------------------------- | ------------------------------------ |
| `A` `S` `D` `F` `J` `K` `L` | do re mi fa sol la ti，每个占一拍    |
| `-`                         | 上一个音延长一拍                     |
| `0`                         | 休止一拍                             |
| `[AS]`                      | 方括号把一拍平分，这里是两个八分音符 |
| `A [-S]`                    | 方括号里也能用 `-`，用来写附点       |
| `\|`                        | 小节线，只影响显示                   |

新增谱面后在 [`apps/web/src/songs/song-list.ts`](apps/web/src/songs/song-list.ts) 里登记即可；测试会检查每份谱面都能解析、ID 不重复。

## 📥 导入谱面

首页首屏的「导入谱面」横幅或曲库末尾的「＋ 导入谱面」卡片进入 `/import`：

1. 复制页面上的提示词，发给 ChatGPT、DeepSeek、Claude 等 AI，接着告诉它想弹哪首歌。附上简谱会更准；没附时提示词会让 AI 先联网搜索旋律，搜不到再凭记忆写并提醒可能不准。
2. 把 AI 输出的 JSON 粘贴回来。字段和上面的 `Song` 一致，只是不含 `id`，由本站在导入时生成：

```json
{
  "title": "团子大家族",
  "subtitle": "だんご大家族 · 《CLANNAD》· 作曲 麻枝准",
  "author": "布谷琴谱",
  "tags": ["动漫", "治愈"],
  "difficulty": 2,
  "bpm": 120,
  "sheet": "[SA] F F J | J K F A |\n[SA] F F J | J K F - |\n[SA] F F J | J K F A |\n[SA] F F J | F - - - |"
}
```

`title`、`bpm`、`sheet` 必填；`instrument`、`subtitle`、`author`、`author_url`、`notes`、`tags`、`difficulty` 可选，不填、写成 `null`、空字符串或空数组都当作没填，页面上对应的位置不显示。`instrument` 默认为 `"recorder"`（竖笛），为未来多乐器预留；`notes` 可用于填写改编说明或参考来源；`author_url` 需为 `http://` 或 `https://` 开头的个人主页链接（如 GitHub、B 站主页），填写后谱面页的整理者名称可点击跳转。缺必填字段、多出未知字段、类型不对或谱面记号有误都会直接报错，并指出是哪个字段、哪个小节。导入成功后跳转到谱面页，首页会出现「我的谱面」分区，可以编辑或删除。导入的谱面存在浏览器的 localStorage 里，清除浏览器数据就会丢失，换设备也看不到。

提示词在 [`apps/web/src/features/import/import-prompt.ts`](apps/web/src/features/import/import-prompt.ts)，测试会检查其中的示例能通过导入校验。

## 🎹 从 MIDI 生成谱面

[`scripts/midi-to-sheet.ts`](scripts/midi-to-sheet.ts) 可以把一段 MIDI 旋律转成上面的谱面文本：

```bash
# 按小节列出整首旋律，找副歌在第几小节
node scripts/midi-to-sheet.ts song.mid --min-pitch 60

# 转换第 34–49 小节，对齐到八分音符
node scripts/midi-to-sheet.ts song.mid --min-pitch 60 --from 34 --to 49 --grid 2
```

脚本会在每个时刻取最高音作为旋律，自动选择"换成白键的音"和"需要折叠八度的音"代价最小的调，并打印出改编了多少个音。转换结果建议在网页上试听后再微调。

## 🛠 本地开发

需要 Node.js 24 与 pnpm。

```bash
pnpm install
pnpm dev          # 开发服务器
pnpm test         # 谱面解析与导入校验测试
pnpm type-check
pnpm lint
pnpm build        # 静态导出到 apps/web/out/，可部署到任意静态托管
```

```text
apps/web/
├─ src/app/              首页、/song 谱面页、/create 写谱页、/import 导入页与 /guide 弹奏指南页
├─ src/features/sheet/   谱面发声、试听 / 跟弹 / 节奏模式、谱面与按键组件
├─ src/features/editor/  混合谱面编辑器与光标插入辅助逻辑
├─ src/features/guide/   按乐器组织的弹奏小技巧指南
├─ src/features/import/  导入提示词、本机导入谱面的读写与投稿链接
├─ src/features/install/ 「安装到手机」引导
├─ src/songs/            内置谱面
├─ src/components/       彩旗、星星等装饰，通用弹窗
└─ public/icons/         PWA 图标，由 apps/web/src/app/icon.svg 渲染（maskable 版底色铺满、图案缩到中间 75%）
packages/shared/         前后端共用曲谱类型、谱面解析与校验（@bugu-tunes/shared）
scripts/midi-to-sheet.ts MIDI 转谱面脚本
```

## 📜 声明

- 玩家自制的非官方琴谱站，与《星布谷地》及米哈游无关。
- 曲谱为简化改编的旋律，原曲版权归原作者所有，仅供交流学习。
