import type { Song } from "@/features/sheet/notation";
import { butterfly } from "@/songs/butterfly";
import { cruelAngelThesis } from "@/songs/cruel-angel-thesis";
import { duskPath } from "@/songs/dusk-path";
import { frogSong } from "@/songs/frog-song";
import { godKnows } from "@/songs/god-knows";
import { maryLamb } from "@/songs/mary-lamb";
import { onlyMyRailgun } from "@/songs/only-my-railgun";
import { renaiCirculation } from "@/songs/renai-circulation";
import { summerFestival } from "@/songs/summer-festival";
import { twinkleStar } from "@/songs/twinkle-star";

/** 曲库展示顺序：由易到难。 */
export const songList: Song[] = [
  twinkleStar,
  frogSong,
  maryLamb,
  butterfly,
  summerFestival,
  duskPath,
  renaiCirculation,
  cruelAngelThesis,
  onlyMyRailgun,
  godKnows,
];
