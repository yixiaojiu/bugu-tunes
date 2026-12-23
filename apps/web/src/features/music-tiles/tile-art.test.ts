import { expect, it } from "vitest";
import { hitTile } from "./tile-art";

it("两块砖各自出声，中缝双响，转向后按画面坐标判断", () => {
  const spots = [
    { x: 10, y: 10, step: 1, across: false, tiles: [2, 7] },
    { x: 60, y: 60, step: 2, across: true, tiles: [5, 1] },
  ];
  expect(hitTile(spots, 25, 28, 40)?.keys).toEqual([2]);
  expect(hitTile(spots, 25, 49, 40)?.keys).toEqual([2, 7]);
  expect(hitTile(spots, 25, 75, 40)?.keys).toEqual([7]);
  expect(hitTile(spots, 101, 76, 40)?.keys).toEqual([5, 1]);
  expect(hitTile(spots, 124, 76, 40)?.keys).toEqual([1]);
  expect(hitTile(spots, 75, 26, 40)).toBeNull();
});
