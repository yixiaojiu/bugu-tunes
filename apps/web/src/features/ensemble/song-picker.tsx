"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchCommunitySongs } from "@/features/community/api";
import { loadImportedSongs } from "@/features/import/imported-songs";
import { mergeSongs } from "@/features/library/song-search";
import { prepareAudio, useInstrumentSamples } from "@/features/sheet/audio";
import { SampleNotice } from "@/features/sheet/key-pad";
import {
  type InstrumentId,
  type PublishedSong,
  parseSheet,
  resolveInstrument,
  type Song,
  sliceSheetByBars,
} from "@/features/sheet/notation";
import { INSTRUMENT_BADGE_CLASSES } from "@/features/sheet/song-card";
import { usePreview } from "@/features/sheet/use-preview";
import { songList } from "@/songs/song-list";
import { type PickerBase, pickerSongs } from "./ensemble";

export function useEnsembleLibrary(enabled: boolean, includeLocal = false) {
  const [songs, setSongs] = useState<Song[]>(songList);
  const [state, setState] = useState<"loading" | "refreshing" | "error" | "ready">("loading");
  useEffect(() => {
    if (!enabled || (state !== "loading" && state !== "refreshing")) return;
    let cancelled = false;
    const local = includeLocal ? loadImportedSongs() : [];
    setSongs([...local, ...songList]);
    void fetchCommunitySongs({ force: state === "refreshing" })
      .then((community) => {
        if (cancelled) return;
        setSongs([...local, ...mergeSongs<PublishedSong>(songList, community)]);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, includeLocal, state]);
  return { songs, state, retry: () => setState("refreshing") };
}

type Library = ReturnType<typeof useEnsembleLibrary>;

export function LibraryStatus({ library }: { library: Library }) {
  const { t } = useTranslation();
  if (library.state === "ready") return null;
  return (
    <div role="status" className="py-2 text-center text-sm font-semibold text-ink/70">
      {library.state !== "error" ? (
        t("library.loading")
      ) : (
        <>
          {t("library.failed")}
          <button
            type="button"
            className="font-black underline underline-offset-4"
            onClick={library.retry}
          >
            {t("common.retry")}
          </button>
        </>
      )}
    </div>
  );
}

export function SongSummary({
  song,
  replaceable,
}: {
  song: Song & { owner_username?: string };
  replaceable?: boolean;
}) {
  const { t } = useTranslation();
  const instrument = resolveInstrument(song.instrument);
  const count = song.sheet.split("|").filter((bar) => bar.trim()).length;
  return (
    <span className="block min-w-0 flex-1 text-left">
      <span className="flex items-center gap-1.5">
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-black ${INSTRUMENT_BADGE_CLASSES[instrument]}`}
        >
          {t(`${instrument}.name`)}
        </span>
        <span className="line-clamp-2 text-[15px] font-black wrap-anywhere" title={song.title}>
          {song.title}
        </span>
        {replaceable && (
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4 shrink-0 text-ink/60"
          >
            <path d="m4 6 4 4 4-4" />
          </svg>
        )}
      </span>
      <span className="mt-1 block truncate text-xs font-bold text-ink/60">
        {song.bpm} BPM · {t("sheet.barCount", { count })}
        {song.author && ` · ${song.author}`}
        {song.owner_username &&
          song.owner_username !== song.author &&
          ` · ${t("sheet.submitted")} ${song.owner_username}`}
        {!("published_at" in song) && ` · ${t("my.local")}`}
      </span>
    </span>
  );
}

function Audition({ song, onEnd }: { song: Song; onEnd: () => void }) {
  const instrument = resolveInstrument(song.instrument);
  const status = useInstrumentSamples(instrument);
  const slice = useMemo(
    () => sliceSheetByBars(parseSheet(song.sheet, instrument), null),
    [song, instrument],
  );
  const { start, onFrame } = usePreview(slice, song.bpm, false, instrument);
  useEffect(() => {
    onFrame.current = (beat) => {
      if (beat === null) onEnd();
    };
  }, [onEnd, onFrame]);
  useEffect(() => {
    if (status === "ready") void start();
  }, [start, status]);
  return <SampleNotice instrument={instrument} />;
}

interface PickerProps {
  library: Library;
  base?: PickerBase;
  excluded: string[];
  onSelect: (song: Song) => void;
  onClose: () => void;
  multiple?: boolean;
}

export function SongPicker({ library, base, excluded, onSelect, onClose, multiple }: PickerProps) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [instrument, setInstrument] = useState<InstrumentId>();
  const [audition, setAudition] = useState<Song | null>(null);
  const groups = useMemo(
    () => pickerSongs(library.songs, base, excluded, query, instrument),
    [library.songs, base, excluded, query, instrument],
  );
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current!.showModal();
    if (matchMedia("(pointer: fine)").matches) dialog.current!.querySelector("input")!.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  function resetList() {
    setAudition(null);
    list.current!.scrollTop = 0;
  }
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: 原生 dialog 支持 Esc 退出，点击遮罩也能关闭。
    <dialog
      ref={dialog}
      aria-labelledby="ensemble-picker-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current!.close();
      }}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-xl overflow-hidden rounded-t-[2rem] bg-[#fff8f4] p-0 text-ink shadow-xl ring-1 ring-white backdrop:bg-ink/30 backdrop:backdrop-blur-sm sm:my-auto sm:rounded-[2rem]"
    >
      <div className="flex h-[min(82dvh,42rem)] flex-col">
        <header className="shrink-0 px-5 pt-4 pb-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="ensemble-picker-title" className="text-xl font-black">
              {t("ensemble.choose")}
            </h2>
            <button
              type="button"
              onClick={() => dialog.current!.close()}
              className="rounded-full bg-white px-4 py-2 text-sm font-black shadow-sm transition hover:bg-ink hover:text-white"
            >
              {multiple ? t("ensemble.done", { count: excluded.length }) : t("common.close")}
            </button>
          </div>
          <label className="flex items-center gap-2 rounded-full bg-white px-4 ring-1 ring-[#f0d9c8] focus-within:ring-2 focus-within:ring-peach">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              className="size-5 text-ink/55"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m16 16 5 5" />
            </svg>
            <input
              type="search"
              aria-label={t("library.search")}
              value={query}
              placeholder={t("library.placeholder")}
              className="min-w-0 flex-1 py-2.5 text-base font-bold placeholder:text-ink/45 focus-visible:outline-none!"
              onChange={(event) => {
                setQuery(event.target.value);
                resetList();
              }}
            />
          </label>
          <div className="mt-3 inline-flex rounded-full bg-white/80 p-1 ring-1 ring-white">
            {([undefined, "recorder", "guitar"] as const).map((id) => (
              <button
                key={id ?? "all"}
                type="button"
                aria-pressed={id === instrument}
                onClick={() => {
                  setInstrument(id);
                  resetList();
                }}
                className="rounded-full px-4 py-1.5 text-sm font-black text-ink/70 transition hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
              >
                {id ? t(`${id}.name`) : t("common.all")}
              </button>
            ))}
          </div>
        </header>
        <div
          ref={list}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <LibraryStatus library={library} />
          {Object.values(groups).every((items) => !items.length) && library.state === "ready" && (
            <p className="py-10 text-center text-sm font-bold text-ink/60">
              {t("library.noMatches")}
            </p>
          )}
          {(["station", "linked", "reverse", "same", "library"] as const).map(
            (group) =>
              groups[group].length > 0 && (
                <section key={group} className="mb-4">
                  <h3 className="px-2 py-2 text-xs font-black text-ink/65">
                    {group === "library"
                      ? t(query.trim() ? "library.results" : "library.title")
                      : t(`ensemble.${group}`)}
                  </h3>
                  <ul className="space-y-2">
                    {groups[group].map((song) => {
                      const playing = audition?.id === song.id;
                      return (
                        <li
                          key={song.id}
                          className="rounded-2xl bg-white/90 px-3 py-2 ring-1 ring-white"
                        >
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (playing) {
                                  setAudition(null);
                                  return;
                                }
                                void prepareAudio();
                                setAudition(song);
                              }}
                              aria-label={t(playing ? "ensemble.stopSample" : "ensemble.sample", {
                                title: song.title,
                              })}
                              aria-pressed={playing}
                              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-cream text-[#a95329] transition hover:bg-peach/40 aria-pressed:bg-peach aria-pressed:text-white"
                            >
                              <svg
                                className="size-4 fill-current"
                                viewBox="0 0 16 16"
                                aria-hidden="true"
                              >
                                {playing ? (
                                  <rect x="2" y="2" width="12" height="12" rx="2" />
                                ) : (
                                  <path d="M3 2q0-2 2-1l10 6q1 1 0 2L5 15q-2 1-2-1Z" />
                                )}
                              </svg>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAudition(null);
                                onSelect(song);
                              }}
                              aria-label={t("ensemble.addTitle", { title: song.title })}
                              className="group flex min-w-0 flex-1 items-center gap-2 rounded-xl py-1"
                            >
                              <SongSummary song={song} />
                              <span
                                aria-hidden="true"
                                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink/5 text-xl font-black transition group-hover:bg-ink group-hover:text-white"
                              >
                                +
                              </span>
                            </button>
                          </div>
                          {playing && <Audition song={song} onEnd={() => setAudition(null)} />}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ),
          )}
        </div>
      </div>
    </dialog>
  );
}
