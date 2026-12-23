import { stepTime, tilePosition } from "@bugu-tunes/shared";
import {
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { playTone, prepareAudio, startTileTone } from "@/features/sheet/audio";
import { NOTE_KEYS } from "@/features/sheet/notation";
import {
  type Board,
  drawBoard,
  drawYuno,
  gutter,
  hitTile,
  PLAYER_IMAGE,
  paintTile,
  type TilePress,
  type TileSpot,
} from "./tile-art";

export async function soundTiles(keys: number[]) {
  const ctx = await prepareAudio();
  const time = ctx.currentTime;
  for (const index of keys)
    playTone(ctx, NOTE_KEYS[index % 7].key, time, 0.45, "music_tiles", Math.floor(index / 7));
}

export function TileFace({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext("2d")!;
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, 100, 100);
    paintTile(c, index);
  }, [index]);
  return <canvas ref={ref} width="200" height="200" className="w-full" />;
}

// 长谱只绘制视口内的格子，点击也沿用本次绘制的坐标。
export function TileLayout({
  board,
  onFrame,
  stepMs,
  fullscreen,
  rotated,
}: {
  board: Board;
  onFrame: RefObject<((beat: number | null) => void) | null>;
  stepMs: number;
  fullscreen: boolean;
  rotated: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sprite = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLImageElement>(null);
  const position = useRef<number | null>(null);
  const spots = useRef<TileSpot[]>([]);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const tap = useRef<{ x: number; y: number } | null>(null);
  const [press, setPress] = useState<TilePress | null>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const anchor = useRef<{ x: number; y: number; u: number; v: number } | null>(null);
  const columns = board.cols / 2,
    rows = board.rows / 2;
  const [maxH, setMaxH] = useState(0);
  const size =
    Math.max(
      26,
      Math.min(74, (width - 2 * gutter) / Math.min(columns, 14), (maxH - 2 * gutter) / rows),
    ) * zoom;
  const previous = useRef<{ board: Board; fullscreen: boolean; width: number } | null>(null);
  const height = rows * size + 2 * gutter,
    extent = columns * size + 2 * gutter;
  const held = useRef<{ release?: () => void } | null>(null);
  const release = useCallback(() => {
    tap.current = null;
    if (!held.current) return;
    held.current.release?.();
    held.current = null;
    setPress(null);
  }, []);
  async function hold(hit: TilePress & { keys: number[] }) {
    const session: { release?: () => void } = {};
    held.current = session;
    setPress(hit);
    const ctx = await prepareAudio();
    if (held.current !== session) return;
    const time = ctx.currentTime;
    const voices = hit.keys.map((index) =>
      startTileTone(ctx, NOTE_KEYS[index % 7].key, Math.floor(index / 7), time),
    );
    session.release = () => {
      const end = Math.max(time + 0.06, ctx.currentTime);
      for (const voice of voices) voice.release(end);
    };
  }
  useEffect(() => {
    const points = pointers.current;
    function cancel() {
      points.clear();
      release();
    }
    window.addEventListener("blur", cancel);
    window.addEventListener("pagehide", cancel);
    document.addEventListener("visibilitychange", cancel);
    return () => {
      window.removeEventListener("blur", cancel);
      window.removeEventListener("pagehide", cancel);
      document.removeEventListener("visibilitychange", cancel);
      cancel();
    };
  }, [release]);
  function finish(e: PointerEvent) {
    if (pointers.current.delete(e.pointerId)) release();
  }
  useLayoutEffect(() => {
    const box = viewport.current!,
      paper = canvas.current!,
      player = sprite.current!;
    const avatar = Math.min(66, Math.max(36, size));
    const side = Math.ceil(avatar * 1.5);
    const ctx = player.getContext("2d")!;
    let active: number | null = null;
    function render() {
      const { clientWidth: w, clientHeight: h } = box;
      setWidth(w);
      setMaxH(fullscreen ? h : window.innerHeight * 0.56);
      const dpr = window.devicePixelRatio;
      if (player.width !== Math.round(side * dpr)) {
        player.width = player.height = Math.round(side * dpr);
        player.style.width = player.style.height = `${side}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingQuality = "high";
      }
      if (paper.width !== Math.round(w * dpr) || paper.height !== Math.round(h * dpr)) {
        paper.width = Math.round(w * dpr);
        paper.height = Math.round(h * dpr);
        paper.style.width = w + "px";
        paper.style.height = h + "px";
      }
      const c = paper.getContext("2d")!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      spots.current = drawBoard(
        c,
        board,
        size,
        box.scrollLeft - Math.max(0, (w - extent) / 2),
        box.scrollTop - Math.max(0, (h - height) / 2),
        w,
        h,
        active,
        press,
      );
    }
    const focus = anchor.current;
    if (
      (previous.current?.board !== board ||
        previous.current.fullscreen !== fullscreen ||
        previous.current.width !== width) &&
      width > 0 &&
      maxH > 0
    ) {
      previous.current = { board, fullscreen, width };
      box.scrollTop = (board.path[0].y * size) / 2 + gutter - box.clientHeight + size / 2 + 32;
      box.scrollLeft = 0;
    }
    if (focus) {
      box.scrollLeft = focus.u * size + gutter - focus.x;
      box.scrollTop = focus.v * size + gutter - focus.y;
      anchor.current = null;
    }
    // 头像单独绘制。只有换格或滚动时才重绘整张摆放图。
    const end = board.path[board.path.length - 1].step;
    function follow(beat: number | null) {
      position.current = beat;
      player.hidden = beat === null;
      if (beat === null) {
        active = null;
        render();
        return;
      }
      // 路径标记的是砖心。每块砖占两格，脚尖碰到前沿时就要起音。
      const step = Math.min(beat - 1, end);
      const { x, y, across } = tilePosition(board.path, step);
      const w = box.clientWidth,
        h = box.clientHeight;
      const px = (x * size) / 2 + gutter + Math.max(0, (w - extent) / 2);
      const py = (y * size) / 2 + gutter + Math.max(0, (h - height) / 2);
      if (extent > w) box.scrollLeft = px - w / 2;
      if (height > h) box.scrollTop = py - h / 2;
      if (active !== Math.floor(beat)) {
        active = Math.floor(beat);
        render();
      }
      player.style.transform = `translate(${px - side / 2}px, ${py - side * 0.8}px)`;
      ctx.clearRect(0, 0, side, side);
      drawYuno(
        ctx,
        head.current!,
        side / 2,
        side * 0.8,
        avatar,
        step === end ? 0 : beat,
        across || step === end ? 0 : 1 / stepMs,
        stepMs === stepTime.sprint,
      );
    }
    render();
    if (position.current !== null) follow(position.current);
    onFrame.current = follow;
    const observer = new ResizeObserver(render);
    observer.observe(box);
    box.addEventListener("scroll", render);
    return () => {
      onFrame.current = null;
      observer.disconnect();
      box.removeEventListener("scroll", render);
    };
  }, [board, onFrame, stepMs, size, press, height, extent, fullscreen, width, maxH]);

  function local(e: PointerEvent | WheelEvent) {
    const r = canvas.current!.getBoundingClientRect();
    return rotated
      ? { x: e.clientY - r.top, y: r.right - e.clientX }
      : { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function magnify(x: number, y: number, ratio: number) {
    const box = viewport.current!;
    const next = Math.min(3, Math.max(0.6, zoom * ratio));
    if (next === zoom) return;
    anchor.current = {
      x,
      y,
      u: (x + box.scrollLeft - Math.max(0, (box.clientWidth - extent) / 2) - gutter) / size,
      v: (y + box.scrollTop - Math.max(0, (box.clientHeight - height) / 2) - gutter) / size,
    };
    setZoom(next);
  }
  useEffect(() => {
    const box = viewport.current!;
    function wheel(e: WheelEvent) {
      if (!fullscreen && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const { x, y } = local(e);
      release();
      magnify(x, y, Math.exp(-e.deltaY * 0.002));
    }
    box.addEventListener("wheel", wheel, { passive: false });
    return () => box.removeEventListener("wheel", wheel);
  });
  function move(e: PointerEvent) {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    const point = local(e);
    const { x, y } = point;
    if (tap.current && Math.hypot(x - tap.current.x, y - tap.current.y) < 6) return;
    release();
    pointers.current.set(e.pointerId, point);
    const other = Array.from(pointers.current.values()).find((p) => p !== point);
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      if (before > 0)
        magnify(
          (x + other.x) / 2,
          (y + other.y) / 2,
          Math.hypot(x - other.x, y - other.y) / before,
        );
    } else {
      viewport.current!.scrollBy(last.x - x, last.y - y);
    }
  }
  return (
    <div
      ref={viewport}
      className={
        "min-h-0 overflow-auto overscroll-contain rounded-3xl shadow-[0_4px_16px_#67507c0a] ring-2 ring-white/90 " +
        (fullscreen ? "flex-1" : "")
      }
      style={fullscreen ? undefined : { height, maxHeight: "56dvh" }}
    >
      <div
        className="relative"
        style={{ width: extent, minWidth: "100%", height, minHeight: "100%" }}
      >
        <canvas
          ref={canvas}
          className="sticky top-0 left-0 block max-w-none cursor-pointer touch-none select-none"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const point = local(e);
            pointers.current.set(e.pointerId, point);
            if (pointers.current.size > 1) {
              release();
              return;
            }
            tap.current = point;
            const hit = hitTile(spots.current, point.x, point.y, size);
            if (hit) void hold(hit);
          }}
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={move}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
          onPointerUp={finish}
        />
        <img ref={head} hidden src={PLAYER_IMAGE} alt="" />
        <canvas ref={sprite} hidden className="pointer-events-none absolute top-0 left-0" />
      </div>
    </div>
  );
}
