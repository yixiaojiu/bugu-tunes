import type { Song } from "@/features/sheet/notation";

/** 原创：只用 do re mi sol la 五个音（日本「ヨナ抜き」五声音阶），带祭典的轻快感。 */
export const summerFestival: Song = {
  id: "d94l7zjg",
  title: "夏祭之夜",
  subtitle: "原创 · 日式五声音阶",
  author: "布谷琴谱",
  tags: ["原创", "和风"],
  difficulty: 2,
  bpm: 92,
  sheet: `
J K J D | S D J - |
K J D S | A S D - |
J [JK] J D | S [SD] S A |
S D S [AS] | A - - - |
D J K - | K J D - |
S D J K | J - - - |
J [JK] J D | S [SD] S A |
S D J S | A - - - |
`,
};
