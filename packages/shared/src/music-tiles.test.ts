import { expect, it } from "vitest";
import {
  layoutTiles,
  parseSheet,
  parseSongJson,
  planRecorderTiles,
  planTiles,
  TILE_SAMPLE,
  tilePosition,
} from "./index";

it("竖笛试转保留原速、音高与休止间隔，延音不重复铺砖", () => {
  const sheet = parseSheet("A [SD] - 0 | 1", "recorder");
  const plan = planRecorderTiles(sheet, 144);
  if (typeof plan === "string") throw new Error(plan);
  expect(plan.bpm).toBeCloseTo(144);
  expect([...plan.cells]).toEqual([
    [0, [0]],
    [4, [1]],
    [6, [2]],
    [16, [0]],
  ]);
  expect(sheet.notes.map((note) => note.start)).toEqual([0, 1, 1.5, 4]);
});

it("仅在原速能摆放时试转，按音符间距判定而非固定 BPM 上限", () => {
  expect(planRecorderTiles(parseSheet("[1234]"), 278)).toBe("tooDense");
  expect(planRecorderTiles(parseSheet("1 2 3 4"), 278)).toMatchObject({ mode: "sprint" });
  expect(planRecorderTiles(parseSheet("0 1 -"), 120)).toMatchObject({
    counts: [1, 0, 0, 0, 0, 0, 0, 0],
  });
});

it("试转拒绝单次明显抢拍以及多次累积的节奏偏差", () => {
  // 等分四个音，162 BPM 下落格后部分间隔从约 93ms 变成 144ms。
  expect(planRecorderTiles(parseSheet("[1234]"), 162)).toBe("timing");
  // 每个间隔的偏差都小于 35%，但整体平均偏差超过 12%。
  expect(planRecorderTiles(parseSheet("[12] [34] [56] [71]"), 180)).toBe("timing");
});

it("分拍按音符计数，高音独立延长，休止和延长不多铺砖", () => {
  const sheet = parseSheet("0 [71'] - | 1", "music_tiles");
  expect(sheet.notes.map((n) => [n.degree, n.octave, n.duration])).toEqual([
    [7, 0, 0.5],
    [1, 1, 1.5],
    [1, 0, 1],
  ]);
  const plan = planTiles(sheet, 144, "auto");
  expect(plan.notes.map((n) => [n.start, n.tile])).toEqual([
    [4, 6],
    [6, 7],
    [12, 0],
  ]);
  expect(plan.counts).toEqual([1, 0, 0, 0, 0, 0, 1, 1]);
  for (const text of ["2'", "1''", "[1,2]", "0'", "[1']'", "[1'']"])
    expect(() => parseSheet(text, "music_tiles")).toThrow();
  for (const inst of ["recorder", "guitar"] as const)
    expect(() => parseSheet("[71']", inst)).toThrow();
});
it("自动先保留原速再比较起音误差，同样准确时选短路线", () => {
  const sheet = parseSheet("1 2 3 4", "music_tiles");
  const walk = planTiles(sheet, 87, "auto");
  expect(walk).toMatchObject({ mode: "walk", ms: 346 });
  expect([...walk.cells.keys()]).toEqual([0, 2, 4, 6]);
  expect(planTiles(sheet, 144, "auto").mode).toBe("run");
  expect(planTiles(sheet, 120, "auto").mode).toBe("sprint");
  // 64 BPM 下普通跑 9 格与冲刺 13 格都是 936 ms。
  expect(planTiles(sheet, 64, "auto").mode).toBe("run");
});

it("手动普通走保留错位单音和并排双音，过密时只降速不漏音", () => {
  const sheet = parseSheet("[1234] 5 (15) 6", "music_tiles");
  const walk = planTiles(sheet, 144, "walk");
  expect(walk.bpm).toBeCloseTo(60000 / (4 * 346));
  expect(walk.notes.map((note) => note.start)).toEqual([0, 1, 2, 3, 4, 8, 8, 12]);
  expect(walk.cells.get(8)).toEqual([0, 4]);
});

