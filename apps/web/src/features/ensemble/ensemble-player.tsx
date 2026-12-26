"use client";

import { isEnsembleOffset, SUBMISSION_LIMITS } from "@bugu-tunes/shared";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useInstrumentSamples } from "@/features/sheet/audio";
import { SampleNotice } from "@/features/sheet/key-pad";
import type { KeyLabel, Song } from "@/features/sheet/notation";
import {
  copyTextToClipboard,
  detectDefaultKeyLabel,
  persistKeyLabel,
} from "@/features/sheet/sheet-export";
import { useLandscape } from "@/features/sheet/use-landscape";
import { useTrackPreview } from "@/features/sheet/use-preview";
import { usePageTitle } from "@/i18n/provider";
import { alignParts, pairing, pickerSongs } from "./ensemble";
import { EnsembleSheet } from "./ensemble-sheet";
import { BeatOffset } from "./links-field";
import { LibraryStatus, SongPicker, SongSummary, useEnsembleLibrary } from "./song-picker";

const PILL =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-white/70 px-3.5 py-2 text-sm font-black text-ink/75 ring-1 ring-white transition hover:bg-white hover:text-ink active:scale-95";
const ROW =
  "flex min-w-0 items-center gap-2 rounded-3xl bg-white/75 p-3 ring-1 ring-white sm:gap-4 sm:px-5";

function PartBadge({ first }: { first: boolean }) {
  return (
    <span
      className={`flex size-8 shrink-0 items-center justify-center rounded-full font-black sm:size-10 sm:text-lg ${first ? "bg-sky/35 text-[#2a649c]" : "bg-peach/35 text-[#a45120]"}`}
    >
      {first ? "A" : "B"}
    </span>
  );
}

function RemoveButton({ song, onClick }: { song: Song; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-xl font-bold text-ink/55 hover:bg-sakura/20 hover:text-ink"
      aria-label={t("ensemble.remove", { title: song.title })}
      onClick={onClick}
    >
      ×
    </button>
  );
}

export function EnsemblePlayer() {
  const { t } = useTranslation();
  const params = useSearchParams();
  const library = useEnsembleLibrary(true, true);
  const [picking, setPicking] = useState<"a" | "b" | null>(null);
  const aId = params.get("a");
  const bId = params.get("b");
  const a = library.songs.find((song) => song.id === aId && song.instrument !== "music_tiles");
  const b = library.songs.find((song) => song.id === bId && song.instrument !== "music_tiles");
  const missing = (aId !== null && !a) || (bId !== null && !b);
  const rawOffset = params.get("offset");
  const rawBpm = params.get("bpm");
  const pair = a && b ? pairing(a, b) : undefined;
  const offset = rawOffset === null ? (pair?.offset ?? 0) : Number(rawOffset);
  const bpm = rawBpm === null ? (pair?.group === "station" ? pair.bpm : a?.bpm) : Number(rawBpm);
  const invalid =
    (bId !== null && (!aId || aId === bId)) ||
    [aId, bId].some((id) => id !== null && !/^[a-z0-9]{8}$/.test(id)) ||
    rawOffset?.trim() === "" ||
    !isEnsembleOffset(offset) ||
    (bpm !== undefined &&
      (!Number.isInteger(bpm) || bpm < SUBMISSION_LIMITS.bpmMin || bpm > SUBMISSION_LIMITS.bpmMax));
  usePageTitle(
    [a?.title, b?.title, t("ensemble.title"), t("site.name")].filter(Boolean).join(" · "),
  );

  function select(first?: Song, second?: Song) {
    const url = new URL("/ensemble", location.origin);
    if (first) url.searchParams.set("a", first.id);
    if (second) url.searchParams.set("b", second.id);
    window.history.replaceState(null, "", url);
    setPicking(null);
  }

  const suggestions = useMemo(() => {
    if (!a || bId !== null) return [];
    const { station, linked, reverse } = pickerSongs(library.songs, a, [], "");
    return [...station, ...linked, ...reverse];
  }, [library.songs, a, bId]);
  return (
    <main className="mx-auto max-w-5xl px-4">
      <Link href={a ? `/song?id=${a.id}` : "/"} prefetch={false} className={PILL}>
        {a ? t("ensemble.back") : t("site.back")}
      </Link>
      <h1 className="mt-4 mb-5 text-3xl font-black sm:text-4xl">{t("ensemble.title")}</h1>
      {!invalid && missing && library.state !== "ready" ? (
        <LibraryStatus library={library} />
      ) : invalid || missing ? (
        <div className="rounded-3xl bg-white/65 px-4 py-10 text-center font-bold ring-1 ring-white">
          <p className="mb-4">{t(invalid ? "ensemble.invalid" : "ensemble.unavailable")}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {!invalid && missing && (
              <button type="button" className={PILL} onClick={library.retry}>
                {t("ensemble.refresh")}
              </button>
            )}
            <button type="button" className={PILL} onClick={() => select(a ?? b)}>
              {t("ensemble.reselect")}
            </button>
          </div>
        </div>
      ) : a && b && bpm !== undefined ? (
        <Mixer
          key={`${a.id}:${b.id}`}
          a={a}
          b={b}
          initialBpm={bpm}
          initialOffset={offset}
          onRemove={(first) => select(first ? b : a)}
          onPick={setPicking}
          picking={picking !== null}
        />
      ) : (
        <div className="space-y-3">
          {a && (
            <div className={ROW}>
              <PartBadge first />
              <button
                type="button"
                className="min-w-0 flex-1"
                aria-label={t("ensemble.replace", { title: a.title })}
                onClick={() => setPicking("a")}
              >
                <SongSummary song={a} replaceable />
              </button>
              <RemoveButton song={a} onClick={() => select()} />
            </div>
          )}
          {a && suggestions.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {suggestions.map((song) => (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => select(a, song)}
                  className="flex min-w-0 flex-col items-stretch gap-3 rounded-3xl bg-white/65 p-4 text-left ring-1 ring-white transition hover:-translate-y-0.5 hover:bg-white"
                >
                  <span className="flex items-center justify-between text-xs font-black text-[#704c9b]">
                    {t(`ensemble.${pairing(a, song)!.group}`)}
                    <span className="text-lg">→</span>
                  </span>
                  <SongSummary song={song} />
                </button>
              ))}
            </div>
          )}
          {suggestions.length ? (
            <div className="text-center">
              <button type="button" className={PILL} onClick={() => setPicking("b")}>
                {t("ensemble.free")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="flex min-h-21 w-full items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-white bg-white/40 px-3 font-black text-ink/80 transition hover:bg-white/70"
              onClick={() => setPicking(a ? "b" : "a")}
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-ink text-xl text-white">
                +
              </span>
              {t(a ? "ensemble.choose" : "ensemble.first")}
            </button>
          )}
        </div>
      )}
      {picking && (
        <SongPicker
          library={library}
          base={picking === "a" ? b : a}
          excluded={[a, b].flatMap((song) => (song ? [song.id] : []))}
          onSelect={(song) => (picking === "a" ? select(song, b) : select(a, song))}
          onClose={() => setPicking(null)}
        />
      )}
    </main>
  );
}

