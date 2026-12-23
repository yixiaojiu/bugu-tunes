import { stepTime } from "@bugu-tunes/shared";
import type { TileSpot } from "./tile-art";

// 世界坐标用半砖作单位，摇杆的长度决定档位，斜走与直走等速。
export function velocity(x: number, y: number, sprint: boolean) {
  const length = Math.hypot(x, y);
  if (length < 0.14) return { x: 0, y: 0 };
  const ms = sprint ? stepTime.sprint : length < 0.65 ? stepTime.walk : stepTime.run;
  // 直推摇杆时允许轻微偏斜，方便沿砖缝走直线。
  if (Math.abs(x) < length * 0.15) x = 0;
  if (Math.abs(y) < length * 0.15) y = 0;
  const divisor = Math.hypot(x, y) * ms;
  return { x: x / divisor, y: y / divisor };
}

export function tilesUnderfoot(spots: TileSpot[], x: number, y: number) {
  const hits = new Map<number, number>();
  for (const spot of spots) {
    const along = spot.across ? y - spot.y : x - spot.x;
    if (along < 0 || along >= 2) continue;
    // 只在路线横向留脚掌宽度，错位砖可以先后踩住，前后紧贴的砖不会提前响。
    const across = spot.across ? x - spot.x : y - spot.y;
    for (const [side, note] of spot.tiles.entries()) {
      if (Math.abs(across - (2 * side + 1)) < 1.4) hits.set(spot.step * 2 + side, note);
    }
  }
  return hits;
}
