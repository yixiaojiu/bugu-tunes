"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fetchCommunitySongs, isCommunityApiEnabled } from "@/features/community/api";
import { INSTRUMENT_GUIDE_LIST, type InstrumentId } from "@/features/guide/guides";
import { SongCard } from "@/features/sheet/song-card";
import { RecentSongs } from "./recent-songs";
import { type PublishedSongSummary, songSummary, type SongSummary } from "./saved-songs";
import {
  DIFFICULTIES,
  dailySongOrder,
  LATEST_COUNT,
  mergeSongs,
  PREVIEW_SIZE,
  searchSongs,
} from "./song-search";

const SOURCES: Record<string, string> = {
  all: "全部来源",
  bugu: "布谷整理",
  player: "玩家投稿",
};
const FILTER_CLASS =
  "max-w-26 bg-white/70 ring-1 ring-white hover:bg-white data-[state=open]:bg-white min-[390px]:max-w-32";

export function SongLibrary({ staticSongs }: { staticSongs: PublishedSongSummary[] }) {
  const apiEnabled = isCommunityApiEnabled();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("all");
  const [difficulty, setDifficulty] = useState<SongSummary["difficulty"]>();
  const [tag, setTag] = useState("");
  const [instrument, setInstrument] = useState<InstrumentId>();
  const [expanded, setExpanded] = useState(false);
  const [community, setCommunity] = useState<PublishedSongSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState(0);

  // 静态导出的页面在浏览器中按北京时间确定当天的展示顺序，浏览期间不重排。
  useLayoutEffect(() => {
    setDay(Math.floor((Date.now() + 8 * 60 * 60 * 1000) / 86_400_000));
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
            aria-label="搜索曲库"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="曲名、作者、标签"
            title="搜索曲名、作者、出处或标签"
            className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base font-bold placeholder:text-ink/55 max-sm:placeholder:text-sm focus-visible:outline-none!"
          />
          <Select value={source} onValueChange={setSource}>
            <span aria-hidden className="h-6 w-px shrink-0 bg-ink/15 sm:mr-1" />
            <SelectTrigger
              aria-label="曲谱来源"
              className="-mr-2 hover:bg-cream data-[state=open]:bg-cream"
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
          <div className="flex rounded-full bg-white/60 p-1 text-sm font-black ring-1 ring-white">
            {([undefined, 1, 2, 3] as const).map((level) => (
              <button
                key={level ?? "all"}
                type="button"
                aria-pressed={difficulty === level}
                onClick={() => setDifficulty(level)}
                className="rounded-full px-1.5 py-1.5 text-ink/70 transition hover:text-ink aria-pressed:bg-ink aria-pressed:text-white min-[360px]:px-3 sm:px-4"
              >
                {level ? DIFFICULTIES[level] : "全部"}
              </button>
            ))}
          </div>
          <Select value={tag} onValueChange={setTag}>
            <SelectTrigger aria-label="曲谱标签" className={FILTER_CLASS}>
              <SelectValue placeholder="全部标签">{tag}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">全部标签</SelectItem>
              {tags.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {INSTRUMENT_GUIDE_LIST.length > 1 && (
            <Select
              value={instrument ?? ""}
              onValueChange={(value) =>
                setInstrument(INSTRUMENT_GUIDE_LIST.find((guide) => guide.id === value)?.id)
              }
            >
              <SelectTrigger aria-label="乐器" className={FILTER_CLASS}>
                <SelectValue placeholder="全部乐器" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">全部乐器</SelectItem>
                {INSTRUMENT_GUIDE_LIST.map((guide) => (
                  <SelectItem key={guide.id} value={guide.id}>
                    {guide.name}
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
            {searching ? "搜索结果" : "曲库"}
            {(!waiting || error === null) && (
              <span
                aria-live="polite"
                className="rounded-full bg-white/60 px-2.5 py-1 text-xs text-ink/70"
              >
                {waiting ? "加载站内投稿…" : `${results.length} 首`}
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
              清空筛选
            </button>
          ) : (
            apiEnabled && (
              <Link href="/create" className="text-sm font-bold text-ink/70 hover:text-ink">
                投稿谱面 →
              </Link>
            )
          )}
        </div>
        {waiting && error !== null && (
          <p role="alert" className="mb-4 text-center text-sm font-bold text-[#aa2852]">
            站内投稿加载失败，{error}
            <button className="ml-3 underline" onClick={() => setError(null)}>
              重试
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
          <p className="rounded-3xl bg-white/60 p-8 text-center font-bold text-ink/70">
            没有找到匹配的曲谱，试试其他关键词或放宽筛选条件。
          </p>
        )}
        {!searching && results.length > PREVIEW_SIZE && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="mx-auto mt-5 block rounded-full bg-white/75 px-5 py-2 text-sm font-black text-ink/80 transition hover:bg-white"
          >
            {expanded ? "收起曲库 ↑" : waiting ? "展开曲库 ↓" : `展开全部 ${results.length} 首 ↓`}
          </button>
        )}
      </section>

      {!searching && <RecentSongs />}
    </>
  );
}
