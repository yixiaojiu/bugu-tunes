import type { PublishedSong } from "@/features/sheet/notation";

/** 与站内竖笛谱《团子大家族》（120 BPM、32 小节）严格对齐的吉他合奏伴奏版。 */
export const dangoDaikazokuGuitar: PublishedSong = {
  id: "g3dg9f2m",
  instrument: "guitar",
  published_at: "2026-12-16T17:10:00.000Z",
  updated_at: "2026-12-26T10:23:30.000Z",
  title: "团子大家族（吉他伴奏）",
  subtitle: "だんご大家族 · 《CLANNAD》· 竖笛合奏伴奏",
  author: "布谷小调",
  notes: "与站内竖笛谱《团子大家族》保持相同的 120 BPM 与 32 小节结构，可与好友在游戏里双人合奏。",
  tags: ["动漫", "治愈", "伴奏"],
  difficulty: 2,
  bpm: 120,
  sheet: `
F - F - | A - A - | S - S - | F - F - |
F - F - | A - A - | S - A - | F - - - |
S - S [SS] | F - A - | S - S [SS] | F - - 0 |
S - S [SS] | F - A - | J - J [JJ] | A - [AA] - |
F - J - | K - A - | F - J - | K - [KK] - |
F - J - | K - D - | S - A - | F - [FF] - |
F - J [JJ] | K - A [AA] | F - J [JJ] | K - [KK] - |
F - J [JJ] | K - D [DD] | S - A - | F - - - |
`,
};
