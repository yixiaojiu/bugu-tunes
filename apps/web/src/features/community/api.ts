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

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim().replace(/\/+$/, "");

export const TURNSTILE_SITE_KEY = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "").trim();

export function isCommunityApiEnabled(): boolean {
  return API_BASE_URL !== "";
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!isCommunityApiEnabled()) {
    throw new Error("当前未配置社区投稿后端地址");
  }
  const response = await fetch(`${API_BASE_URL}${path}`, init);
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

export async function fetchCommunitySongs(): Promise<CommunitySong[]> {
  if (!isCommunityApiEnabled()) {
    return [];
  }
  const data = await requestJson<PublicSongsResponse>("/api/v1/songs");
  return data.songs;
}

export async function fetchCommunitySong(songId: string): Promise<CommunitySong | null> {
  if (!isCommunityApiEnabled()) {
    return null;
  }
  const response = await fetch(`${API_BASE_URL}/api/v1/songs/${encodeURIComponent(songId)}`);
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
  return requestJson<AdminReviewResponse>(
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
}

export async function adminTakedownSong(adminSecret: string, songId: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/api/v1/admin/songs/${encodeURIComponent(songId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${adminSecret}` },
  });
}