it("密集音降速不丢音，蛇形路径格格相邻且不重叠", () => {
  const plan = planTiles(parseSheet("[12345671']", "music_tiles"), 240, "auto");
  expect(plan.mode).toBe("sprint");
  expect(plan.bpm).toBeLessThan(240);
  expect(plan.notes.map((n) => n.start)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(layoutTiles(plan, null).spots.map((p) => p.x)).toEqual([0, 2, 0, 2, 0, 2, 0, 2]);
});
it("蓝图码按原顺序保存，禁止无效的码", () => {
  const song = { instrument: "music_tiles", title: "T", bpm: 120, sheet: "[L1']" };
  expect(
    parseSongJson(JSON.stringify({ ...song, blueprint_codes: [" CN-first ", "CN-two"] })),
  ).toMatchObject({ sheet: "[71']", blueprint_codes: ["CN-first", "CN-two"] });
  for (const blueprint_codes of ["a", ["a", 1], [" "], ["a b"]])
    expect(() => parseSongJson(JSON.stringify({ ...song, blueprint_codes }))).toThrow();
});

it("双音共用一格，分拍和延音同时作用于两块砖", () => {
  const sheet = parseSheet("(15) [(31')(26)] - 0", "music_tiles");
  expect(sheet.notes.map((n) => [n.start, n.duration])).toEqual([
    [0, 1],
    [0, 1],
    [1, 0.5],
    [1, 0.5],
    [1.5, 1.5],
    [1.5, 1.5],
  ]);
  expect(sheet.bars[0][1][0]).toMatchObject({ noteIndex: 2, secondNoteIndex: 3 });
  const plan = planTiles(sheet, 144, "auto");
  expect(Array.from(plan.cells)).toEqual([
    [0, [0, 4]],
    [4, [2, 7]],
    [6, [1, 5]],
  ]);
  expect(plan.totalBeats).toBe(16);
  expect(plan.bpm).toBeCloseTo(144);
  expect(plan.counts).toEqual([1, 1, 1, 0, 1, 1, 0, 1]);

  for (const bad of ["()", "(123)", "(10)", "[(12)(3-)]", "(12')", "((12))", "(15)(26)"])
    expect(() => parseSheet(bad, "music_tiles")).toThrow();
  for (const inst of ["recorder", "guitar"] as const)
    expect(() => parseSheet("(15)", inst)).toThrow();
});

it("单砖居中、双砖齐平、急音半砖交替，转弯不重叠", () => {
  const plan = planTiles(parseSheet("1 (35) [1234] 0 5", "music_tiles"), 144, "run");
  const board = layoutTiles(plan, null);
  expect(board.spots.map((p) => p.x)).toEqual([1, 0, 0, 2, 0, 2, 1]);
  expect(board.spots.map((p) => p.y)).toEqual([20, 16, 12, 11, 10, 9, 4]);
  const sample = layoutTiles(planTiles(parseSheet(TILE_SAMPLE, "music_tiles"), 144, "auto"), 12);
  const run = sample.spots.slice(1, 6);
  expect(run.map(({ x, y }) => [x, run[0].y - y])).toEqual([
    [0, 0],
    [2, 1],
    [0, 2],
    [2, 3],
    [0, 4],
  ]);
  for (const text of [
    TILE_SAMPLE,
    "[1234] 5 (13) 0 1 2 0 4",
    "[1234567] (15) 6 [45]",
    "1 2 3 4 5 6 7 0",
  ]) {
    for (const bpm of [96, 144, 200, 320]) {
      const p = planTiles(parseSheet(Array(6).fill(text).join(" | "), "music_tiles"), bpm, "auto");
      for (const span of [8, 18, 32, null]) {
        const b = layoutTiles(p, span);
        const used = new Set<string>();
        for (const spot of b.spots) {
          for (let x = spot.x; x < spot.x + (spot.across ? spot.tiles.length * 2 : 2); x++) {
            for (let y = spot.y; y < spot.y + (!spot.across ? spot.tiles.length * 2 : 2); y++) {
              used.add([x, y].join(","));
            }
          }
        }
        expect(used.size).toBe(4 * p.notes.length);
        const end = tilePosition(b.path, p.totalBeats - 1);
        expect(end).toMatchObject({ x: b.path.at(-1)!.x, y: b.path.at(-1)!.y });
      }
    }
  }
});
