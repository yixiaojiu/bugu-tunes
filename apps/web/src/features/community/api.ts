import type {
  AdminReviewRequest,
  AdminReviewResponse,
  AdminSubmissionItem,
  AdminSubmissionsResponse,
  CommunitySong,
  CreateSubmissionRequest,
  CreateSubmissionResponse,
  OwnerCredential,
  OwnerLookupResponse,
  OwnerSongStatus,
  PublicSongDetailResponse,
  PublicSongsResponse,
  SubmissionStatus,
  UpdateSongRequest,
  UpdateSongResponse,
} from "@bugu-tunes/shared";

export interface ResolvedApiConfig {
  enabled: boolean;
  /** 空字符串表示走同域相对路径（/api/v1/...），非空为不含尾部斜杠的源地址。 */
  baseUrl: string;
}

/**
 * 解析 NEXT_PUBLIC_API_BASE_URL：
 * - 未设置或空字符串：关闭社区 API（降级为纯静态站）
 * - "/"：开启同域模式（Cloudflare Pages 同域 _worker.js，走 /api/v1/...）
 * - 完整 URL（如 http://localhost:8787 或 https://api.xxx）：走独立后端域名
 */
export function resolveApiConfig(raw: string | undefined): ResolvedApiConfig {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") {
    return { enabled: false, baseUrl: "" };
  }
  if (trimmed === "/") {
    return { enabled: true, baseUrl: "" };
  }
  return { enabled: true, baseUrl: trimmed.replace(/\/+$/, "") };
}

const API_CONFIG = resolveApiConfig(process.env.NEXT_PUBLIC_API_BASE_URL);

export const API_BASE_URL = API_CONFIG.baseUrl;

export const TURNSTILE_SITE_KEY = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "").trim();

export function isCommunityApiEnabled(): boolean {
  return API_CONFIG.enabled;
}

// --- 前端社区曲库会话缓存（内存 + sessionStorage，TTL 5 分钟，切页 0 请求） ---

const SONGS_CACHE_STORAGE_KEY = "bugu-tunes:community-songs-cache:v1";
const SONGS_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedSongsEntry {
  songs: CommunitySong[];
  expiresAt: number;
}

let memorySongsCache: CachedSongsEntry | null = null;
let inFlightSongsRequest: Promise<CommunitySong[]> | null = null;

