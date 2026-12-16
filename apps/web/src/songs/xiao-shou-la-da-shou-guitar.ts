import type { PublishedSong } from "@/features/sheet/notation";

/** 梁静茹《小手拉大手》（原曲：辻亚弥乃《風になる》），C 大调卡农进行，完整覆盖吉他 7 个和弦。 */
export const xiaoShouLaDaShouGuitar: PublishedSong = {
  id: "g4xh8m2p",
  instrument: "guitar",
  published_at: "2026-12-16T17:15:00.000Z",
  updated_at: "2026-12-16T17:15:00.000Z",
  title: "小手拉大手",
  subtitle: "風になる · 吉他扫弦伴奏",
  author: "布谷小调",
  notes: "完整用到 C–G7 全部七个和弦；按「下 - 下上 - 上下上」的轻快切分律动弹唱最有感觉。",
  tags: ["流行", "清新", "弹唱"],
  difficulty: 2,
  bpm: 112,
  sheet: `
A - A [AA] | J - J [JJ] | K - K [KK] | D - D [DD] |
F - F [FF] | A - A [AA] | S - S [SS] | L - [LL] 0 |
A [-A] [AA] A | J [-J] [JJ] J | K [-K] [KK] K | D [-D] [DD] D |
F [-F] [FF] F | A [-A] [AA] A | S [SS] L [LL] | A - - - |
`,
};
