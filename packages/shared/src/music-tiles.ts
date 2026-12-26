import type { ParsedSheet, SheetNote } from "./notation";

export const TILE_NAMES = ["do", "re", "mi", "fa", "so", "la", "ti", "dȯ"] as const;
export const TILE_SYMBOLS = ["1", "2", "3", "4", "5", "6", "7", "1'"] as const;
export const TILE_SAMPLE = "(15) [1234] 5 [71'] | 6 5 (31') - | 4 6 5 2 | [(35)(24)] 2 1 -";

// 根据直线通过连续地砖的录屏估算，单位为毫秒/基础格（半块砖）。
export const stepTime = { walk: 346, run: 104, sprint: 72 };
export const DEFAULT_TILE_SPAN = 12;
export type Movement = "auto" | keyof typeof stepTime;
export function tileIndex(note: SheetNote) {
  return note.degree - 1 + note.octave * 7;
}

function groupTiles(sheet: ParsedSheet) {
  const groups: { beat: number; keys: number[]; barIndex: number }[] = [];
  for (const [i, n] of sheet.notes.entries()) {
    const key = tileIndex(n);
    if (i === 0 || sheet.notes[i - 1].start !== n.start)
      groups.push({ beat: n.start, keys: [key], barIndex: n.barIndex });
    else groups[groups.length - 1].keys.push(key);
  }
  // 单音可错开一格。任一端是双音时两列均被占用，必须相隔两格。
  let density = 0;
  let denseBar = 0;
  for (let i = 1; i < groups.length; i++) {
    const a = groups[i - 1],
      b = groups[i];
    const cellsPerBeat = Math.max(a.keys.length, b.keys.length) / (b.beat - a.beat);
    if (cellsPerBeat > density) {
      density = cellsPerBeat;
      denseBar = b.barIndex + 1;
    }
  }
  return { groups, density, denseBar };
}

export function tileBpmLimit(sheet: ParsedSheet) {
  const { density, denseBar } = groupTiles(sheet);
  if (density === 0) return null;
  // 分拍的起音时间由小数累加得到，先消除浮点误差，避免把 249.99999999999912 当成 249。
  const bpm = 60000 / (density * stepTime.sprint);
  return { bpm: Math.floor(Number(bpm.toFixed(8))), bar: denseBar };
}

export function planTiles(sheet: ParsedSheet, bpm: number, movement: Movement) {
  const { groups, density } = groupTiles(sheet);
  const counts = TILE_NAMES.map(() => 0);
  const beatMs = 60000 / bpm;
  let mode: keyof typeof stepTime;
  if (movement === "auto") {
    // 优先保持原速，比较落格后的起音误差。误差相同选短路线，都放不下时用冲刺降速。
    mode = "sprint";
    let bestError = Infinity;
    for (const candidate of ["walk", "run", "sprint"] as const) {
      const step = stepTime[candidate];
      if (beatMs < density * step) continue;
      const stepsPerBeat = beatMs / step;
      let error = 0;
      for (const g of groups) {
        const offset = Math.round(g.beat * stepsPerBeat) * step - g.beat * beatMs;
        error += offset * offset;
      }
      if (error < bestError) {
        bestError = error;
        mode = candidate;
      }
    }
  } else {
    mode = movement;
  }
  const ms = stepTime[mode],
    scale = Math.max(beatMs / ms, density);
  const cells = new Map<number, number[]>(),
    bars = new Set<number>();
  const notes: (SheetNote & { originalIndex: number; tile: number })[] = [];
  let last = 0;
  for (const [i, g] of groups.entries()) {
    last = Math.round(g.beat * scale);
    cells.set(last, g.keys);
    if (i === 0 || groups[i - 1].barIndex !== g.barIndex) bars.add(last);
    for (const tile of g.keys) {
      counts[tile]++;
      const originalIndex = notes.length;
      notes.push({ ...sheet.notes[originalIndex], originalIndex, start: last, duration: 2, tile });
    }
  }
  return {
    cells,
    bars,
    notes,
    counts,
    ms,
    mode,
    bpm: 60000 / (scale * ms),
    totalBeats: Math.max(last + 2, Math.round(sheet.totalBeats * scale)),
  };
}

type Point = { step: number; x: number; y: number };
export function tilePosition(path: Point[], step: number) {
  let lo = 0,
    hi = path.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid].step <= step) lo = mid;
    else hi = mid;
  }
  const a = path[lo],
    b = path[hi];
  return {
    x: a.x + Math.sign(b.x - a.x) * (step - a.step),
    y: a.y + Math.sign(b.y - a.y) * (step - a.step),
    across: a.x === b.x,
  };
}

