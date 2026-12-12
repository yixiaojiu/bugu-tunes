import type { PublishedSong } from "@/features/sheet/notation";

/** 玩家米糕MGGGG 投稿的完整版（前奏 + 主歌 + 副歌 + 间奏，以 278 BPM 单拍展开八分音符）。 */
export const senbonzakuraFull: PublishedSong = {
  id: "m4g9s2k7",
  published_at: "2026-12-10T15:12:32.000Z",
  updated_at: "2026-12-10T15:12:32.000Z",
  title: "千本樱（完整版）",
  subtitle: "千本桜 · 初音未来 · 作曲 黒うさP",
  author: "米糕MGGGG",
  author_url: "https://bili2233.cn/WK1d3gw",
  notes: "含前奏、主歌、副歌与间奏完整版，采用 278 BPM 展开写法，建议用选小节和慢速分段练习",
  tags: ["动漫", "VOCALOID", "完整"],
  difficulty: 3,
  bpm: 278,
  sheet: `
| S S A S S A S S A S - F - | S S A S S A S - F - J - K - |
| J K S A S A J K S A S A | J K S A S A F - D F D S A
| J K S A S A J K S A S A | J K S A S A D F - F - D F D S A |
J K S A S A J K S A S A | J K S A S A F - D F D S A | | S A S F S F J F J K S - S - A - S - |
| S - S A S F F J    S - S A S A A - |
| S - S A S F F J - K - J - F - S - |
| S - S A S F F J - S - S A S A A - |
| S - S A S F F J  K - J K J K J - F S |
| F - D S A - A A A |
| J D F D A S - F D S - A A - A A |
| S S - S F - J - D - |
| S F J J - K K - K - K J F K - |
| S F J J K K - K K J F F - |
| S F J J K K - K K J F K - |
| S F L K J F - J K D A S - |
| J K S A S A J K S A S A | J K S A S A F - D F D S A |
| J K S A S A J K S A S A | J K S A S A D F - F - D F D S A |
J K S A S A J K S A S A | J K S A S A F - D F D S A |
| S A S F S F J F J K S - S - A - S - |
`,
};
