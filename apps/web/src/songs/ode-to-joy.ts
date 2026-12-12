import type { PublishedSong } from "@/features/sheet/notation";

/** 贝多芬第九交响曲经典主题，C 大调仅用 5 个音（do–sol），适合零基础入门。 */
export const odeToJoy: PublishedSong = {
  id: "0d3j9y4b",
  published_at: "2026-12-09T14:56:37.000Z",
  updated_at: "2026-12-09T14:56:37.000Z",
  title: "欢乐颂",
  subtitle: "Ode to Joy · 贝多芬",
  author: "布谷琴谱",
  tags: ["古典", "入门"],
  difficulty: 1,
  bpm: 108,
  sheet: `
D D F J | J F D S | A A S D | D [-S] S - |
D D F J | J F D S | A A S D | S [-A] A - |
`,
};
