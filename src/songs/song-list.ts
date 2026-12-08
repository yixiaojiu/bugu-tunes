import type { Song } from "@/features/sheet/notation";
import { butterfly } from "@/songs/butterfly";
import { cruelAngelThesis } from "@/songs/cruel-angel-thesis";
import { dangoDaikazoku } from "@/songs/dango-daikazoku";
import { duskPath } from "@/songs/dusk-path";
import { frogSong } from "@/songs/frog-song";
import { genshinMainTheme } from "@/songs/genshin-main-theme";
import { maryLamb } from "@/songs/mary-lamb";
import { onlyMyRailgun } from "@/songs/only-my-railgun";
import { summerFestival } from "@/songs/summer-festival";
import { twinkleStar } from "@/songs/twinkle-star";

/** 曲库展示顺序：小星星入门，热门动漫与游戏曲靠前，其余由易到难。 */
export const songList: Song[] = [
  twinkleStar,
  dangoDaikazoku,
  genshinMainTheme,
  cruelAngelThesis,
  onlyMyRailgun,
  frogSong,
  maryLamb,
  butterfly,
  summerFestival,
  duskPath,
];
