import type { Song } from "@/features/sheet/notation";

/** 完整经典乐段，移调至 F 大调五声音阶（A=低5 S=低6 F=1 J=2 K=3），无需半音和八度折叠。 */
export const kangdingLoveSong: Song = {
  id: "kd6q8p3w",
  title: "康定情歌",
  subtitle: "中国四川民谣 · 五声音阶",
  author: "布谷琴谱",
  tags: ["民谣", "国风"],
  difficulty: 2,
  bpm: 100,
  sheet: `
[AS] F [FS] A | S - - - | [AS] [FJ] [FS] A | A - - - |
[AS] [FJ] [KJ] [FJ] | F - - - | [KJ] [FS] [FS] A | A - - - |
K - J - | K J F - | [JF] [SA] [SA] F | A - - - |
`,
};
