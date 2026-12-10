import type { Song } from "@/features/sheet/notation";

/** 开头的经典段落（だんご だんご…大家族 两遍），由单旋律 MIDI 转换（scripts/midi-to-sheet.ts），原调 F 大调即落在白键上，无需移调或折叠八度。 */
export const dangoDaikazoku: Song = {
  id: "d4ng0fam",
  title: "团子大家族",
  subtitle: "だんご大家族 · 《CLANNAD》· 作曲 麻枝准",
  author: "布谷琴谱",
  tags: ["动漫", "治愈"],
  difficulty: 2,
  bpm: 120,
  sheet: `
[SA] F F J | J K F A |
[SA] F F J | J K F - |
[SA] F F J | J K F A |
[SA] F F J | F - - - |
`,
};
