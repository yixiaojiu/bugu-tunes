import { layoutTiles, parseSheet, planTiles } from "@bugu-tunes/shared";
import { expect, it } from "vitest";
import { tilesUnderfoot, velocity } from "./movement";

it("摇杆轻推走、推满跑、按下冲刺，斜向不加速", () => {
  expect(velocity(0.05, 0, true)).toEqual({ x: 0, y: 0 });
  expect(velocity(0.04, -0.5, false)).toEqual({ x: 0, y: -1 / 346 });
  expect(velocity(1, 0, false).x).toBeCloseTo(1 / 104, 8);
  const diagonal = velocity(1, 1, true);
  expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1 / 72, 8);
});

it("双音沿中缝同时响，走偏只踩一侧，横向转弯同样判定", () => {
  const pair = { step: 0, x: 0, y: 0, across: true, tiles: [0, 4] };
  expect([...tilesUnderfoot([pair], 2, 1).values()]).toEqual([0, 4]);
  expect([...tilesUnderfoot([pair], 1, 1).values()]).toEqual([0]);
  expect([...tilesUnderfoot([pair], 3, 1).values()]).toEqual([4]);
  expect(tilesUnderfoot([pair], 5, 1).size).toBe(0);
  expect([...tilesUnderfoot([{ ...pair, across: false }], 1, 2).values()]).toEqual([0, 4]);
});

it("沿半砖错位中线走，连续同音也按不同的砖重新起音", () => {
  const { spots, path } = layoutTiles(
    planTiles(parseSheet("[1123] 4", "music_tiles"), 144, "run"),
    null,
  );
  const at = (step: number) => tilesUnderfoot(spots, path[0].x, path[0].y - step);
  expect(at(-1.5).size).toBe(0);
  expect([...at(-0.5)]).toEqual([[0, 0]]);
  expect([...at(0.5)]).toEqual([
    [0, 0],
    [2, 0],
  ]);
  expect([...at(1.5)]).toEqual([
    [2, 0],
    [4, 1],
  ]);
  expect(at(5.5).size).toBe(0);
});
