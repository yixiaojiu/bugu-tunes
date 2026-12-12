import type { PublishedSong } from "@/features/sheet/notation";

/** 副歌经典乐段，由钢琴版 MIDI 转换（scripts/midi-to-sheet.ts），移调至 C 大调后仅用 5 个白键（do–sol），0 个半音替换。 */
export const sparkle: PublishedSong = {
  id: "sp4rk1e9",
  published_at: "2026-12-09T14:56:37.000Z",
  updated_at: "2026-12-09T14:56:37.000Z",
  title: "Sparkle",
  subtitle: "スパークル · 《你的名字。》· RADWIMPS",
  author: "布谷琴谱",
  tags: ["动漫", "治愈"],
  difficulty: 2,
  bpm: 180,
  sheet: `
[JJ] [JJ] [-J] J | [FD] [-S] A [AA] | [-S] D [SS] - | J [JJ] [-J] J |
[FD] - D - | [SA] S - - | A [SD] [-F] - | [DA] [-A] - [DA] |
[-S] - - - | A [SD] [-F] - | [DF] [-J] - [FD] | [-S] S [DS] [-A] |
`,
};
