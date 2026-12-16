import type { PublishedSong } from "@/features/sheet/notation";

/** 罗大佑《童年》，轻快田园民谣扫弦，C → Am → F → G 经典进行。 */
export const tongNianGuitar: PublishedSong = {
  id: "g2tn7v4c",
  instrument: "guitar",
  published_at: "2026-12-16T17:13:00.000Z",
  updated_at: "2026-12-16T17:13:00.000Z",
  title: "童年",
  subtitle: "罗大佑 · 吉他弹唱伴奏",
  author: "布谷小调",
  notes: "轻快活泼的校园民谣扫弦，重拍干脆利落，非常适合在营地篝火边边弹边唱。",
  tags: ["民谣", "怀旧", "弹唱"],
  difficulty: 2,
  bpm: 116,
  sheet: `
A - A [AA] | K - K [KK] | F - F [FF] | J - [JJ] J |
A - A [AA] | K - K [KK] | S - L - | A - [AA] 0 |
F [-F] [FF] F | A [-A] [AA] A | D [-D] [DD] D | K [-K] [KK] K |
F [-F] [FF] F | A [-A] [AA] A | S [SS] L [LL] | A - - - |
`,
};
