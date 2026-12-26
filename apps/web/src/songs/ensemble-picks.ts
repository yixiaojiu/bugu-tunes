import type { EnsemblePick } from "@bugu-tunes/shared";
import { dangoDaikazoku } from "./dango-daikazoku";
import { dangoDaikazokuGuitar } from "./dango-daikazoku-guitar";
import { odeToJoy } from "./ode-to-joy";
import { odeToJoyGuitar } from "./ode-to-joy-guitar";
import { twinkleStar } from "./twinkle-star";
import { twinkleStarGuitar } from "./twinkle-star-guitar";

// 每对只填一次。两边都能进入，速度以 base_id 为准，offset_beats 为 song_id 的起拍差。
export const ensemblePicks: readonly EnsemblePick[] = [
  { base_id: twinkleStar.id, song_id: twinkleStarGuitar.id },
  { base_id: odeToJoy.id, song_id: odeToJoyGuitar.id },
  { base_id: dangoDaikazoku.id, song_id: dangoDaikazokuGuitar.id },
];
