import type { PublishedSong } from "@/features/sheet/notation";

/** 副歌完整乐段，由钢琴版 MIDI 转换（scripts/midi-to-sheet.ts），移调至 D 小调后 0 个半音替换，仅 2 处超下限的低音托底至 A。 */
export const gurenNoYumiya: PublishedSong = {
  id: "gr3n7y2m",
  published_at: "2026-12-09T14:56:37.000Z",
  updated_at: "2026-12-09T14:56:37.000Z",
  title: "红莲的弓矢",
  subtitle: "紅蓮の弓矢 · 《进击的巨人》· Linked Horizon",
  author: "布谷琴谱",
  tags: ["动漫", "燃曲", "改编版"],
  difficulty: 3,
  bpm: 180,
  sheet: `
[SS] [FD] [-A] [-S] | [-S] [FD] [-A] - | S [FD] [-S] [-S] | - A - A |
S [FD] [-A] [-S] | [-S] [FD] [-A] - | [SS] [FD] [-F] [JA] | [-K] - J - |
[SS] [FD] [-A] [-S] | [-S] [FD] [-A] - | [SS] [FD] [-S] [-S] | - A - A |
[SS] [FD] [-A] [-S] | [-S] [FD] [-A] [-A] | S [FD] [-S] [AS] | K [FJ] [-D] S |
`,
};
