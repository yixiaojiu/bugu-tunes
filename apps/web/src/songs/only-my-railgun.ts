import type { PublishedSong } from "@/features/sheet/notation";

/** 副歌段，由钢琴版 MIDI 转换（scripts/midi-to-sheet.ts），2 个音换成相邻白键、2 个音折叠了八度。 */
export const onlyMyRailgun: PublishedSong = {
  id: "2vnohr29",
  published_at: "2026-12-06T12:26:08.000Z",
  updated_at: "2026-12-06T12:26:08.000Z",
  title: "only my railgun",
  subtitle: "《某科学的超电磁炮》· 作曲 八木沼悟志",
  author: "布谷琴谱",
  tags: ["动漫", "改编版"],
  difficulty: 3,
  bpm: 142,
  sheet: `
[AS] [SA] [AS] [SA] | [AS] [SS] [SD] [FJ] |
D A K J | J [JK] [-F] [DA] |
[AS] [SA] [AS] [SA] | [AS] [SS] [SD] [FJ] |
S 0 [SD] [FJ] | D [AK] [-F] [DA] |
[AS] [SA] [AS] [SA] | [AS] [SS] [SD] [FJ] |
D A K J | J [JK] [-F] [DA] |
[AS] [SA] [AS] [SA] | [AS] [SS] [SD] [FJ] |
S 0 [SD] [FJ] | D A K A |
`,
};
