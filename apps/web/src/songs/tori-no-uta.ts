import type { PublishedSong } from "@/features/sheet/notation";

/** 参考メンチ的《鳥の詩》旋律轨（https://menti.sakura.ne.jp/music/ive.html），第 7、15 小节降低起音，给上行留出音域。 */
export const toriNoUta: PublishedSong = {
  id: "32528e9g",
  published_at: "2026-12-13T06:07:21.000Z",
  updated_at: "2026-12-13T06:07:21.000Z",
  title: "鸟之诗",
  subtitle: "鳥の詩 · 《AIR》主题曲 · Lia · 作曲 折戸伸治",
  author: "布谷琴谱",
  notes: "开头人声选段。第 2 小节第二拍的三个音按「长、短、短」来吹，后两个音各占四分之一拍。",
  tags: ["动漫", "Key社", "改编版"],
  difficulty: 3,
  bpm: 122,
  sheet: `
0 [-S] [-D] [FL] | K [K-JK] - - |
0 [JK] [LJ] [DF] | D [D-SA] - - |
0 [-S] [-D] [FL] | K [K-JK] - - |
0 [SD] [JD] [JL] | [K--J] [-D] - [0S] |
D J K L | D [D-SD] - - |
0 [SD] [KF] [DF] | D [D-SA] - - |
0 [-S] [-D] [FL] | K [K-JK] - - |
0 [SD] [JD] [JL] | K - - [-J] |
J - 0 J | K - - [-J] |
J - - - |
`,
};
