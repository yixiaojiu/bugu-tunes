import type { PublishedSong } from "@/features/sheet/notation";

/** 周杰伦《晴天》副歌，C 大调流行扫弦节奏型（下 - 下上 - 上下上）。 */
export const qingTianGuitar: PublishedSong = {
  id: "g9qt5b8n",
  instrument: "guitar",
  published_at: "2026-12-16T17:12:00.000Z",
  updated_at: "2026-12-16T17:12:00.000Z",
  title: "晴天（副歌）",
  subtitle: "周杰伦 · 吉他扫弦伴奏",
  author: "布谷小调",
  notes: "采用「下 - 下上 - 上下上」的流行切分扫弦，136 BPM 贴合原曲律动。",
  tags: ["流行", "怀旧", "弹唱"],
  difficulty: 2,
  bpm: 136,
  sheet: `
A - [AA] - | [-A] A [AA] - | K - [KK] - | [-K] K [KK] - |
F - [FF] - | [-F] F [FF] - | J - [JJ] - | [-J] J [LL] - |
A - [AA] - | J - [JJ] - | K - [KK] - | D - [DD] - |
F - [FF] - | A - [AA] - | S - L [LL] | A - - - |
`,
};
