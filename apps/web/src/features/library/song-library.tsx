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
import { availablePartners, partnerIds } from "@/features/ensemble/ensemble";
import { loadRecorderSamples } from "@/features/sheet/audio";
import { INSTRUMENTS } from "@/features/sheet/notation";
import { SongCard } from "@/features/sheet/song-card";
import { useFavorites } from "./favorite-button";
import {
  DEFAULT_LIBRARY_FILTER,
  LIBRARY_SORTS,
  type LibraryFilterState,
  type LibrarySort,
  type LibrarySourceFilter,
  parseLibraryFilter,
  readStoredLibrarySearch,
  serializeLibraryFilter,
  writeStoredLibrarySearch,
} from "./library-filter";
import { RecentSongs } from "./recent-songs";
import { type PublishedSongSummary, songSummary } from "./saved-songs";
import {
  DIFFICULTIES,
  LATEST_COUNT,
  mergeSongs,
  orderLibrary,
  PREVIEW_SIZE,
  searchSongs,
} from "./song-search";

const PAGE_SIZE = 24;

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
  const [filters, setFilters] = useState(DEFAULT_LIBRARY_FILTER);
  const {
    query,
    source,
    difficulty,
    tag,
    instrument,
    ensemble,
    blueprint,
    favorites,
    sort,
    expanded,
    page,
  } = filters;
  const tiles = instrument === "music_tiles";
  const saved = useFavorites();
  const searchArea = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const sortLabels: Record<LibrarySort, string> = {
    default: query.trim() ? t("library.relevance") : t("library.recommended"),
    published: t("library.published"),
    updated: t("library.updated"),
    difficulty: t("library.byDifficulty"),
    bpm: t("library.bySpeed"),
  };
  function update(patch: Partial<LibraryFilterState>) {
    setFilters((current) => ({ ...current, ...patch, expanded: false, page: 1 }));
  }
  function selectTag(name: string) {
    update({ tag: name });
    searchArea.current?.scrollIntoView({ block: "start" });
  }
  const [community, setCommunity] = useState<PublishedSongSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState(0);

  // 不阻塞曲库渲染，进入曲谱时可直接复用已解码的音色。
  useEffect(() => {
    void loadRecorderSamples();
  }, []);

  // 静态导出的页面在浏览器中按北京时间确定当天的展示顺序，并恢复离开曲库前的筛选条件。
  useLayoutEffect(() => {
    setDay(Math.floor((Date.now() + 8 * 60 * 60 * 1000) / 86_400_000));
    setFilters(parseLibraryFilter(window.location.search || readStoredLibrarySearch()));
    const handlePopState = () => setFilters(parseLibraryFilter(window.location.search));
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // 静态首屏未恢复筛选前，不覆盖浏览器里的查询条件。
  useEffect(() => {
    if (!day) return;
    const search = serializeLibraryFilter(filters);
    writeStoredLibrarySearch(search);
    if (window.location.search !== search) {
      window.history.replaceState(window.history.state, "", search || window.location.pathname);
    }
  }, [filters, day]);

  const searching = Boolean(
    query.trim() || difficulty || tag || instrument || source !== "all" || ensemble || favorites,
  );
  const preview = !searching && sort === "default" && !expanded;
  const hasCommunityPartner = useMemo(() => {
    const ids = new Set(staticSongs.map((song) => song.id));
    return staticSongs.some((song) => partnerIds(song).some((id) => !ids.has(id)));
  }, [staticSongs]);
  const includeCommunity = apiEnabled && (source !== "bugu" || hasCommunityPartner);

  // 首页混排需要站内投稿，后台标签页等到可见再加载。搜索和轮换只读已加载的数据。
  useEffect(() => {
    if (!day || !includeCommunity || community !== null || error !== null) return;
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
  }, [day, includeCommunity, community, error]);

  const songs = useMemo(() => mergeSongs(staticSongs, community), [staticSongs, community]);
  // 先按完整曲库判断组合可用性，筛掉伴奏的乐器或来源不会让主奏失去合奏标记。
  const paired = useMemo(() => {
    const available = availablePartners(songs);
    return new Set(
      songs
        .filter((song) => partnerIds(song).some((id) => available.has(id)))
        .map((song) => song.id),
    );
  }, [songs]);
  const results = useMemo(() => {
    const ids = favorites ? new Set(saved.map((s) => s.id)) : null;
    const matches = searchSongs(
      songs.filter(
        (s) =>
          (!ensemble || paired.has(s.id)) &&
          (!blueprint || s.hasBlueprint) &&
          (!ids || ids.has(s.id)),
      ),
      query,
      { source: source === "all" ? undefined : source, difficulty, tag, instrument },
    );
    return orderLibrary(matches, sort, query, day);
  }, [
    songs,
    paired,
    saved,
    favorites,
    ensemble,
    blueprint,
    query,
    source,
    difficulty,
    tag,
    instrument,
    sort,
    day,
  ]);
  const waiting = includeCommunity && community === null;
  const limit = preview ? PREVIEW_SIZE : page * PAGE_SIZE;
  const hasMore = results.length > limit;

  useEffect(() => {
    if (preview || !hasMore) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setFilters((current) =>
            current === filters ? { ...current, page: current.page + 1 } : current,
          );
        }
      },
      { rootMargin: "0px 0px 480px" },
    );
    observer.observe(more.current!);
    return () => observer.disconnect();
  }, [preview, hasMore, filters]);

  return (
    <>
      <div ref={searchArea} className="mx-auto mb-8 max-w-2xl scroll-mt-4">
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
            onChange={(event) => update({ query: event.target.value })}
            placeholder={t("library.placeholder")}
            title={t("library.searchHint")}
            className="min-w-0 flex-1 bg-transparent px-2 sm:px-3 py-2 text-base font-bold placeholder:text-ink/55 placeholder:text-xs min-[390px]:placeholder:text-sm sm:placeholder:text-base focus-visible:outline-none!"
          />
          <span aria-hidden className="h-6 w-px shrink-0 bg-ink/15 sm:mr-1" />
          <Select
            value={instrument ?? "all"}
            onValueChange={(value) => {
              const next = INSTRUMENTS.find((id) => id === value);
              update({
                instrument: next,
                ensemble: next !== "music_tiles" && ensemble,
                blueprint: next === "music_tiles" && blueprint,
              });
            }}
          >
            <SelectTrigger
              aria-label={t("library.instrument")}
              className="-mr-2 max-sm:text-xs hover:bg-cream data-[state=open]:bg-cream"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("library.instruments")}</SelectItem>
              {INSTRUMENTS.map((id) => (
                <SelectItem key={id} value={id}>
                  {t(`${id}.name`)}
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
                onClick={() => update({ difficulty: level })}
                className="rounded-full px-1.5 py-1.5 text-ink/70 transition hover:text-ink aria-pressed:bg-ink aria-pressed:text-white min-[360px]:px-2 sm:px-4"
              >
                {level ? t(DIFFICULTIES[level]) : t("common.all")}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 max-[360px]:gap-1.5 sm:gap-3">
            <button
              type="button"
              aria-pressed={tiles ? blueprint : ensemble}
              onClick={() => update(tiles ? { blueprint: !blueprint } : { ensemble: !ensemble })}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/70 px-3 max-[360px]:px-2 max-[360px]:gap-1 text-sm font-black text-[#76519f] ring-1 ring-white transition hover:bg-white aria-pressed:bg-[#77559f] aria-pressed:text-white max-sm:text-xs"
            >
              {tiles ? (
                <svg
                  aria-hidden
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="size-4"
                >
                  <path d="M8 3 5 17m10-14-3 14M3 7h15M2 13h15" />
                </svg>
              ) : (
                <span aria-hidden className="text-base">
                  ♫
                </span>
              )}
              {tiles ? t("library.blueprint") : t("ensemble.filter")}
            </button>
            <button
              type="button"
              aria-pressed={favorites}
              onClick={() => update({ favorites: !favorites })}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/70 px-3 max-[360px]:px-2 max-[360px]:gap-1 text-sm font-black text-[#ac4069] ring-1 ring-white transition hover:bg-white aria-pressed:bg-[#bc486f] aria-pressed:text-white max-sm:text-xs"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
                <path d="M12 21C9 18.7 2 14 2 8.4a5.6 5.6 0 0 1 10-3.3 5.6 5.6 0 0 1 10 3.3C22 14 15 18.7 12 21Z" />
              </svg>
              {t("library.savedOnly")}
            </button>
            <Select
              value={source}
              onValueChange={(value) => update({ source: value as LibrarySourceFilter })}
            >
              <SelectTrigger aria-label={t("library.source")} className={FILTER_CLASS}>
                <SelectValue>
                  {source === "all" ? t("library.sourceShort") : SOURCES[source]}
                </SelectValue>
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
          {tag && (
            <button
              type="button"
              className="rounded-full bg-ink px-3 py-2 text-sm font-bold text-white wrap-anywhere"
              onClick={() => update({ tag: "" })}
            >
              #{tag} ×
            </button>
          )}
        </div>
      </div>

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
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
          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            {searching ? (
              <button
                className="text-sm font-bold text-ink/65 hover:text-ink"
                onClick={() => setFilters(DEFAULT_LIBRARY_FILTER)}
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
            <Select value={sort} onValueChange={(value) => update({ sort: value as LibrarySort })}>
              <SelectTrigger
                size="sm"
                aria-label={t("library.sort")}
                className="bg-white/70 ring-1 ring-white hover:bg-white"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LIBRARY_SORTS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {sortLabels[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
            {results.slice(0, limit).map((song, index) => (
              <SongCard
                key={song.id}
                song={song}
                index={index}
                onTag={selectTag}
                latest={
                  !searching &&
                  !waiting &&
                  (sort === "default" || sort === "published") &&
                  index < LATEST_COUNT
                }
                paired={paired.has(song.id)}
                prefetch={!searching && !waiting && index === 0}
              />
            ))}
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
            {favorites && !saved.length
              ? t("library.emptyFavorites")
              : ensemble && !paired.size
                ? t("ensemble.empty")
                : t("library.noMatches")}
          </p>
        )}
        {(hasMore || expanded) && (
          <button
            ref={more}
            type="button"
            onClick={() =>
              setFilters({
                ...filters,
                expanded: preview || (expanded && hasMore),
                page: preview || !hasMore ? 1 : page + 1,
              })
            }
            className="mx-auto mt-5 block rounded-full bg-white/75 px-5 py-2 text-sm font-black text-ink/80 transition hover:bg-white"
          >
            {hasMore ? t("library.expand") : t("library.collapse")}
          </button>
        )}
      </section>

      {!searching && (preview || !hasMore) && <RecentSongs paired={paired} onTag={selectTag} />}
    </>
  );
}
