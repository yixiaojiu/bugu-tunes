import type { PublishedSong } from "@/features/sheet/notation";

/** 参考メンチ的《潮鳴り》钢琴声部（https://menti.sakura.ne.jp/music/game.html）。保留弱起和主题的五度跳进，收窄低音过渡句。 */
export const shionari: PublishedSong = {
  id: "hzbtd92b",
  published_at: "2026-12-13T06:07:21.000Z",
  updated_at: "2026-12-13T06:07:21.000Z",
  title: "潮鸣",
  subtitle: "潮鳴り · 《CLANNAD》· 作曲 折戸伸治",
  author: "布谷琴谱",
  notes: "开头一拍弱起。主题出现两遍，第二遍结尾逐级上行，再回到长音。",
  tags: ["游戏BGM", "Key社", "治愈"],
  difficulty: 2,
  bpm: 76,
  sheet: `
S |
[DL] [DS] D - | - [-S] [DL] [DS] |
[DL] [DS] D [-A] | S [-A] [SD] [FJ] |
[DL] [DS] D - | - [-S] [DL] [FJ] |
[FJ] [FD] S - | - [-A] [SD] [FJ] |
[DL] [DS] D - | - [-S] [DL] [DS] |
[DL] [DS] D [-A] | S [-A] [SD] [FJ] |
[DL] [DS] D - | - [-S] [DL] [FJ] |
[FJ] [KL] D - | - - - 0 |
`,
};
