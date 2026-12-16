import { INSTRUMENTS, type InstrumentId } from "@/features/sheet/notation";
import type { SongSummary } from "./saved-songs";

export type LibrarySourceFilter = "all" | "bugu" | "player";

export interface LibraryFilterState {
  query: string;
  source: LibrarySourceFilter;
  difficulty: SongSummary["difficulty"];
  tag: string;
  instrument: InstrumentId | undefined;
  expanded: boolean;
}

export const DEFAULT_LIBRARY_FILTER: LibraryFilterState = {
  query: "",
  source: "all",
  difficulty: undefined,
  tag: "",
  instrument: undefined,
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
  return {
    query: params.get("q") ?? "",
    source: parseSource(params.get("source")),
    difficulty: parseDifficulty(params.get("difficulty")),
    tag: params.get("tag") ?? "",
    instrument: parseInstrument(params.get("instrument")),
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
  const hasFilter =
    state.query.trim() !== "" ||
    state.source !== "all" ||
    state.difficulty !== undefined ||
    state.tag !== "" ||
    state.instrument !== undefined;
  if (!hasFilter && state.expanded) {
    params.set("expanded", "1");
  }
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
