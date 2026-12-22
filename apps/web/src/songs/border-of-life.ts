import type { PublishedSong } from "@/features/sheet/notation";

/** 参考 AyHa1810/touhou-midi-collection 中 TH07 第 13 曲的 ZUN 版 MIDI，依次取小号、钢琴和弦乐声部。 */
export const borderOfLife: PublishedSong = {
  id: "3n4ne9r5",
  published_at: "2026-12-22T16:17:22.140Z",
  updated_at: "2026-12-22T16:32:00.000Z",
  title: "幽雅地绽放吧，墨染的樱花",
  subtitle: "幽雅に咲かせ、墨染の桜 ～ Border of Life · 《东方妖妖梦》· ZUN",
  author: "布谷小调",
  notes: "西行寺幽幽子主题曲选段。开头按一拍半、一拍半、一拍来吹。间奏末尾的三个同音占两拍，停两拍半再接高潮。",
  tags: ["游戏BGM", "东方", "改编版"],
  difficulty: 3,
  bpm: 155,
  sheet: `
S [-J] - K | S [-J] - K |
L J K F | J - - - |
S [-F] - J | A [-F] - J |
F S D A | S - - - |

S [AS] [0S] [AS] | A F D S |
S [AS] [0S] [AS] | - - - - |
F [DF] [0F] [DF] | S K J F |
F [DF] [0F] [DF] | D - [K--K] [--K-] |
0 0 [0A] [FJ] |

K - [-A] [FJ] | K - [-S] [DF] |
[KJ] [KF] [JS] [DF] | - - [-A] [SD] |
J - [-S] [KL] | - - [-J] [KL] |
[-J] [DL] [KF] [AS] | - - [-A] [FJ] |
K - [-A] [FJ] | K - [-S] [DF] |
[KJ] [KF] [JS] [DF] | - - [-A] [SD] |
J - [-S] [KL] | - - [-J] [KL] |
[-J] [DL] [KF] [AS] | - - - - |
`,
};
