import type { Song } from "@/features/sheet/notation";

/** 原创：只用 do mi fa la ti 五个音（日本「都节」音阶），以 mi 收尾，偏温柔怀旧。 */
export const duskPath: Song = {
  id: "cayy6cr9",
  title: "黄昏田埂",
  subtitle: "原创 · 日式都节音阶",
  author: "布谷琴谱",
  tags: ["原创", "和风", "抒情"],
  difficulty: 2,
  bpm: 72,
  sheet: `
K K L - | K F D - |
D F K L | K - - - |
L K F D | F D A - |
A D F D | D - - - |
K L K F | D F K - |
L K F K | D - - - |
A D F K | L - K - |
F D A [DF] | D - - - |
`,
};
