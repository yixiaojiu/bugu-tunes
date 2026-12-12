import type { PublishedSong } from "@/features/sheet/notation";

/** 主旋律引子与凯尔特风笛高潮段，由钢琴版 MIDI 转换（scripts/midi-to-sheet.ts），移调至 D 小调后 0 个半音替换，高八度顶点音柔和落到 L 保持上扬走势。 */
export const fairyTailTheme: PublishedSong = {
  id: "ft8m2n5k",
  published_at: "2026-12-09T14:56:37.000Z",
  updated_at: "2026-12-09T14:56:37.000Z",
  title: "妖精的尾巴",
  subtitle: "FAIRY TAIL メインテーマ · 作曲 高梨康治",
  author: "布谷琴谱",
  tags: ["动漫", "燃曲"],
  difficulty: 2,
  bpm: 120,
  sheet: `
S - K - | K - - [JA] | F - D - | S - D - |
S - K - | L - K [JF] | J - F D | S - D - |
S [-D] F [DS] | A L K [JF] | J [-K] J [FD] | S - D - |
S [-D] F [DS] | A L K [JF] | J [-K] J [FD] | S [-D] S - |
`,
};
