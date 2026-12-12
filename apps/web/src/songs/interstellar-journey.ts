import type { PublishedSong } from "@/features/sheet/notation";

/** 玩家 Suila（@Follow0216）通过 GitHub Issue #54 投稿。 */
export const interstellarJourney: PublishedSong = {
  id: "x7j4l9x2",
  published_at: "2026-12-12T17:19:00.000Z",
  updated_at: "2026-12-12T17:19:00.000Z",
  instrument: "recorder",
  title: "星间旅行",
  subtitle: "Interstellar Journey · 《崩坏：星穹铁道》公测主题曲 · 茶理理 / HOYO-MiX",
  author: "Suila",
  author_url: "https://github.com/Follow0216",
  notes:
    "副歌选段，共16小节。第1小节的第2拍先延半拍，再快速吹S、D。第6、14小节的三个K需要分开吐音。建议先以0.5倍速练习。",
  tags: ["游戏", "星穹铁道", "副歌"],
  difficulty: 3,
  bpm: 140,
  sheet: `
S [--SD] [F--J] [-D] | [AK] K F - | S [--SD] [F--J] [-A] | K - - - |
S [--SD] [F--J] [-D] | [AK] K K [JF] | F S [FS] S | K - - - |
S [--SD] [F--J] [-D] | [AK] K F [-A] | S [--SD] [F--J] [-A] | K - - - |
S [--SD] [F--J] [-D] | [AK] K K [JF] | [F-SS] - 0 D | [D-SS] - - - |
`,
};
