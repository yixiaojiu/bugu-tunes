import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { startTileTone } from "@/features/sheet/audio";
import { NOTE_KEYS } from "@/features/sheet/notation";
import { tilesUnderfoot, velocity } from "./movement";
import { type Board, drawBoard, drawYuno, gutter, PLAYER_IMAGE } from "./tile-art";

type Props = {
  board: Board;
  title: string;
  audio: AudioContext;
  rotated: boolean;
  onExit: () => void;
};

export function TileGame({ board, title, audio, rotated, onExit }: Props) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stick = useRef<HTMLButtonElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const sprint = useRef<HTMLButtonElement>(null);
  const restart = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  useLayoutEffect(() => {
    const paper = canvas.current!,
      c = paper.getContext("2d")!;
    const pad = stick.current!,
      thumb = knob.current!,
      dash = sprint.current!;
    const reset = restart.current!;
    const head = new Image();
    const keys = new Set<string>();
    const voices = new Map<number, ReturnType<typeof startTileTone>>();
    let stickId: number | null = null,
      sprintId: number | null = null;
    let axisX = 0,
      axisY = 0;
    const start = board.path[0];
    const spawnY = start.y + 3;
    let x = start.x,
      y = spawnY;
    let feet = new Map<number, number>();
    let w = 0,
      h = 0,
      size = 0,
      distance = 0;
    let frame = 0,
      last = 0;

    function draw(vx = 0, sprint = false) {
      const grid = size / 2;
      // 小图居中，长路线跟随脚下的落点，给前方和转弯留出视野。
      const reach = Math.min(w * 0.2, Math.max(0, (w - 420) / 2));
      const px = w / 2 + Math.max(-reach, Math.min(reach, (x - board.cols / 2) * grid));
      const py = h / 2 + Math.max(-h * 0.1, Math.min(h * 0.22, (y - board.rows / 2) * grid));
      drawBoard(
        c,
        board,
        size,
        gutter + x * grid - px,
        gutter + y * grid - py,
        w,
        h,
        null,
        null,
        feet,
      );
      drawYuno(c, head, px, py, size, distance, vx, sprint);
    }

    function tick(now: number) {
      const dt = Math.min(64, Math.max(0, now - last));
      last = now;
      const slow = keys.has("Control") || keys.has(" ") ? 0.45 : 1;
      const dx =
        Number(keys.has("d") || keys.has("ArrowRight")) -
        Number(keys.has("a") || keys.has("ArrowLeft"));
      const dy =
        Number(keys.has("s") || keys.has("ArrowDown")) -
        Number(keys.has("w") || keys.has("ArrowUp"));
      const boost = sprintId !== null || keys.has("Shift");
      const v = velocity(dx || dy ? dx * slow : axisX, dx || dy ? dy * slow : axisY, boost);
      if (!v.x && !v.y) {
        frame = 0;
        distance = 0;
        draw();
        return;
      }
      x = Math.max(-1, Math.min(board.cols + 1, x + v.x * dt));
      y = Math.max(-1, Math.min(board.rows + 1, y + v.y * dt));
      feet = tilesUnderfoot(board.spots, x, y);
      const time = audio.currentTime;
      for (const [id, voice] of voices) {
        if (!feet.has(id)) {
          voice.release(time);
          voices.delete(id);
        }
      }
      for (const [id, note] of feet) {
        if (!voices.has(id))
          voices.set(id, startTileTone(audio, NOTE_KEYS[note % 7].key, Math.floor(note / 7), time));
      }
      distance += Math.hypot(v.x, v.y) * dt;
      draw(v.x, boost);
      frame = requestAnimationFrame(tick);
    }

    function move() {
      dash.setAttribute("aria-pressed", String(sprintId !== null || keys.has("Shift")));
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function keyboard(e: KeyboardEvent) {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (
        ![
          "a",
          "s",
          "d",
          "w",
          "ArrowLeft",
          "ArrowRight",
          "ArrowUp",
          "ArrowDown",
          "Control",
          "Shift",
          " ",
        ].includes(key)
      )
        return;
      if (e.type === "keydown" && (e.metaKey || e.altKey)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.type === "keydown") keys.add(key);
      else keys.delete(key);
      move();
    }
    function steer(e: PointerEvent) {
      if (e.pointerId !== stickId) return;
      const r = pad.getBoundingClientRect();
      const u = e.clientX - r.left - r.width / 2,
        v = e.clientY - r.top - r.height / 2;
      const radius = r.width * 0.33;
      const length = Math.max(radius, Math.hypot(u, v));
      axisX = (rotated ? v : u) / length;
      axisY = (rotated ? -u : v) / length;
      thumb.style.transform = `translate(${axisX * radius}px, ${axisY * radius}px)`;
      move();
    }
    function down(e: PointerEvent) {
      if (e.button !== 0) return;
      if (e.currentTarget === pad && stickId === null) {
        pad.setPointerCapture(e.pointerId);
        stickId = e.pointerId;
        steer(e);
      } else if (e.currentTarget === dash && sprintId === null) {
        dash.setPointerCapture(e.pointerId);
        sprintId = e.pointerId;
        move();
      }
    }
    function up(e: PointerEvent) {
      if (e.pointerId === stickId) {
        stickId = null;
        axisX = axisY = 0;
        thumb.style.transform = "";
      }
      if (e.pointerId === sprintId) sprintId = null;
      move();
    }
    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      distance = 0;
      keys.clear();
      stickId = sprintId = null;
      axisX = axisY = 0;
      thumb.style.transform = "";
      dash.setAttribute("aria-pressed", "false");
      for (const voice of voices.values()) voice.release(audio.currentTime);
      voices.clear();
      feet.clear();
      draw();
    }
    function begin() {
      x = start.x;
      y = spawnY;
      stop();
    }
    function resize() {
      w = paper.clientWidth;
      h = paper.clientHeight;
      size = Math.min(88, w / 5.5, h / 5.5);
      const dpr = window.devicePixelRatio;
      paper.width = Math.round(w * dpr);
      paper.height = Math.round(h * dpr);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(paper);
    resize();
    const controls = new AbortController();
    const { signal } = controls;
    head.addEventListener("load", () => draw(), { signal });
    head.src = PLAYER_IMAGE;
    reset.addEventListener("click", begin, { signal });
    window.addEventListener("keydown", keyboard, { signal });
    window.addEventListener("keyup", keyboard, { signal });
    window.addEventListener("blur", stop, { signal });
    document.addEventListener("visibilitychange", stop, { signal });
    pad.addEventListener("pointermove", steer, { signal });
    for (const control of [pad, dash]) {
      control.addEventListener("pointerdown", down, { signal });
      control.addEventListener("lostpointercapture", up, { signal });
    }
    return () => {
      observer.disconnect();
      controls.abort();
      stop();
    };
  }, [board, audio, rotated]);

  const control =
    "grid size-11 shrink-0 place-items-center rounded-full border-2 border-white bg-white/85 shadow-sm active:scale-95";
  return (
    <dialog
      ref={dialog}
      aria-label={t("music_tiles.try")}
      onCancel={onExit}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none touch-none overflow-hidden overscroll-none bg-cream p-0 font-bold text-ink select-none"
    >
      <div
        className={
          rotated
            ? "absolute top-1/2 left-1/2 h-dvw w-dvh -translate-x-1/2 -translate-y-1/2 rotate-90"
            : "absolute inset-0"
        }
      >
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between gap-4">
          <button type="button" className={control} onClick={onExit} aria-label={t("player.exit")}>
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12h16M11 5l-7 7 7 7" />
            </svg>
          </button>
          {title && (
            <span className="truncate rounded-full bg-white/85 px-5 py-2 text-sm shadow-sm">
              {title}
            </span>
          )}
          <button
            type="button"
            ref={restart}
            className={control}
            title={t("music_tiles.restart")}
            aria-label={t("music_tiles.restart")}
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 5v6h6M3 11a9 9 0 1 1 2 7" />
            </svg>
          </button>
        </div>
        <div className="absolute inset-x-[6%] bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex items-end justify-between gap-4">
          <button
            ref={stick}
            type="button"
            aria-label={t("music_tiles.move")}
            className="grid size-28 shrink-0 cursor-grab touch-none place-items-center rounded-full border-2 border-white/95 bg-ink/10 shadow-inner active:cursor-grabbing"
          >
            <span
              ref={knob}
              className="size-11 rounded-full border-[3px] border-white bg-cream shadow-[0_3px_9px_#62496c4d]"
            />
          </button>
          <span className="hidden self-center rounded-full bg-white/85 px-4 py-2 text-xs text-ink/80 md:pointer-fine:block">
            {t("music_tiles.keyboard")}
          </span>
          <button
            ref={sprint}
            type="button"
            aria-label={t("music_tiles.sprint")}
            aria-pressed="false"
            className="mb-3 grid size-20 shrink-0 touch-none place-items-center rounded-full border-[3px] border-white bg-white/85 text-ink shadow-md aria-pressed:scale-95 aria-pressed:bg-peach aria-pressed:text-white"
          >
            <svg
              aria-hidden="true"
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m6 6 6 6-6 6m8-12 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
    </dialog>
  );
}
