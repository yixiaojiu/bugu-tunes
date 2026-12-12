import type { PublishedSong } from "@/features/sheet/notation";

/** 玩家 hymn 通过 GitHub Issue #39 投稿。 */
export const lostWoods: PublishedSong = {
  id: "l7w4s9d2",
  published_at: "2026-12-11T17:01:01.000Z",
  updated_at: "2026-12-11T17:01:01.000Z",
  title: "迷失森林 (Saria's Song)",
  subtitle: "Lost Woods / Saria's Song · 《塞尔达传说：时之笛》 · 近藤浩治",
  author: "hymn",
  author_url: "https://github.com/hymn-him",
  notes:
    "截取经典陶笛主旋律循环；原调F利底亚调式（4-6-7特征音程），移至C大调白键直接还原（F-K-L），仅第2-3小节高音3、2做了单八度折返处理",
  tags: ["游戏BGM", "欢快", "经典"],
  difficulty: 3,
  bpm: 140,
  sheet: `
[FK] L - [FK] | L - [FK] [LD] | S - [LA] [LJ] | D - - [SD] |
[JD] - - - | [FK] L - [FK] | L - [FK] [LD] | S - [LA] [DJ] |
K - - - |
`,
};
