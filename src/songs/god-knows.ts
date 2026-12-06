import type { Song } from "@/features/sheet/notation";

/** 副歌段，由钢琴版 MIDI 右手轨转换（scripts/midi-to-sheet.ts），2 个音折叠了八度；切分音很多。 */
export const godKnows: Song = {
  id: "eyhmv83r",
  title: "God knows...",
  subtitle: "《凉宫春日的忧郁》· 作曲 神前暁",
  author: "布谷琴谱",
  tags: ["动漫", "改编版"],
  difficulty: 3,
  bpm: 150,
  sheet: `
D A [SD] [-D] | [DS] [SA] [SD] [-D] |
[DS] [SA] [SD] [-J] | [-D] [JJ] [-D] [JK] |
[-D] [-S] [-D] [SA] | K [-D] - [-D] |
S D J D | S - [-A] [SD] |
- A [SD] [-D] | [DS] [SA] [SD] [-D] |
[DS] [SA] [SD] [-J] | [-D] [JJ] [-D] [JK] |
[-D] [-S] [-D] [SA] | K [-D] - [-D] |
S D J D | S [-A] - - |
`,
};