function Mixer({
  a,
  b,
  initialBpm,
  initialOffset,
  onRemove,
  onPick,
  picking,
}: {
  a: Song;
  b: Song;
  initialBpm: number;
  initialOffset: number;
  onRemove: (first: boolean) => void;
  onPick: (slot: "a" | "b") => void;
  picking: boolean;
}) {
  const { t } = useTranslation();
  const [bpm, setBpm] = useState(initialBpm);
  const [offset, setOffset] = useState(initialOffset);
  const [loop, setLoop] = useState(false);
  const [volumes, setVolumes] = useState([80, 80]);
  const [muted, setMuted] = useState([false, false]);
  const [settings, setSettings] = useState(false);
  const [keyLabel, setKeyLabel] = useState<KeyLabel>("number");
  const [share, setShare] = useState<"copied" | "failed" | null>(null);
  const { isLandscape, needsCssRotate, enterLandscape, exitLandscape } = useLandscape(!picking);
  const parts = useMemo(() => alignParts(a, b, offset), [a, b, offset]);
  const tracks = useMemo(
    () =>
      parts.map((part, i) => ({
        ...part,
        volume: muted[i] ? 0 : volumes[i] / 100,
      })),
    [parts, volumes, muted],
  );
  const aReady = useInstrumentSamples(a.instrument) === "ready";
  const bReady = useInstrumentSamples(b.instrument) === "ready";
  const preview = useTrackPreview(tracks, bpm, loop);
  const { playing, paused, start, resume, pause, stop } = preview;
  const pair = pairing(a, b);
  const local = !("published_at" in a) || !("published_at" in b);

  useEffect(() => {
    setKeyLabel(detectDefaultKeyLabel());
  }, []);
  useEffect(() => {
    const url = new URL("/ensemble", location.origin);
    url.searchParams.set("a", a.id);
    url.searchParams.set("b", b.id);
    url.searchParams.set("bpm", String(bpm));
    url.searchParams.set("offset", String(offset));
    window.history.replaceState(null, "", url);
    setShare(null);
  }, [a.id, b.id, bpm, offset]);

  useEffect(() => {
    if (!share) return;
    const timer = setTimeout(() => setShare(null), 2300);
    return () => clearTimeout(timer);
  }, [share]);

  function toggle() {
    if (playing) pause();
    else if (paused) void resume();
    else void start();
  }
  useEffect(() => {
    if (picking) return;
    function keydown(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.altKey || event.ctrlKey) return;
      if (event.code === "Escape") {
        if (isLandscape) exitLandscape();
        else stop();
      }
      if (
        event.code === "Space" &&
        aReady &&
        bReady &&
        !(event.target instanceof HTMLElement && event.target.closest("input,button,a"))
      ) {
        event.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  async function copyLink() {
    try {
      await copyTextToClipboard(location.href);
      setShare("copied");
    } catch {
      setShare("failed");
    }
  }

  return (
    <div
      className={
        isLandscape
          ? `fixed z-40 flex flex-col gap-1 overflow-hidden bg-linear-to-br from-[#ffe9dc] via-[#ffe1ea] to-[#ece4ff] p-2 ${needsCssRotate ? "top-1/2 left-1/2 h-[100dvw] w-[100dvh] -translate-x-1/2 -translate-y-1/2 rotate-90" : "inset-0 pr-[max(env(safe-area-inset-right),8px)] pl-[max(env(safe-area-inset-left),8px)]"}`
          : "space-y-4"
      }
    >
      {!isLandscape && (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-black text-[#704c9b]">
              {t(`ensemble.${pair?.group ?? "free"}`)}
            </span>
            <button
              type="button"
              className={PILL}
              onClick={() => {
                stop();
                onPick("b");
              }}
            >
              {t("ensemble.change")} ↔
            </button>
          </div>
          <div className="space-y-2.5">
            {[a, b].map((song, i) => {
              const silent = muted[i] || volumes[i] === 0;
              return (
                <div
                  key={song.id}
                  className={`${ROW} flex-wrap gap-y-0.5 pb-1.5 sm:flex-nowrap sm:pb-3`}
                >
                  <PartBadge first={i === 0} />
                  <button
                    type="button"
                    className="min-w-0 flex-1 rounded-xl"
                    onClick={() => {
                      stop();
                      onPick(i === 0 ? "a" : "b");
                    }}
                    aria-label={t("ensemble.replace", { title: song.title })}
                  >
                    <SongSummary song={song} replaceable />
                  </button>
                  <div className="order-last flex w-full items-center gap-1.5 pr-2 sm:order-none sm:w-auto sm:pr-0">
                    <button
                      type="button"
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-ink/70 hover:text-ink aria-pressed:bg-ink/10"
                      aria-label={t(silent ? "ensemble.unmute" : "ensemble.mute", {
                        title: song.title,
                      })}
                      aria-pressed={silent}
                      onClick={() => {
                        if (volumes[i] === 0)
                          setVolumes(volumes.map((level, index) => (i === index ? 80 : level)));
                        setMuted(muted.map((value, index) => (i === index ? !silent : value)));
                      }}
                    >
                      <svg
                        aria-hidden="true"
                        className="size-5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M11 4 5 9H2v6h3l6 5Z" fill="currentColor" />
                        <path
                          d={
                            silent
                              ? "m16 9 6 6m0-6-6 6"
                              : "M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"
                          }
                        />
                      </svg>
                    </button>
                    <input
                      className="h-9 min-w-0 flex-1 accent-ink sm:w-32 sm:flex-none"
                      type="range"
                      min="0"
                      max="100"
                      value={muted[i] ? 0 : volumes[i]}
                      aria-label={t("ensemble.volume", { title: song.title })}
                      onChange={(event) => {
                        setVolumes(
                          volumes.map((level, index) =>
                            index === i ? Number(event.target.value) : level,
                          ),
                        );
                        setMuted(muted.map((value, index) => (index === i ? false : value)));
                      }}
                    />
                  </div>
                  <RemoveButton
                    song={song}
                    onClick={() => {
                      stop();
                      onRemove(i === 0);
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              className={PILL}
              type="button"
              aria-expanded={settings}
              onClick={() => setSettings(!settings)}
            >
              <svg
                className="size-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M2 6h6m6 0h8M2 18h10m6 0h4" />
                <circle cx="11" cy="6" r="3" />
                <circle cx="15" cy="18" r="3" />
              </svg>
              {offset === 0
                ? t("ensemble.timing")
                : `B · ${t(offset < 0 ? "ensemble.early" : "ensemble.late", { beats: Math.abs(offset) })}`}
            </button>
            {local ? (
              <span className="text-xs font-bold text-ink/60">{t("ensemble.local")}</span>
            ) : (
              <button type="button" onClick={copyLink} className={PILL}>
                <svg
                  className="size-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="m8 11 6-6a4 4 0 0 1 6 6l-3 3M16 13l-6 6a4 4 0 0 1-6-6l3-3M9 15l6-6" />
                </svg>
                <span aria-live="polite">
                  {t(
                    share === "copied"
                      ? "sheet.copied"
                      : share === "failed"
                        ? "ensemble.copyFailed"
                        : "ensemble.share",
                  )}
                </span>
              </button>
            )}
          </div>
          {settings && (
            <div className={`${ROW} flex-wrap justify-between`}>
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <PartBadge first={false} />
                <span className="truncate text-sm font-black">{b.title}</span>
              </div>
              <BeatOffset
                value={offset}
                onChange={(value) => {
                  stop();
                  setOffset(value);
                }}
              />
            </div>
          )}
        </>
      )}
      {!aReady && <SampleNotice instrument={a.instrument} />}
      {!bReady && parts[0].instrument !== parts[1].instrument && (
        <SampleNotice instrument={b.instrument} />
      )}

      <div
        className={`flex shrink-0 flex-wrap items-center gap-2 rounded-3xl bg-white/70 p-2.5 text-sm font-bold ring-1 ring-white sm:gap-x-4 ${isLandscape ? "py-1.5" : "sticky top-2 z-10 backdrop-blur-md sm:p-3"}`}
      >
        {isLandscape && (
          <button type="button" className={PILL} onClick={exitLandscape}>
            {t("player.exit")}
          </button>
        )}
        <button
          type="button"
          disabled={!aReady || !bReady}
          onClick={toggle}
          className="inline-flex h-10 min-w-20 shrink-0 items-center justify-center gap-1.5 rounded-full bg-peach px-3 font-black text-white shadow-[0_3px_0_#e07f4a] transition active:translate-y-0.5 disabled:opacity-50 sm:min-w-26"
        >
          {playing ? (
            <>
              <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 fill-current">
                <rect x="2" y="1.5" width="2.8" height="9" rx="1" />
                <rect x="7.2" y="1.5" width="2.8" height="9" rx="1" />
              </svg>
              {t("player.pause")}
            </>
          ) : (
            t(paused ? "player.resume" : "player.play")
          )}
        </button>
        <button
          type="button"
          aria-label={t("player.stop")}
          title={t("player.stop")}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white shadow-sm disabled:opacity-40"
          onClick={stop}
          disabled={!playing && !paused}
        >
          <span className="size-3 rounded-xs bg-current" />
        </button>
        <div className="flex min-w-25 flex-1 items-center gap-1 sm:max-w-72 sm:gap-3">
          <input
            type="range"
            aria-label={t("player.tempo")}
            min={SUBMISSION_LIMITS.bpmMin}
            max={SUBMISSION_LIMITS.bpmMax}
            value={bpm}
            disabled={playing}
            className="h-9 w-0 min-w-9 flex-1 accent-peach"
            onChange={(event) => setBpm(Number(event.target.value))}
          />
          <button
            type="button"
            disabled={playing}
            title={t("ensemble.original")}
            className="shrink-0 py-2 text-xs font-black tabular-nums hover:text-[#a45120] sm:text-sm"
            onClick={() => setBpm(pair?.group === "station" ? pair.bpm : a.bpm)}
          >
            {bpm} BPM
          </button>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:flex-1">
          <label className="flex cursor-pointer items-center gap-1 py-1 has-disabled:opacity-50">
            <input
              type="checkbox"
              checked={loop}
              disabled={playing}
              className="size-4 accent-peach"
              onChange={(event) => setLoop(event.target.checked)}
            />
            {t("player.loop")}
          </label>
          <div className="ml-auto flex items-center gap-2">
            <div className="flex rounded-full bg-white/80 p-1 ring-1 ring-white">
              {(["keyboard", "number"] as const).map((style) => (
                <button
                  key={style}
                  type="button"
                  className="rounded-full px-3 py-1.5 text-xs font-black text-ink/50 aria-pressed:bg-ink aria-pressed:text-white"
                  aria-pressed={style === keyLabel}
                  aria-label={t(style === "keyboard" ? "player.letters" : "player.numbers")}
                  onClick={() => {
                    setKeyLabel(style);
                    persistKeyLabel(style);
                  }}
                >
                  {style === "keyboard" ? "ASD" : "123"}
                </button>
              ))}
            </div>
            {!isLandscape && (
              <button type="button" className={PILL} onClick={enterLandscape}>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                >
                  <path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6" />
                </svg>
                <span className="max-[379px]:sr-only">{t("ensemble.landscape")}</span>
              </button>
            )}
          </div>
        </div>
      </div>
      <EnsembleSheet
        parts={parts}
        keyLabel={keyLabel}
        landscape={isLandscape}
        onFrame={preview.onFrame}
      />
    </div>
  );
}
