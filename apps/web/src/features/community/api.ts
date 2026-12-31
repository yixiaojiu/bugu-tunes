import type {
  AdminAnalyticsResponse,
  AdminBatchApproveResponse,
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
  RequestChanges,
  ReviseSongResponse,
  SongReportGroup,
  SongReportRequest,
  SubmissionStatus,
  SubmitSongRequest,
  SubmitSongResponse,
  UpdateUsernameRequest,
} from "@bugu-tunes/shared";
import { useEffect, useState } from "react";
import { i18n } from "@/i18n";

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

const AUTH_CHANGED_EVENT = "bugu-tunes:auth-changed";
const AUTH_HINT_STORAGE_KEY = "bugu-tunes:auth-hint";
const AUTH_HINT_COOKIE_PATTERN = /(?:^|;\s*)bugu_logged_in=1(?:;|$)/;
const MY_SONGS_TTL_MS = 5 * 60 * 1000;

interface CachedSongsEntry {
  songs: CommunitySong[];
  generatedAt: string;
  expiresAt: number;
}

let memorySongsCache: CachedSongsEntry | null = null;
let inFlightSongsRequest: Promise<CommunitySong[]> | null = null;
let reloadPublicSongs = false;
let mySongsCache: {
  userId: string;
  expiresAt: number;
  request: Promise<CreatorSongItem[]>;
  items?: CreatorSongItem[];
} | null = null;

function invalidateCommunitySongsCache(): void {
  memorySongsCache = null;
  inFlightSongsRequest = null;
  reloadPublicSongs = true;
}

