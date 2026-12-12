import type { PublishedSong } from "@/features/sheet/notation";

/** 完整主歌与副歌，C 大调仅用 6 个音（do–la）；第 1 小节末尾弱起进入，确保强拍对齐。 */
export const ohSusanna: PublishedSong = {
  id: "0h4s7n2c",
  published_at: "2026-12-09T14:56:37.000Z",
  updated_at: "2026-12-09T14:56:37.000Z",
  title: "噢！苏珊娜",
  subtitle: "Oh! Susanna · 美国民谣",
  author: "布谷琴谱",
  tags: ["民谣", "欢快"],
  difficulty: 2,
  bpm: 116,
  sheet: `
0 0 0 [AS] | D J J [-K] | J D A [-S] | D D S A |
S - 0 [AS] | D J J [-K] | J D A [-S] | D D S S |
A - - - | F - F - | K K - K | J J D A |
S - 0 [AS] | D J J [-K] | J D A [-S] | D D S S |
A - - - |
`,
};
