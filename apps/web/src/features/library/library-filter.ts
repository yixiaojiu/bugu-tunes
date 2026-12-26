import { INSTRUMENTS, type InstrumentId } from "@/features/sheet/notation";
import type { SongSummary } from "./saved-songs";

export type LibrarySourceFilter = "all" | "bugu" | "player";
export const LIBRARY_SORTS = ["default", "published", "updated", "difficulty", "bpm"] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];

export interface LibraryFilterState {
  query: string;
  source: LibrarySourceFilter;
  difficulty: SongSummary["difficulty"];
  tag: string;
  instrument: InstrumentId | undefined;
  ensemble: boolean;
  blueprint: boolean;
  favorites: boolean;
  sort: LibrarySort;
  page: number;
  expanded: boolean;
}

export const DEFAULT_LIBRARY_FILTER: LibraryFilterState = {
  query: "",
  source: "all",
  difficulty: undefined,
  tag: "",
  instrument: undefined,
  ensemble: false,
  blueprint: false,
  favorites: false,
  sort: "default",
  page: 1,
  expanded: false,
};

const STORAGE_KEY = "bugu-tunes:library-filter";

function parseSource(raw: string | null): LibrarySourceFilter {
  if (raw === "bugu" || raw === "player") {
    return raw;
  }
  return "all";
}

function parseDifficulty(raw: string | null): SongSummary["difficulty"] {
  if (raw === "1") return 1;
  if (raw === "2") return 2;
  if (raw === "3") return 3;
  return undefined;
}

function parseInstrument(raw: string | null): InstrumentId | undefined {
  if (raw === null) return undefined;
  return INSTRUMENTS.find((item) => item === raw);
}

/** 从 URL query string 解析首页筛选状态。 */
export function parseLibraryFilter(search: string): LibraryFilterState {
  const params = new URLSearchParams(search);
  const instrument = parseInstrument(params.get("instrument"));
  const page = Number(params.get("page"));
  return {
    query: params.get("q") ?? "",
    source: parseSource(params.get("source")),
    difficulty: parseDifficulty(params.get("difficulty")),
    tag: params.get("tag") ?? "",
    instrument,
    ensemble: instrument !== "music_tiles" && params.get("ensemble") === "1",
    blueprint: instrument === "music_tiles" && params.get("blueprint") === "1",
    favorites: params.get("favorites") === "1",
    sort: LIBRARY_SORTS.find((s) => s === params.get("sort")) ?? "default",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    expanded: params.get("expanded") === "1",
  };
}

/** 将首页筛选状态序列化为 `?a=1&b=2`（空筛选返回 `""`）。 */
export function serializeLibraryFilter(state: LibraryFilterState): string {
  const params = new URLSearchParams();
  if (state.query !== "") {
    params.set("q", state.query);
  }
  if (state.source !== "all") {
    params.set("source", state.source);
  }
  if (state.difficulty !== undefined) {
    params.set("difficulty", String(state.difficulty));
  }
  if (state.tag !== "") {
    params.set("tag", state.tag);
  }
  if (state.instrument !== undefined) {
    params.set("instrument", state.instrument);
  }
  if (state.ensemble) params.set("ensemble", "1");
  if (state.blueprint) params.set("blueprint", "1");
  if (state.favorites) params.set("favorites", "1");
  if (state.sort !== "default") params.set("sort", state.sort);
  if (state.expanded) params.set("expanded", "1");
  if (state.page > 1) params.set("page", String(state.page));
  const encoded = params.toString();
  return encoded === "" ? "" : `?${encoded}`;
}

export function readStoredLibrarySearch(): string {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeStoredLibrarySearch(search: string): void {
  try {
    if (search === "") {
      sessionStorage.removeItem(STORAGE_KEY);
    } else {
      sessionStorage.setItem(STORAGE_KEY, search);
    }
  } catch {
    // 隐私模式或存储受限时忽略。
  }
}
