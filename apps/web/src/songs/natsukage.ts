import type { PublishedSong } from "@/features/sheet/notation";

/** 参考メンチ的《夏影》MIDI（https://menti.sakura.ne.jp/music/game.html），取颤音琴引子和钢琴主题，高音 do 收到 ti。 */
export const natsukage: PublishedSong = {
  id: "2twyadrq",
  published_at: "2026-12-13T06:26:18.000Z",
  updated_at: "2026-12-13T06:26:18.000Z",
  title: "夏影",
  subtitle: "夏影 -summer lights- · 《AIR》· 作曲 麻枝准",
  author: "布谷琴谱",
  notes: "前四小节是重复的颤音琴动机。想直接练钢琴主题，可以从第 5 小节开始。",
  tags: ["游戏BGM", "Key社", "治愈"],
  difficulty: 2,
  bpm: 152,
  sheet: `
F J [KJ] S | F J [KJ] S |
F J [KJ] S | F J [KJ] S |
F - [AF] J | K - L [-J] |
J - K [-F] | J - K - |
F - [AF] J | K - L [-J] |
J - [KJ] - | K - [KJ] - |
F - [-A] S | A - [KJ] - |
F - [FA] S | A - [KJ] - |
J - [JF] - | D - [SD] A |
S - - [-A] | S - - - |
`,
};
