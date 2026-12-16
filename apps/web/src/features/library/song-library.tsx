"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fetchCommunitySongs, isCommunityApiEnabled } from "@/features/community/api";
import { loadRecorderSamples } from "@/features/sheet/audio";
import { INSTRUMENTS, type InstrumentId } from "@/features/sheet/notation";
import { SongCard } from "@/features/sheet/song-card";
import {
  type LibrarySourceFilter,
  parseLibraryFilter,
  readStoredLibrarySearch,
  serializeLibraryFilter,
  writeStoredLibrarySearch,
} from "./library-filter";
import { RecentSongs } from "./recent-songs";
import { type PublishedSongSummary, type SongSummary, songSummary } from "./saved-songs";
import {
  DIFFICULTIES,
  dailySongOrder,
  LATEST_COUNT,
  mergeSongs,
  PREVIEW_SIZE,
  searchSongs,
} from "./song-search";

export function SongLibrary({ staticSongs }: { staticSongs: PublishedSongSummary[] }) {
  const { t } = useTranslation();
  const SOURCES: Record<string, string> = {
    all: t("library.sources"),
    bugu: t("library.bugu"),
    player: t("library.player"),
  };
  const FILTER_CLASS =
    "max-w-32 bg-white/70 ring-1 ring-white hover:bg-white data-[state=open]:bg-white max-sm:text-xs";
  const apiEnabled = isCommunityApiEnabled();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<LibrarySourceFilter>("all");
  const [difficulty, setDifficulty] = useState<SongSummary["difficulty"]>();
  const [tag, setTag] = useState("");
  const [instrument, setInstrument] = useState<InstrumentId>();
  const [expanded, setExpanded] = useState(false);
  const [community, setCommunity] = useState<PublishedSongSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState(0);
  const filterHydratedRef = useRef(false);

  // 不阻塞曲库渲染，进入曲谱时可直接复用已解码的音色。
  useEffect(() => {
    void loadRecorderSamples();
  }, []);

  // 静态导出的页面在浏览器中按北京时间确定当天的展示顺序，并恢复离开曲库前的筛选条件。
  useLayoutEffect(() => {
    setDay(Math.floor((Date.now() + 8 * 60 * 60 * 1000) / 86_400_000));
    const initialSearch = window.location.search || readStoredLibrarySearch();
    if (initialSearch !== "") {
      const restored = parseLibraryFilter(initialSearch);
      setQuery(restored.query);
      setSource(restored.source);
      setDifficulty(restored.difficulty);
      setTag(restored.tag);
      setInstrument(restored.instrument);
      setExpanded(restored.expanded);
      const normalized = serializeLibraryFilter(restored);
      writeStoredLibrarySearch(normalized);
      if (window.location.search !== normalized) {
        window.history.replaceState(
          window.history.state,
          "",
          normalized || window.location.pathname,
        );
      }
    }
    filterHydratedRef.current = true;
  }, []);

  // 筛选条件实时同步到 URL 与 sessionStorage，从歌曲页返回后自动保留。
  useEffect(() => {
    if (!filterHydratedRef.current) {
      return;
    }
    const nextSearch = serializeLibraryFilter({
      query,
      source,
      difficulty,
      tag,
      instrument,
      expanded,
    });
    writeStoredLibrarySearch(nextSearch);
    if (window.location.search !== nextSearch) {
      window.history.replaceState(window.history.state, "", nextSearch || window.location.pathname);
    }
  }, [difficulty, expanded, instrument, query, source, tag]);

  // 支持浏览器前进/后退时同步筛选条件。
  useEffect(() => {
    const handlePopState = () => {
      const next = parseLibraryFilter(window.location.search);
      setQuery(next.query);
      setSource(next.source);
      setDifficulty(next.difficulty);
      setTag(next.tag);
      setInstrument(next.instrument);
      setExpanded(next.expanded);
      writeStoredLibrarySearch(serializeLibraryFilter(next));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const searching = Boolean(query.trim() || difficulty || tag || instrument || source !== "all");
  const includeCommunity = apiEnabled && source !== "bugu";

  // 首页混排需要站内投稿，后台标签页等到可见再加载。搜索和轮换只读已加载的数据。
  useEffect(() => {
    if (!includeCommunity || community !== null || error !== null) return;
    async function loadCommunity() {
      try {
        const songs = await fetchCommunitySongs();
        setCommunity(songs.map((song) => songSummary({ ...song, source: "player" })));
      } catch (err) {
        setError((err as Error).message);
      }
    }
    if (!document.hidden) {
      void loadCommunity();
      return;
    }
    document.addEventListener("visibilitychange", loadCommunity, { once: true });
    return () => document.removeEventListener("visibilitychange", loadCommunity);
  }, [includeCommunity, community, error]);

  const songs = useMemo(() => mergeSongs(staticSongs, community), [staticSongs, community]);
  const tags = useMemo(
    () => Array.from(new Set(songs.flatMap((song) => song.tags ?? []))),
    [songs],
  );
  const results = searching
    ? searchSongs(songs, query, {
        source: source === "all" ? undefined : source,
        difficulty,
        tag,
        instrument,
      })
    : dailySongOrder(songs, day);
  const waiting = includeCommunity && community === null;

  return (
    <>
      <div className="mx-auto mb-8 max-w-2xl">
        <div className="flex items-center rounded-full bg-white px-4 py-2 shadow-[0_4px_0_#69446514] ring-2 ring-white/70 focus-within:ring-peach sm:px-5">
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="size-5 shrink-0 text-ink/60"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" />
          </svg>
          <input
            type="search"
            aria-label={t("library.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("library.placeholder")}
            title={t("library.searchHint")}
            className="min-w-0 flex-1 bg-transparent px-2 sm:px-3 py-2 text-base font-bold placeholder:text-ink/55 max-sm:placeholder:text-sm focus-visible:outline-none!"
          />
          <Select
            value={source}
            onValueChange={(value) =>
              setSource(value === "bugu" || value === "player" ? value : "all")
            }
          >
            <span aria-hidden className="h-6 w-px shrink-0 bg-ink/15 sm:mr-1" />
            <SelectTrigger
              aria-label={t("library.source")}
              className="-mr-2 max-sm:text-xs hover:bg-cream data-[state=open]:bg-cream"
            >
              <SelectValue>{SOURCES[source]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SOURCES).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <div className="flex rounded-full bg-white/60 p-1 text-xs min-[390px]:text-sm font-black ring-1 ring-white">
            {([undefined, 1, 2, 3] as const).map((level) => (
              <button
                key={level ?? "all"}
                type="button"
                aria-pressed={difficulty === level}
                onClick={() => setDifficulty(level)}
                className="rounded-full px-1.5 py-1.5 text-ink/70 transition hover:text-ink aria-pressed:bg-ink aria-pressed:text-white min-[360px]:px-2 sm:px-4"
              >
                {level ? t(DIFFICULTIES[level]) : t("common.all")}
              </button>
            ))}
          </div>
          <Select value={tag} onValueChange={setTag}>
            <SelectTrigger aria-label={t("library.tag")} className={FILTER_CLASS}>
              <SelectValue placeholder={t("library.tags")}>{tag}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">{t("library.tags")}</SelectItem>
              {tags.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {INSTRUMENTS.length > 1 && (
            <Select
              value={instrument ?? ""}
              onValueChange={(value) => setInstrument(INSTRUMENTS.find((id) => id === value))}
            >
              <SelectTrigger aria-label={t("library.instrument")} className={FILTER_CLASS}>
                <SelectValue placeholder={t("library.instruments")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t("library.instruments")}</SelectItem>
                {INSTRUMENTS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {t(`${id}.name`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-black">
            {searching ? t("library.results") : t("library.title")}
            {(!waiting || error === null) && (
              <span
                aria-live="polite"
                className="rounded-full bg-white/60 px-2.5 py-1 text-xs text-ink/70"
              >
                {waiting ? t("library.loading") : t("library.count", { count: results.length })}
              </span>
            )}
          </h2>
          {searching ? (
            <button
              className="text-sm font-bold text-ink/65 hover:text-ink"
              onClick={() => {
                setQuery("");
                setSource("all");
                setTag("");
                setDifficulty(undefined);
                setInstrument(undefined);
              }}
            >
              {t("library.clear")}
            </button>
          ) : (
            apiEnabled && (
              <Link href="/create" className="text-sm font-bold text-ink/70 hover:text-ink">
                {t("library.submit")}
              </Link>
            )
          )}
        </div>
        {waiting && error !== null && (
          <p role="alert" className="mb-4 text-center text-sm font-bold text-[#aa2852]">
            {t("library.failed")}
            {error}
            <button className="ml-3 underline" onClick={() => setError(null)}>
              {t("common.retry")}
            </button>
          </p>
        )}
        {results.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(searching || expanded ? results : results.slice(0, PREVIEW_SIZE)).map(
              (song, index) => (
                <SongCard
                  key={song.id}
                  song={song}
                  index={index}
                  latest={!searching && !waiting && index < LATEST_COUNT}
                  prefetch={!searching && !waiting && index === 0}
                />
              ),
            )}
          </div>
        )}
        {searching && !waiting && !results.length && (
          <p className="rounded-3xl bg-white/60 px-5 py-6 text-center font-bold text-ink/70">
            <Image
              src="/yuno/search.webp"
              alt=""
              width={96}
              height={96}
              unoptimized
              className="mx-auto mb-3"
            />
            {t("library.noMatches")}
          </p>
        )}
        {!searching && results.length > PREVIEW_SIZE && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="mx-auto mt-5 block rounded-full bg-white/75 px-5 py-2 text-sm font-black text-ink/80 transition hover:bg-white"
          >
            {expanded
              ? t("library.collapse")
              : waiting
                ? t("library.expand")
                : t("library.showAll", { count: results.length })}
          </button>
        )}
      </section>

      {!searching && <RecentSongs />}
    </>
  );
}
