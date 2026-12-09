import type { Song } from "@/features/sheet/notation";
import { butterfly } from "@/songs/butterfly";
import { cruelAngelThesis } from "@/songs/cruel-angel-thesis";
import { dangoDaikazoku } from "@/songs/dango-daikazoku";
import { duskPath } from "@/songs/dusk-path";
import { fairyTailTheme } from "@/songs/fairy-tail-theme";
import { frogSong } from "@/songs/frog-song";
import { genshinMainTheme } from "@/songs/genshin-main-theme";
import { gurenNoYumiya } from "@/songs/guren-no-yumiya";
import { jingleBells } from "@/songs/jingle-bells";
import { kangdingLoveSong } from "@/songs/kangding-love-song";
import { maryLamb } from "@/songs/mary-lamb";
import { odeToJoy } from "@/songs/ode-to-joy";
import { ohSusanna } from "@/songs/oh-susanna";
import { onlyMyRailgun } from "@/songs/only-my-railgun";
import { sparkle } from "@/songs/sparkle";
import { summerFestival } from "@/songs/summer-festival";
import { twinkleStar } from "@/songs/twinkle-star";

/** 曲库展示顺序：小星星入门，热门动漫与游戏曲靠前，其余由易到难。 */
export const songList: Song[] = [
  twinkleStar,
  dangoDaikazoku,
  genshinMainTheme,
  sparkle,
  fairyTailTheme,
  cruelAngelThesis,
  onlyMyRailgun,
  gurenNoYumiya,
  odeToJoy,
  jingleBells,
  frogSong,
  maryLamb,
  kangdingLoveSong,
  ohSusanna,
  butterfly,
  summerFestival,
  duskPath,
];
