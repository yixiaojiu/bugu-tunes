import type { Song } from "@/features/sheet/notation";

/** 副歌段，由钢琴版 MIDI 转换（scripts/midi-to-sheet.ts），去掉了开头的钢琴过渡音，以两拍弱起开始。 */
export const cruelAngelThesis: Song = {
  id: "f22cu8sd",
  title: "残酷天使的行动纲领",
  subtitle: "残酷な天使のテーゼ · 《新世纪福音战士》· 作曲 佐藤英敏",
  author: "布谷琴谱",
  tags: ["动漫", "改编版"],
  difficulty: 3,
  bpm: 126,
  sheet: `
K A | S [AS] [SS] [JF] |
[DS] D D J | K [SA] [LL] [KL] |
[SA] A K A | S [AS] [SS] [JF] |
[DS] D D J | K [SA] [JJ] [DJ] |
J K K A | S [AS] [SS] [JF] |
[DS] D D J | K [SA] [JJ] [DJ] |
J K - - |
`,
};
