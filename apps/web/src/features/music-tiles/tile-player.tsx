"use client";
import {
  layoutTiles,
  type Movement,
  type ParsedSheet,
  planTiles,
  sliceSheetByBars,
  TILE_SYMBOLS,
  tileIndex,
} from "@bugu-tunes/shared";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/dialog";
import { prepareAudio } from "@/features/sheet/audio";
import { copyTextToClipboard } from "@/features/sheet/sheet-export";
import { SheetView } from "@/features/sheet/sheet-view";
import { useLandscape } from "@/features/sheet/use-landscape";
import { usePreview } from "@/features/sheet/use-preview";
import { layoutPages, saveLayout } from "./tile-export";
import { TileGame } from "./tile-game";
import { soundTiles, TileFace, TileLayout } from "./tile-layout";

type Props = {
  sheet: ParsedSheet;
  bpm: number;
  title: string;
  author?: string;
  url?: string;
  codes?: string[];
  autoLandscape?: boolean;
};
const btn =
  "rounded-full bg-white/80 px-4 py-2 font-bold text-sm text-ink shadow-sm aria-pressed:bg-ink aria-pressed:text-white";
export function TilePlayer({
  sheet,
  bpm,
  title,
  author,
  url,
  codes,
  autoLandscape = false,
}: Props) {
  const { t } = useTranslation();
  const [map, setMap] = useState(true);
  const [game, setGame] = useState<AudioContext | null>(null);
  const [speed, setSpeed] = useState(bpm);
  const [movement, setMovement] = useState<Movement>("auto");
  const [snake, setSnake] = useState(true);
  const settings = useRef<HTMLDialogElement>(null);
  const { isLandscape, needsCssRotate, enterLandscape, exitLandscape } =
    useLandscape(autoLandscape);
  const [width, setWidth] = useState<number | null>(null);
  const [copied, setCopied] = useState<number>();
  const [page, setPage] = useState(0);
  const plan = useMemo(() => planTiles(sheet, speed, movement), [sheet, speed, movement]);
  const slice = useMemo(() => sliceSheetByBars(sheet, null), [sheet]);
  const preview = usePreview(map ? plan : slice, map ? 60000 / plan.ms : bpm, false, "music_tiles");
  const suggested = 12;
  const board = useMemo(
    () => ({
      ...layoutTiles(plan, snake ? (width ?? suggested) : null),
      start: t("music_tiles.start"),
      end: t("music_tiles.end"),
    }),
    [plan, width, snake, t],
  );
  const pages = layoutPages(board);
  const details = [
    t("music_tiles.count", { count: sheet.notes.length }),
    t("music_tiles.cells", { count: plan.totalBeats }),
    t(snake ? "music_tiles.snake" : "music_tiles.line"),
    t(`music_tiles.${plan.mode}`),
    t("music_tiles.estimate") + " " + Math.round(plan.bpm) + " BPM",
  ].join(" · ");
  function change() {
    preview.stop();
    setPage(0);
  }
  const icon =
    "grid size-10 shrink-0 place-items-center rounded-full bg-white/70 hover:bg-white active:scale-95";
  return (
    <>
      <section
        className={
          isLandscape
            ? "fixed z-50 flex flex-col gap-2 overflow-hidden bg-cream p-2 text-ink " +
              (needsCssRotate
                ? "top-1/2 left-1/2 h-[100dvw] w-[100dvh] -translate-x-1/2 -translate-y-1/2 rotate-90"
                : "inset-0 pr-[max(env(safe-area-inset-right),8px)] pl-[max(env(safe-area-inset-left),8px)]")
            : "space-y-3"
        }
      >
        <div className="flex shrink-0 items-center gap-1.5 text-sm font-black sm:gap-3">
          {isLandscape ? (
            <>
              <button
                type="button"
                aria-label={t("player.exit")}
                className={icon}
                onClick={exitLandscape}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M4 12h16M11 5l-7 7 7 7" />
                </svg>
              </button>
              <span className="truncate">{title}</span>
            </>
          ) : (
            <div className="flex shrink-0 whitespace-nowrap rounded-full border border-white bg-white/50 p-1 max-[359px]:text-xs">
              {[true, false].map((isMap) => (
                <button
                  type="button"
                  key={String(isMap)}
                  aria-pressed={map === isMap}
                  className="rounded-full px-1.5 py-1.5 text-ink/60 aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-sm min-[360px]:px-2.5 sm:px-5"
                  onClick={() => {
                    preview.stop();
                    setMap(isMap);
                  }}
                >
                  {t(isMap ? "music_tiles.map" : "music_tiles.score")}
                </button>
              ))}
            </div>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            {map && (
              <button
                type="button"
                className={icon}
                aria-label={t("music_tiles.settings")}
                title={t("music_tiles.settings")}
                onClick={() => settings.current!.showModal()}
              >
                <svg
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M3 7h3m6 0h9M3 17h9m6 0h3" />
                  <circle cx="9" cy="7" r="3" />
                  <circle cx="15" cy="17" r="3" />
                </svg>
              </button>
            )}
            {!isLandscape && (
              <button
                type="button"
                className={icon}
                aria-label={t("music_tiles.fullscreen")}
                title={t("music_tiles.fullscreen")}
                onClick={enterLandscape}
              >
                <svg
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                >
                  <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />
                </svg>
              </button>
            )}
            {map && (
              <button
                type="button"
                className="flex h-10 items-center gap-1 rounded-full bg-ink px-3 text-white shadow-sm active:scale-95 sm:px-4"
                onClick={async () => {
                  preview.stop();
                  setGame(await prepareAudio());
                }}
              >
                <svg
                  className="hidden min-[440px]:block"
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M8 6h8c3 0 4 2 5 7l1 4c0 3-3 4-5 2l-3-3h-4l-3 3c-2 2-5 1-5-2l1-4c1-5 2-7 5-7Z" />
                  <path d="M6 11h4M8 9v4M15 12h.1M18 10h.1" />
                </svg>
                {t("music_tiles.try")}
              </button>
            )}
            <button
              type="button"
              className="flex h-10 items-center gap-1 whitespace-nowrap rounded-full bg-[#ffad79] px-3 shadow-[0_2px_0_#ec925c] transition hover:bg-[#ffbd91] active:translate-y-px sm:px-5"
              aria-label={t(preview.playing ? "music_tiles.stop" : "music_tiles.listen")}
              onClick={preview.playing ? preview.stop : preview.start}
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                {preview.playing ? (
                  <rect x="3" y="3" width="14" height="14" rx="3" />
                ) : (
                  <path d="M4 4Q4 1 7 2.5L17 8.5Q19 10 17 11.5L7 17.5Q4 19 4 16Z" />
                )}
              </svg>
              <span className={map ? "hidden min-[440px]:inline" : ""}>
                {t(preview.playing ? "music_tiles.stop" : "music_tiles.listen")}
              </span>
            </button>
          </div>
        </div>
        {map ? (
          <>
            <TileLayout
              board={board}
              onFrame={preview.onFrame}
              stepMs={plan.ms}
              fullscreen={isLandscape}
              rotated={needsCssRotate}
            />
            {!isLandscape && (
              <div className="rounded-3xl border border-white/90 bg-white/55 px-4 py-3 text-sm font-bold">
                <div className="mb-2.5 flex flex-wrap items-center gap-2">
                  <span className="mr-auto text-ink/75">
                    {t("music_tiles.count", { count: sheet.notes.length })}
                  </span>
                  {pages > 1 && (
                    <select
                      className={btn}
                      aria-label={t("music_tiles.save")}
                      value={page}
                      onChange={(e) => setPage(+e.target.value)}
                    >
                      {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                        <option key={p} value={p - 1}>
                          {p} / {pages}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="flex items-center gap-1 rounded-full bg-white/75 px-3 py-1.5 text-ink/80 hover:bg-white"
                    onClick={() =>
                      saveLayout(
                        board,
                        page,
                        pages === 1 ? title : title + "   " + (page + 1) + "/" + pages,
                        details,
                        plan.counts
                          .map((n, i) => (n ? TILE_SYMBOLS[i] + " × " + n : ""))
                          .filter(Boolean)
                          .join("     "),
                        Array.from(new Set([author, "布谷小调", url].filter(Boolean))).join(
                          "    ·    ",
                        ),
                      )
                    }
                  >
                    <svg
                      aria-hidden="true"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
                    </svg>
                    {t("music_tiles.save")}
                  </button>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {plan.counts.map(
                    (count, i) =>
                      count > 0 && (
                        <span key={TILE_SYMBOLS[i]} className="flex items-center gap-1.5">
                          <span className="block w-9">
                            <TileFace index={i} />
                          </span>
                          × {count}
                        </span>
                      ),
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className={isLandscape ? "min-h-0 flex-1 overflow-auto" : ""}>
            <SheetView
              sheet={sheet}
              instrument="music_tiles"
              compact={false}
              onTilePress={(indices) =>
                void soundTiles(indices.map((i) => tileIndex(sheet.notes[i])))
              }
              landscape={isLandscape}
              keyLabel="number"
              activeNoteIndex={preview.activeNoteIndex}
            />
          </div>
        )}
        {!isLandscape && codes && (
          <div className="rounded-3xl border border-white bg-white/65 p-4">
            <h3 className="font-black">{t("music_tiles.codes")}</h3>
            {Array.from(new Set(codes)).map((code, i) => (
              <div key={code} className="mt-2 flex items-center justify-between gap-3">
                <code className="break-all">{code}</code>
                <button
                  type="button"
                  className={btn + " shrink-0"}
                  onClick={async () => {
                    await copyTextToClipboard(code);
                    setCopied(i);
                  }}
                >
                  {t(i === copied ? "music_tiles.copied" : "music_tiles.copy")}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      {game && (
        <TileGame
          board={board}
          title={title}
          audio={game}
          rotated={needsCssRotate}
          onExit={() => setGame(null)}
        />
      )}
      <Dialog ref={settings}>
        <div className="text-sm font-bold">
          <div className="mb-3 flex items-center justify-between text-lg font-black">
            {t("music_tiles.settings")}
            <button
              type="button"
              className={icon}
              onClick={() => settings.current!.close()}
              aria-label={t("player.exit")}
            >
              ×
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {(["auto", "walk", "run", "sprint"] as const).map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={movement === m}
                className="rounded-full bg-white/80 py-2 text-sm font-bold shadow-sm aria-pressed:bg-ink aria-pressed:text-white"
                onClick={() => {
                  change();
                  setMovement(m);
                }}
              >
                {t(`music_tiles.${m}`)}
              </button>
            ))}
            <label className="col-span-4 mt-3 grid gap-2 text-left accent-ink">
              {t("music_tiles.speed")} {speed} BPM{" "}
              <input
                type="range"
                min={Math.min(20, bpm)}
                max={Math.max(400, bpm)}
                value={speed}
                onChange={(e) => {
                  change();
                  setSpeed(+e.target.value);
                }}
              />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {[false, true].map((turn) => (
              <button
                type="button"
                key={String(turn)}
                className={btn}
                aria-pressed={snake === turn}
                onClick={() => {
                  change();
                  setSnake(turn);
                }}
              >
                {t(turn ? "music_tiles.snake" : "music_tiles.line")}
              </button>
            ))}
            {snake && (
              <button
                type="button"
                aria-pressed={width === null}
                className={btn}
                onClick={() => {
                  change();
                  setWidth(null);
                }}
              >
                {t("music_tiles.auto")}
              </button>
            )}
            {snake && (
              <label className="mt-3 grid w-full gap-2 text-left accent-ink">
                {t("music_tiles.width")} {width ?? suggested}
                <input
                  type="range"
                  min={8}
                  max={48}
                  value={width ?? suggested}
                  onChange={(e) => {
                    change();
                    setWidth(+e.target.value);
                  }}
                />
              </label>
            )}
          </div>

          <div className="mt-4 text-xs text-ink/70">{details}</div>
          {plan.bpm < speed - 0.001 && (
            <p className="mt-1 text-xs text-amber-800">{t("music_tiles.slow")}</p>
          )}
        </div>
      </Dialog>
    </>
  );
}