function buildApiUrl(path: string): string {
  return `${API_CONFIG.baseUrl}${path}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!isCommunityApiEnabled()) {
    throw new Error(i18n.t("common.offline"));
  }
  const account = localStorage.getItem(AUTH_HINT_STORAGE_KEY);
  const response = await fetch(buildApiUrl(path), {
    credentials: "include",
    ...init,
    headers: { ...init?.headers, "Accept-Language": i18n.language },
  });
  if (
    response.status === 401 &&
    path !== "/api/v1/auth/login" &&
    localStorage.getItem(AUTH_HINT_STORAGE_KEY) === account
  ) {
    notifyAuthChanged(null);
  }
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
        : i18n.t("common.requestFailed", { status: response.status });
    throw new Error(message);
  }
  return data as T;
}

// --- 公开曲库：浏览器处理 ETag 和 304，内存沿用服务端给出的到期时间。 ---

// 只同步已发布版本。曲库中缺失的歌，只有在该快照生成后上架才能补入。
function syncPublishedSongs(cache: CachedSongsEntry, items: CreatorSongItem[]) {
  const songs = new Map(cache.songs.map((song) => [song.id, song]));
  for (const { song_id, song, deleted, latest_submission } of items) {
    const current = songs.get(song_id);
    if (deleted) {
      songs.delete(song_id);
    } else if (song !== null) {
      const version = current ? current.updated_at : cache.generatedAt;
      if (song.updated_at > version) songs.set(song_id, song);
    } else if (
      current &&
      latest_submission?.action === "update" &&
      (latest_submission.reviewed_at ?? latest_submission.created_at) >= current.updated_at
    ) {
      // 退回或重投时没有公开版，旧投稿快照不能移除后来重新通过的新版本。
      songs.delete(song_id);
    }
  }
  cache.songs = [...songs.values()];
}

export async function fetchCommunitySongs(options?: { force?: boolean }): Promise<CommunitySong[]> {
  if (!isCommunityApiEnabled()) {
    return [];
  }
  if (inFlightSongsRequest !== null) return inFlightSongsRequest;
  const force = reloadPublicSongs || options?.force === true;
  if (!force && memorySongsCache !== null && Date.now() < memorySongsCache.expiresAt) {
    return memorySongsCache.songs;
  }

  const request = fetch(buildApiUrl("/api/v3/songs"), {
    cache: force ? "reload" : "default",
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const { songs, generated_at } = (await response.json()) as PublicSongsResponse;
      const entry = {
        songs,
        generatedAt: generated_at,
        expiresAt: Date.parse(response.headers.get("Expires")!),
      };
      if (inFlightSongsRequest === request) {
        if (mySongsCache?.items && Date.now() < mySongsCache.expiresAt) {
          syncPublishedSongs(entry, mySongsCache.items);
        }
        memorySongsCache = entry;
        reloadPublicSongs = false;
      }
      return entry.songs;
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

// --- 本地用户信息只用于展示。登录凭证保留在 HttpOnly Cookie，权限由服务端校验。 ---

let inFlightUserRequest: Promise<AuthUser | null> | null = null;

function notifyAuthChanged(user: AuthUser | null) {
  inFlightUserRequest = null;
  mySongsCache = null;
  if (user === null) {
    localStorage.removeItem(AUTH_HINT_STORAGE_KEY);
  } else {
    localStorage.setItem(AUTH_HINT_STORAGE_KEY, JSON.stringify(user));
  }
  window.dispatchEvent(new CustomEvent<AuthUser | null>(AUTH_CHANGED_EVENT, { detail: user }));
}

export async function fetchCurrentUser(
  source: "local" | "server" = "local",
): Promise<AuthUser | null> {
  if (!isCommunityApiEnabled()) return null;
  const stored = localStorage.getItem(AUTH_HINT_STORAGE_KEY);
  const hasHint =
    API_BASE_URL === "" ? AUTH_HINT_COOKIE_PATTERN.test(document.cookie) : stored !== null;
  if (!hasHint) {
    inFlightUserRequest = null;
    mySongsCache = null;
    if (stored !== null) localStorage.removeItem(AUTH_HINT_STORAGE_KEY);
    return null;
  }
  if (source === "local") {
    const user: AuthUser | null = stored === null ? null : JSON.parse(stored);
    return user?.id ? user : null;
  }
  if (inFlightUserRequest !== null) return inFlightUserRequest;

  const request = requestJson<AuthMeResponse>("/api/v1/auth/me")
    .then(({ user }) => {
      if (
        inFlightUserRequest === request &&
        localStorage.getItem(AUTH_HINT_STORAGE_KEY) === stored
      ) {
        notifyAuthChanged(user);
      }
      return user;
    })
    .finally(() => {
      if (inFlightUserRequest === request) inFlightUserRequest = null;
    });
  inFlightUserRequest = request;
  return request;
}

export function useCurrentUser(
  enabled = isCommunityApiEnabled(),
  source: "local" | "server" = "local",
) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loaded, setLoaded] = useState(!enabled);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let revision = 0;

    function update(next: AuthUser | null, message: string | null) {
      setUser(next);
      setError(message);
      setLoaded(true);
    }
    async function refresh(from: "local" | "server") {
      const version = ++revision;
      try {
        const found = await fetchCurrentUser(from);
        if (version === revision) update(found, null);
      } catch (err) {
        if (version === revision) update(null, (err as Error).message);
      }
    }
    function handleChange(event: Event) {
      revision++;
      update((event as CustomEvent<AuthUser | null>).detail, null);
    }
    function handleStorage(event: StorageEvent) {
      if (event.key === AUTH_HINT_STORAGE_KEY) {
        inFlightUserRequest = null;
        mySongsCache = null;
        void refresh("local");
      }
    }
    void refresh(source);
    window.addEventListener(AUTH_CHANGED_EVENT, handleChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      revision++;
      window.removeEventListener(AUTH_CHANGED_EVENT, handleChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, [enabled, source]);
  return { user, loaded, error };
}

export async function registerAccount(payload: RegisterRequest): Promise<AuthUser> {
  const data = await requestJson<AuthResponse>("/api/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  notifyAuthChanged(data.user);
  mySongsCache = {
    userId: data.user.id,
    expiresAt: Date.now() + MY_SONGS_TTL_MS,
    request: Promise.resolve([]),
  };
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

export async function updateAccountUsername(payload: UpdateUsernameRequest): Promise<AuthUser> {
  const data = await requestJson<AuthResponse>("/api/v1/auth/username", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  notifyAuthChanged(data.user);
  invalidateCommunitySongsCache();
  return data.user;
}

// --- 创作者管理 ---

export function fetchMySongs(
  userId: string,
  options?: { force?: boolean },
): Promise<CreatorSongItem[]> {
  if (!options?.force && mySongsCache?.userId === userId && Date.now() < mySongsCache.expiresAt) {
    return mySongsCache.request;
  }
  const request = requestJson<CreatorSongsResponse>("/api/v3/my/songs")
    .then(({ items }) => {
      if (mySongsCache?.request === request) {
        mySongsCache.items = items;
        if (memorySongsCache !== null) syncPublishedSongs(memorySongsCache, items);
      }
      return items;
    })
    .catch((error) => {
      if (mySongsCache?.request === request) mySongsCache = null;
      throw error;
    });
  mySongsCache = { userId, expiresAt: Date.now() + MY_SONGS_TTL_MS, request };
  return request;
}

export async function submitNewSong(payload: SubmitSongRequest): Promise<SubmitSongResponse> {
  const result = await requestJson<SubmitSongResponse>("/api/v3/my/songs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  mySongsCache = null;
  return result;
}

export async function submitSongRevision(
  songId: string,
  payload: SubmitSongRequest,
): Promise<ReviseSongResponse> {
  const result = await requestJson<ReviseSongResponse>(
    `/api/v3/my/songs/${encodeURIComponent(songId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  mySongsCache = null;
  if ("song" in result) invalidateCommunitySongsCache();
  return result;
}

export async function takedownMySong(songId: string) {
  const result = await requestJson<{ unpublished: boolean }>(
    `/api/v3/my/songs/${encodeURIComponent(songId)}`,
    {
      method: "DELETE",
    },
  );
  mySongsCache = null;
  if (result.unpublished) invalidateCommunitySongsCache();
  return result;
}

export async function deleteMySongRecord(songId: string) {
  await requestJson(`/api/v3/my/songs/${encodeURIComponent(songId)}/record`, {
    method: "DELETE",
  });
  if (mySongsCache?.items) {
    const items = mySongsCache.items.filter((item) => item.song_id !== songId);
    mySongsCache = { ...mySongsCache, items, request: Promise.resolve(items) };
  } else {
    mySongsCache = null;
  }
}

// --- 管理员审核 ---

export async function reportSong(payload: SongReportRequest): Promise<void> {
  await requestJson("/api/v1/song-reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateSongReport(lastId: number, status: "read" | "resolved") {
  await requestJson(`/api/v1/my/song-reports/${lastId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  mySongsCache = null;
}

export async function adminListReports(songId: string) {
  const query = songId ? `?song_id=${encodeURIComponent(songId)}` : "";
  const { reports } = await requestJson<{ reports: SongReportGroup[] }>(
    `/api/v1/admin/song-reports${query}`,
  );
  return reports;
}

export async function adminListSubmissions(
  status: SubmissionStatus | "all",
  songId?: string,
): Promise<AdminSubmissionItem[]> {
  const params = new URLSearchParams({ status });
  if (songId) params.set("song_id", songId);
  const data = await requestJson<AdminSubmissionsResponse>(`/api/v1/admin/submissions?${params}`);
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
  if (mySongsCache?.userId === result.submission.owner_user_id) mySongsCache = null;
  if (payload.decision === "approve") {
    invalidateCommunitySongsCache();
  }
  return result;
}

export async function adminRequestChanges(songId: string, payload: RequestChanges): Promise<void> {
  await requestJson(`/api/v1/admin/songs/${encodeURIComponent(songId)}/request-changes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  mySongsCache = null;
  invalidateCommunitySongsCache();
}

export async function adminBatchApproveSubmissions(
  submissionIds: string[],
): Promise<AdminBatchApproveResponse> {
  const result = await requestJson<AdminBatchApproveResponse>(
    "/api/v1/admin/submissions/approve-batch",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submission_ids: submissionIds }),
    },
  );
  if (result.approved_ids.length > 0) {
    mySongsCache = null;
    invalidateCommunitySongsCache();
  }
  return result;
}

export async function adminGetAnalytics(days = 14): Promise<AdminAnalyticsResponse> {
  return requestJson<AdminAnalyticsResponse>(
    `/api/v1/admin/analytics?days=${encodeURIComponent(String(days))}`,
  );
}
