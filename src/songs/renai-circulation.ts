import type { Song } from "@/features/sheet/notation";

/** 副歌段，由八音盒版 MIDI 转换（scripts/midi-to-sheet.ts），5 个音折叠了八度。 */
export const renaiCirculation: Song = {
  id: "0f67z0ed",
  title: "恋爱循环",
  subtitle: "恋愛サーキュレーション · 《化物语》· 作曲 神前暁",
  author: "布谷琴谱",
  tags: ["动漫", "改编版"],
  difficulty: 2,
  bpm: 80,
  sheet: `
[DF] [DF] J [DF] | [DF] J [JF] [DF] |
D [AK] D [AS] | A [AK] D - |
[DF] [DF] J [DF] | [DF] J [JF] [DF] |
D [AK] D [AS] | A [AK] D - |
[DF] [DF] J [DF] | [DF] J [JF] [DF] |
D [AK] D [AS] | A [AD] A - |
`,
};
