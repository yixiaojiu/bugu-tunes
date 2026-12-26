import { type layoutTiles, TILE_NAMES } from "@bugu-tunes/shared";

// 面板、输入键和导出图共用同一张 100 × 100 矢量底稿。
const colors = [
  ["#ffc3cc", "#cb526a"],
  ["#e5cafa", "#9260bc"],
  ["#b7d8ff", "#477ec4"],
  ["#9ae6dc", "#218c89"],
  ["#b0d9dc", "#437f8c"],
  ["#f2e6a3", "#ab8835"],
  ["#ffce71", "#c47524"],
  ["#ffaaa3", "#b63450"],
];
export function paintTile(c: CanvasRenderingContext2D, index: number) {
  const [base, ink] = colors[index];
  function slab(x: number, y: number, w: number, h: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  c.lineWidth = 3;
  c.lineJoin = "round";
  c.lineCap = "round";
  slab(2, 6, 96, 93, 7, ink);
  slab(2, 4, 96, 92, 7, base);
  slab(2, 2, 96, 90, 7, "#fffdf5");
  slab(3, 3, 94, 88, 6, base);
  slab(7, 7, 86, 80, 3, ink + "80");
  slab(9, 9, 82, 76, 2, "#fff8e8");
  slab(9, 9, 82, 76, 2, base + "5a");
  c.strokeStyle = ink;
  c.fillStyle = ink;
  c.save();
  c.translate(50, 47);
  for (let j = 0; j < 24; j++) {
    if ([3, 9, 15, 21].includes(j)) continue;
    const a = (Math.PI * j) / 12;
    c.save();
    c.rotate(a);
    const y = -34 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    c.globalAlpha = 0.75;
    c.beginPath();
    c.moveTo(-1, y);
    c.lineTo(1, y + (j % 2 ? 4 : 3));
    c.stroke();
    c.restore();
  }
  for (const x of [-31, 29]) {
    c.save();
    c.translate(x, -26);
    c.rotate(-0.25);
    c.beginPath();
    c.ellipse(-3, 3, 4, 3, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(0, 3);
    c.lineTo(0, -6);
    c.lineTo(5, -4);
    c.stroke();
    c.restore();
  }
  const corners = Array.from({ length: 10 }, (_, j) => {
    const a = ((j * 2 - 5) * Math.PI) / 10,
      r = j % 2 === 0 ? 34 : 23;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
  c.beginPath();
  c.moveTo((corners[0].x + corners[9].x) / 2, (corners[0].y + corners[9].y) / 2);
  for (let i = 0; i < 10; i++) {
    const p = corners[i],
      n = corners[(i + 1) % 10];
    c.quadraticCurveTo(p.x, p.y, (p.x + n.x) / 2, (p.y + n.y) / 2);
  }
  c.closePath();
  c.fillStyle = "#fffdf0";
  c.fill();
  c.lineWidth = 4;
  c.stroke();
  c.fillStyle = ink;
  c.font = "900 24px 'Arial Rounded MT Bold',Arial,sans-serif";
  c.textAlign = "center";
  c.fillText(index === 7 ? "do" : TILE_NAMES[index], 0, 8);
  if (index === 7) {
    c.beginPath();
    c.arc(0, -15, 3.5, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

export type Board = ReturnType<typeof layoutTiles> & { start: string; end: string };
export const gutter = 36;
export type TileSpot = { step: number; x: number; y: number; across: boolean; tiles: number[] };
export type TilePress = { step: number; side: number | null };

export function hitTile(spots: TileSpot[], x: number, y: number, size: number) {
  for (const spot of spots) {
    const u = (x - spot.x) / size,
      v = (y - spot.y) / size;
    const along = spot.across ? u : v,
      across = spot.across ? v : u;
    if (across < 0 || across >= 1 || along < 0 || along >= spot.tiles.length) continue;
    const side = spot.tiles.length === 2 && Math.abs(along - 1) < 0.2 ? null : Math.floor(along);
    return { step: spot.step, side, keys: side === null ? spot.tiles : [spot.tiles[side]] };
  }
  return null;
}

export const PLAYER_IMAGE = "/yuno/player.webp";

export function drawYuno(
  c: CanvasRenderingContext2D,
  head: HTMLImageElement,
  px: number,
  py: number,
  size: number,
  distance: number,
  vx: number,
  sprint: boolean,
) {
  const sway = Math.sin(distance * 2);
  const lean = vx * 11 + sway * 0.055;
  const bounce = Math.abs(sway) * (sprint ? 0.11 : 0.07);
  c.save();
  c.translate(px, py);
  c.beginPath();
  c.ellipse(0, 0, size * 0.2, size * 0.075, 0, 0, Math.PI * 2);
  c.fillStyle = "#4b3a554d";
  c.fill();
  c.beginPath();
  c.arc(0, 0, size * 0.068, 0, Math.PI * 2);
  c.fillStyle = "#ff8743";
  c.fill();
  c.strokeStyle = "white";
  c.lineWidth = 2;
  c.stroke();
  if (head.naturalWidth) {
    c.translate(0, -size * (0.52 + bounce));
    c.rotate(lean);
    c.drawImage(head, -size * 0.47, -size * 0.47, size * 0.94, size * 0.94);
  }
  c.restore();
}

export function drawBoard(
  c: CanvasRenderingContext2D,
  b: Board,
  size: number,
  left: number,
  top: number,
  w: number,
  h: number,
  active: number | null,
  press: TilePress | null = null,
  underfoot?: ReadonlyMap<number, number>,
) {
  const spots: TileSpot[] = [];
  const grid = size / 2,
    ox = gutter - left,
    oy = gutter - top;
  c.save();
  const background = c.createLinearGradient(0, 0, w, h);
  background.addColorStop(0, "#fff9ee");
  background.addColorStop(1, "#f4edf9");
  c.fillStyle = background;
  c.fillRect(0, 0, w, h);
  c.translate(ox, oy);
  const x0 = Math.floor(-ox / grid),
    x1 = Math.ceil((w - ox) / grid);
  const y0 = Math.floor(-oy / grid),
    y1 = Math.ceil((h - oy) / grid);
  const majorX = x0 - Math.abs((x0 - b.gridX) % 2);
  const majorY = y0 - Math.abs((y0 - b.gridY) % 2);
  for (let layer = 0; layer < 2; layer++) {
    c.beginPath();
    for (let x = majorX + layer; x <= x1; x += 2) {
      c.moveTo(x * grid, -oy);
      c.lineTo(x * grid, h - oy);
    }
    for (let y = majorY + layer; y <= y1; y += 2) {
      c.moveTo(-ox, y * grid);
      c.lineTo(w - ox, y * grid);
    }
    c.strokeStyle = layer ? "#9784ad21" : "#9784ad42";
    c.lineWidth = layer ? 1 : 1.4;
    c.stroke();
  }
  c.fillStyle = "#b39dbe88";
  for (let x = majorX; x <= x1; x += 2)
    for (let y = majorY; y <= y1; y += 2) {
      c.beginPath();
      c.arc(x * grid, y * grid, 1.7, 0, 2 * Math.PI);
      c.fill();
    }
  c.beginPath();
  for (const p of b.path) c.lineTo(p.x * grid, p.y * grid);
  c.lineWidth = 3;
  c.lineJoin = "round";
  c.lineCap = "round";
  c.strokeStyle = "#ad91ba";
  c.setLineDash([5, 6]);
  c.stroke();
  c.setLineDash([]);
  c.translate(-ox, -oy);
  for (const { x, y, tiles: ordered, step: i, across } of b.spots) {
    if (x + 4 < x0 || x > x1 || y + 4 < y0 || y > y1) continue;
    const tx = ox + x * grid,
      ty = oy + y * grid;
    c.save();
    c.translate(tx, ty);
    spots.push({ step: i, x: tx, y: ty, across, tiles: ordered });
    for (const [side, tile] of ordered.entries()) {
      const down =
        underfoot?.has(i * 2 + side) ||
        (press?.step === i && (press.side === null || press.side === side));
      c.save();
      c.translate(
        across ? side * size : 0,
        (!across ? side * size : 0) + (down ? size * 0.055 : 0),
      );
      const lit = down || (active !== null && i <= active && active < i + 2);
      if (lit) {
        c.shadowColor = "#ffa637";
        c.shadowBlur = size * 0.32;
      }
      c.scale(size / 100, size / 100);
      paintTile(c, tile);
      c.restore();
      if (lit) {
        c.beginPath();
        c.roundRect(
          (across ? side * size : 0) + 1,
          (!across ? side * size : 0) + (down ? size * 0.055 : 0) + 1,
          size - 2,
          size - 2,
          size * 0.14,
        );
        c.fillStyle = "#fff3b655";
        c.fill();
        c.lineWidth = Math.max(2, size * 0.055);
        c.strokeStyle = "#ff994d";
        c.stroke();
      }
    }
    c.restore();
  }
  for (const [i, p] of b.path.entries()) {
    const px = ox + p.x * grid,
      py = oy + p.y * grid;
    if (i === 0 || i === b.path.length - 1) {
      if (i === 0 && underfoot) continue;
      const label = i === 0 ? b.start : b.end;
      const dir = i === 0 || b.path[i - 1].y < p.y ? 1 : -1;
      const cy = py + dir * (grid + 17);
      c.font = "900 12px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const width = c.measureText(label).width + 26;
      c.fillStyle = i === 0 ? "#ffdbbc" : "#e8dcf5";
      c.beginPath();
      c.roundRect(px - width / 2, cy - 11, width, 22, 11);
      c.fill();
      c.fillStyle = "#564263";
      c.fillText(label, px, cy + 1);
    } else if (i % 2 === 1) {
      // 转向标记放在折返段外侧，不能盖住音名。
      const x = px + grid * 3,
        y = py + (p.y < b.path[i - 1].y ? -1 : 1) * (grid * 2 + 9);
      c.fillStyle = "#906fa4";
      c.fillRect(x - 9, y - 1, 11, 2);
      c.beginPath();
      c.moveTo(x + 9, y);
      c.lineTo(x + 1, y - 5);
      c.lineTo(x + 1, y + 5);
      c.fill();
    }
  }
  c.restore();
  return spots;
}
