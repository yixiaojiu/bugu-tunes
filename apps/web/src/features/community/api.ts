import type {
  AdminReviewRequest,
  AdminReviewResponse,
  AdminSubmissionItem,
  AdminSubmissionsResponse,
  AuthMeResponse,
  AuthResponse,
  AuthUser,
  CommunitySong,
  CreatorSongItem,
  CreatorSongsResponse,
  LoginRequest,
  PublicSongsResponse,
  RegisterRequest,
  SubmissionStatus,
  SubmitSongRequest,
  SubmitSongResponse,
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

export const AUTH_CHANGED_EVENT = "bugu-tunes:auth-changed";

export function notifyAuthChanged(user: AuthUser | null): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<AuthUser | null>(AUTH_CHANGED_EVENT, { detail: user }));
  }
}

// --- 前端社区曲库会话缓存（内存 + sessionStorage，TTL 5 分钟，切页 0 请求） ---

const SONGS_CACHE_STORAGE_KEY = "bugu-tunes:community-songs-cache:v2";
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
      // 隐私模式或存储空间满时仅保留内存缓存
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
  const response = await fetch(buildApiUrl(path), {
    credentials: "include",
    ...init,
  });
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

// --- 公开曲库（全量单一接口 + 双层缓存） ---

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

/** 从缓存的全量社区曲库中按 ID 查找，不再额外请求单曲接口。 */
export async function findCommunitySongById(songId: string): Promise<CommunitySong | null> {
  if (!isCommunityApiEnabled()) {
    return null;
  }
  const songs = await fetchCommunitySongs();
  return songs.find((item) => item.id === songId) ?? null;
}

// --- 账号认证 ---

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (!isCommunityApiEnabled()) {
    return null;
  }
  const data = await requestJson<AuthMeResponse>("/api/v1/auth/me");
  return data.user;
}

export async function registerAccount(payload: RegisterRequest): Promise<AuthUser> {
  const data = await requestJson<AuthResponse>("/api/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  notifyAuthChanged(data.user);
  return data.user;
}

export async function loginAccount(payload: LoginRequest): Promise<AuthUser> {
  const data = await requestJson<AuthResponse>("/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  notifyAuthChanged(data.user);
  return data.user;
}

export async function logoutAccount(): Promise<void> {
  await requestJson<{ ok: boolean }>("/api/v1/auth/logout", {
    method: "POST",
  });
  notifyAuthChanged(null);
}

// --- 创作者管理 ---

export async function fetchMySongs(): Promise<CreatorSongItem[]> {
  const data = await requestJson<CreatorSongsResponse>("/api/v1/my/songs");
  return data.items;
}

export async function submitNewSong(payload: SubmitSongRequest): Promise<SubmitSongResponse> {
  return requestJson<SubmitSongResponse>("/api/v1/my/songs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function submitSongRevision(
  songId: string,
  payload: SubmitSongRequest,
): Promise<SubmitSongResponse> {
  return requestJson<SubmitSongResponse>(`/api/v1/my/songs/${encodeURIComponent(songId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function takedownMySong(songId: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/api/v1/my/songs/${encodeURIComponent(songId)}`, {
    method: "DELETE",
  });
  invalidateCommunitySongsCache();
}

// --- 管理员审核 ---

export async function adminListSubmissions(
  status: SubmissionStatus | "all",
): Promise<AdminSubmissionItem[]> {
  const data = await requestJson<AdminSubmissionsResponse>(
    `/api/v1/admin/submissions?status=${encodeURIComponent(status)}`,
  );
  return data.submissions;
}

export async function adminReviewSubmission(
  submissionId: string,
  payload: AdminReviewRequest,
): Promise<AdminReviewResponse> {
  const result = await requestJson<AdminReviewResponse>(
    `/api/v1/admin/submissions/${encodeURIComponent(submissionId)}/review`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  if (payload.decision === "approve") {
    invalidateCommunitySongsCache();
  }
  return result;
}

export async function adminTakedownSong(songId: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/api/v1/admin/songs/${encodeURIComponent(songId)}`, {
    method: "DELETE",
  });
  invalidateCommunitySongsCache();
}
