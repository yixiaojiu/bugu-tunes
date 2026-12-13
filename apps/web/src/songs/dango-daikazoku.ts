import type { PublishedSong } from "@/features/sheet/notation";

export const dangoOpening = `
[SA] F F J | J K F A |
[SA] F F J | J K F - |
[SA] F F J | J K F A |
[SA] F F J | F - - - |
`.trim();

/** 保留原来的八小节，接入 DFG3 钢琴谱的第 13–36 小节（https://ichigos.com/sheets/216），按人声分句。 */
export const dangoDaikazoku: PublishedSong = {
  id: "d4ng0fam",
  published_at: "2026-12-06T13:31:59.000Z",
  updated_at: "2026-12-13T06:26:18.000Z",
  title: "团子大家族",
  subtitle: "だんご大家族 · 《CLANNAD》· 作曲 麻枝准",
  author: "布谷小调",
  tags: ["动漫", "治愈"],
  difficulty: 2,
  bpm: 120,
  sheet: `
${dangoOpening}
[LK] [FS] [-F] [JS] | F A S F |
[LK] [FS] [-F] [JS] | F - - 0 |
[LK] [FS] [-F] [JS] | F A S F |
D [-J] S [-S] | [DS] [DS] [AS] [FJ] |
J [FS] [-F] [JK] | [LJ] K [FA] [FJ] |
J [FS] [-J] [FL] | K - [AS] [FJ] |
J [FS] [-F] [JK] | [LJ] K F D |
S [-S] D [FD] | [-F] - [AS] [FJ] |
J [FS] [-F] [JK] | [LJ] K [FA] [FJ] |
J [FS] [-J] [FL] | K - [AS] [FJ] |
J [FS] [-F] [JK] | [LJ] K F D |
S - D [FD] | [-F] - - - |
`,
};