// 列间距六小格。转角两边仅允许居中的砖，内角两块相距一格会压住彼此。
export function layoutTiles(plan: ReturnType<typeof planTiles>, span: number | null) {
  const { cells, bars, totalBeats } = plan;
  const last = totalBeats - 1;
  const split = (i: number) =>
    cells.has(i) && (cells.get(i)!.length === 2 || cells.has(i - 1) || cells.has(i + 1));
  function clear(i: number) {
    if (split(i - 1) || split(i) || split(i + 1)) return false;
    // 只有两边都侵入内角的一小格时才相撞。距拐点两格的偏置砖也可能侵入。
    return !((cells.has(i - 1) || split(i - 2)) && (cells.has(i + 1) || split(i + 2)));
  }
  const path: Point[] = [{ x: 0, y: 0, step: 0 }];
  let start = 0,
    x = 0,
    y = 0,
    dir = -1;
  let low = 0,
    high = 0;
  while (span !== null && last - start > span + 4) {
    const target = start + Math.max(6, dir < 0 ? y + span : -y);
    let bend = last,
      cost = Infinity;
    for (let i = Math.max(start + 6, target - 6); i <= last - 10 && i <= target + cost; i++) {
      if (!clear(i) || !clear(i + 6)) continue;
      let penalty = Math.abs(i - target);
      for (let j = i; j <= i + 6; j++) {
        if (cells.has(j)) penalty += j === i || j === i + 6 ? 4 : 1;
        if (bars.has(j)) penalty -= 1;
      }
      if (penalty < cost) {
        bend = i;
        cost = penalty;
      }
    }
    if (bend === last) break;
    y += dir * (bend - start);
    low = Math.min(low, y);
    high = Math.max(high, y);
    path.push({ step: bend, x, y });
    start = bend + 6;
    x += 6;
    dir = -dir;
    path.push({ step: start, x, y });
  }
  y += dir * (last - start);
  low = Math.min(low, y);
  high = Math.max(high, y);
  path.push({ step: last, x, y });
  for (const p of path) {
    p.x += 2;
    p.y += 2 - low;
  }
  let side = 0;
  const spots = [];
  // 粗网格有四种起点。只统计居中单音，不为对齐改变落点和节奏。
  const aligned = [0, 0, 0, 0];
  for (const [step, tiles] of cells) {
    const p = tilePosition(path, step);
    side = tiles.length === 2 ? -1 : cells.has(step - 1) ? -side : cells.has(step + 1) ? -1 : 0;
    const x = p.x - 1 + (p.across ? side : 0);
    const y = p.y - 1 + (p.across ? 0 : side);
    if (side === 0) aligned[(x % 2) + 2 * (y % 2)]++;
    spots.push({ step, x, y, across: p.across, tiles });
  }
  const origin = aligned.indexOf(Math.max(...aligned));
  return {
    path,
    spots,
    cols: x + 4,
    rows: high - low + 4,
    gridX: origin % 2,
    gridY: Math.floor(origin / 2),
  };
}

/** 竖笛试转只接受原速单音路线。原生地砖的调速和投稿规则保持独立。 */
export function planRecorderTiles(sheet: ParsedSheet, bpm: number) {
  const limit = tileBpmLimit(sheet);
  if (limit && bpm > limit.bpm) return "tooDense";

  const plan = planTiles(sheet, bpm, "auto");
  // 只看落点会漏掉一早一晚的相邻音。另算间隔偏差，避免快段变成忽快忽慢。
  const beatMs = 60000 / bpm;
  let totalError = 0;
  for (const [i, note] of sheet.notes.entries()) {
    const step = plan.notes[i].start;
    if (Math.abs(step * plan.ms - note.start * beatMs) > 40) return "timing";
    if (i === 0) continue;
    const interval = (note.start - sheet.notes[i - 1].start) * beatMs;
    const placed = (step - plan.notes[i - 1].start) * plan.ms;
    const error = Math.abs(placed - interval) / interval;
    if (error > 0.35) return "timing";
    totalError += error;
  }
  if (totalError > (sheet.notes.length - 1) * 0.12) return "timing";

  const board = layoutTiles(plan, DEFAULT_TILE_SPAN);
  const occupied = new Set<number>();
  for (const { x, y } of board.spots) {
    const cell = y * board.cols + x;
    occupied.add(cell);
    occupied.add(cell + 1);
    occupied.add(cell + board.cols);
    occupied.add(cell + board.cols + 1);
  }
  if (occupied.size !== sheet.notes.length * 4) return "overlap";
  return plan;
}
