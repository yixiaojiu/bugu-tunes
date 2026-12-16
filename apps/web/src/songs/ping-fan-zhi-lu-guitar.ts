import type { PublishedSong } from "@/features/sheet/notation";

/** 朴树《平凡之路》，经典 Am → F → C → G（6-4-1-5）循环，零离调和弦，新手极易上手。 */
export const pingFanZhiLuGuitar: PublishedSong = {
  id: "g6pf3r9k",
  instrument: "guitar",
  published_at: "2026-12-16T17:14:00.000Z",
  updated_at: "2026-12-16T17:14:00.000Z",
  title: "平凡之路",
  subtitle: "朴树 · 吉他弹唱伴奏",
  author: "布谷小调",
  notes: "全程 Am → F → C → G 四个和弦循环；前 8 小节稳住四分扫弦，第 9 小节进入副歌推进节奏。",
  tags: ["民谣", "流行", "入门"],
  difficulty: 1,
  bpm: 108,
  sheet: `
K - K [KK] | F - F [FF] | A - A [AA] | J - J [JJ] |
K - K [KK] | F - F [FF] | A - A [AA] | J - [JJ] 0 |
K [KK] K [KK] | F [FF] F [FF] | A [AA] A [AA] | J [JJ] J [JJ] |
K [-K] [KK] K | F [-F] [FF] F | A [-A] [AA] A | J - K - |
`,
};