function readSongsCache(nowMs: number): CommunitySong[] | null {
  if (memorySongsCache !== null && memorySongsCache.expiresAt > nowMs) {
    return memorySongsCache.songs;
  }
  if (typeof sessionStorage === "undefined") {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(SONGS_CACHE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<CachedSongsEntry>;
    if (
      Array.isArray(parsed.songs) &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > nowMs
    ) {
      memorySongsCache = { songs: parsed.songs, expiresAt: parsed.expiresAt };
      return parsed.songs;
    }
    sessionStorage.removeItem(SONGS_CACHE_STORAGE_KEY);
  } catch {
    return null;
  }
  return null;
}

function writeSongsCache(songs: CommunitySong[], nowMs: number): void {
  const entry: CachedSongsEntry = {
    songs,
    expiresAt: nowMs + SONGS_CACHE_TTL_MS,
  };
  memorySongsCache = entry;
  if (typeof sessionStorage !== "undefined") {
    try {
      sessionStorage.setItem(SONGS_CACHE_STORAGE_KEY, JSON.stringify(entry));
    } catch {
      // 隐私模式或存储空间满时仅保留内存缓存，不影响正常展示
    }
  }
}

export function invalidateCommunitySongsCache(): void {
  memorySongsCache = null;
  inFlightSongsRequest = null;
  if (typeof sessionStorage !== "undefined") {
    try {
      sessionStorage.removeItem(SONGS_CACHE_STORAGE_KEY);
    } catch {
      // 忽略存储异常
    }
  }
}

function buildApiUrl(path: string): string {
  return `${API_CONFIG.baseUrl}${path}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!isCommunityApiEnabled()) {
    throw new Error("当前未配置社区投稿后端地址");
  }
  const response = await fetch(buildApiUrl(path), init);
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : `请求失败（HTTP ${response.status}）`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchCommunitySongs(options?: { force?: boolean }): Promise<CommunitySong[]> {
  if (!isCommunityApiEnabled()) {
    return [];
  }
  const force = options?.force === true;
  const nowMs = Date.now();

  if (!force) {
    const cached = readSongsCache(nowMs);
    if (cached !== null) {
      return cached;
    }
    if (inFlightSongsRequest !== null) {
      return inFlightSongsRequest;
    }
  }

  const request = requestJson<PublicSongsResponse>("/api/v1/songs")
    .then((data) => {
      writeSongsCache(data.songs, Date.now());
      return data.songs;
    })
    .finally(() => {
      if (inFlightSongsRequest === request) {
        inFlightSongsRequest = null;
      }
    });

  inFlightSongsRequest = request;
  return request;
}

export async function fetchCommunitySong(songId: string): Promise<CommunitySong | null> {
  if (!isCommunityApiEnabled()) {
    return null;
  }

  // 优先复用首页已缓存的社区曲库，玩家从首页点进曲谱时 0 网络请求
  const cachedList = readSongsCache(Date.now());
  if (cachedList !== null) {
    const foundInCache = cachedList.find((item) => item.id === songId);
    if (foundInCache !== undefined) {
      return foundInCache;
    }
  }

  const response = await fetch(buildApiUrl(`/api/v1/songs/${encodeURIComponent(songId)}`));
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`加载谱面失败（HTTP ${response.status}）`);
  }
  const data = (await response.json()) as PublicSongDetailResponse;
  return data.song;
}

export async function createCommunitySubmission(
  payload: CreateSubmissionRequest,
): Promise<CreateSubmissionResponse> {
  return requestJson<CreateSubmissionResponse>("/api/v1/submissions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function fetchOwnerSongStatus(
  songId: string,
  editToken: string,
): Promise<OwnerSongStatus> {
  return requestJson<OwnerSongStatus>(`/api/v1/owner/songs/${encodeURIComponent(songId)}`, {
    headers: { "X-Edit-Token": editToken },
  });
}

export async function lookupOwnerSongs(credentials: OwnerCredential[]): Promise<OwnerSongStatus[]> {
  if (!isCommunityApiEnabled() || credentials.length === 0) {
    return [];
  }
  const data = await requestJson<OwnerLookupResponse>("/api/v1/owner/lookup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credentials }),
  });
  return data.items;
}

export async function submitCommunityRevision(
  songId: string,
  editToken: string,
  payload: UpdateSongRequest,
): Promise<UpdateSongResponse> {
  return requestJson<UpdateSongResponse>(`/api/v1/songs/${encodeURIComponent(songId)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Edit-Token": editToken,
    },
    body: JSON.stringify(payload),
  });
}

export async function takedownCommunitySong(songId: string, editToken: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/api/v1/songs/${encodeURIComponent(songId)}`, {
    method: "DELETE",
    headers: { "X-Edit-Token": editToken },
  });
  invalidateCommunitySongsCache();
}

export async function adminListSubmissions(
  adminSecret: string,
  status: SubmissionStatus | "all",
): Promise<AdminSubmissionItem[]> {
  const data = await requestJson<AdminSubmissionsResponse>(
    `/api/v1/admin/submissions?status=${encodeURIComponent(status)}`,
    {
      headers: { Authorization: `Bearer ${adminSecret}` },
    },
  );
  return data.submissions;
}

export async function adminReviewSubmission(
  adminSecret: string,
  submissionId: string,
  payload: AdminReviewRequest,
): Promise<AdminReviewResponse> {
  const result = await requestJson<AdminReviewResponse>(
    `/api/v1/admin/submissions/${encodeURIComponent(submissionId)}/review`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminSecret}`,
      },
      body: JSON.stringify(payload),
    },
  );
  if (payload.decision === "approve") {
    invalidateCommunitySongsCache();
  }
  return result;
}

export async function adminTakedownSong(adminSecret: string, songId: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/api/v1/admin/songs/${encodeURIComponent(songId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${adminSecret}` },
  });
  invalidateCommunitySongsCache();
}
