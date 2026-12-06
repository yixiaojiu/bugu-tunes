<div align="center">

# ⭐ 布谷琴谱

**星布谷地乐器按键谱 · 没学过乐器也能弹出一首歌**

试听旋律、跟着按键一步步弹、按节拍练习，练熟了就去游戏里演奏给朋友听。

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)

<img src="docs/screenshot.png" alt="布谷琴谱谱面页：试听时当前音符与按键同步高亮" width="860" />

</div>

## ✨ 功能

《星布谷地》的乐器只有 do 到 ti 七个音，电脑上对应键盘 `A S D F J K L`，手机上对应 1–7 号按钮。这里的谱面就是"该按哪个键"，不需要看懂五线谱。

| 模式        | 用来做什么                                                        |
| ----------- | ----------------------------------------------------------------- |
| 🎧 **试听** | 先听一遍旋律，谱面和按键跟着亮起来，可以调速、循环                |
| 👆 **跟弹** | 高亮下一个该按的键，按对了才往下走，不着急，先把顺序记熟          |
| 🥁 **节奏** | 4 拍预备后光标按节拍前进，判定「准 / 还行 / 漏」，结束给 1–3 颗星 |
| 📖 **看谱** | 紧凑排版，平板横屏一屏看完整首，适合放在旁边当副屏                |

- ⌨️ **字母 / 数字切换**：`ASD` 对应 PC 版游戏，`123` 对应手机版游戏；触屏设备默认显示数字，选择会被记住
- 📱 **手机友好**：触屏可以直接点底部的 7 个按钮弹，看谱时屏幕保持常亮
- 🔗 **每份谱面一个链接**：`/song?id=xxxxxxxx`，ID 与曲名无关，改标题不影响已经分享出去的链接

## 🎵 曲库

| 曲目               | 出处                          | 难度   |
| ------------------ | ----------------------------- | ------ |
| 小星星             | きらきら星 · 法国民谣         | ⭐     |
| 青蛙之歌           | かえるのうた · 德国民谣       | ⭐     |
| 玛丽的小羊         | メリーさんのひつじ · 美国童谣 | ⭐     |
| 蝴蝶               | ちょうちょう · 德国民谣       | ⭐⭐   |
| 夏祭之夜           | 原创 · 日式五声音阶           | ⭐⭐   |
| 黄昏田埂           | 原创 · 日式都节音阶           | ⭐⭐   |
| 恋爱循环           | 《化物语》                    | ⭐⭐   |
| 残酷天使的行动纲领 | 《新世纪福音战士》            | ⭐⭐⭐ |
| only my railgun    | 《某科学的超电磁炮》          | ⭐⭐⭐ |
| God knows...       | 《凉宫春日的忧郁》            | ⭐⭐⭐ |

动漫曲只截取副歌段。游戏不能切换八度、也没有半音，所以这些谱面都是**改编版**：整段移调后，个别超出范围的音折叠进同一个八度，半音换成相邻的音。

## 📝 谱面格式

每份谱面是 [`src/songs/`](src/songs) 下的一个文件，谱面本身是一段纯文本：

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

新增谱面后在 [`src/songs/song-list.ts`](src/songs/song-list.ts) 里登记即可；测试会检查每份谱面都能解析、ID 不重复。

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
pnpm test         # 谱面解析测试
pnpm type-check
pnpm lint
pnpm build        # 静态导出到 out/，可部署到任意静态托管
```

```text
src/
├─ app/                  首页与 /song 谱面页
├─ features/sheet/       谱面解析、发声、试听 / 跟弹 / 节奏模式、谱面与按键组件
├─ songs/                内置谱面
└─ components/           彩旗、星星等装饰
scripts/midi-to-sheet.ts MIDI 转谱面脚本
```

## 📜 声明

- 玩家自制的非官方琴谱站，与《星布谷地》及米哈游无关。
- 曲谱为简化改编的旋律，原曲版权归原作者所有，仅供交流学习。
