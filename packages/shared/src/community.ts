import type { Song } from "./notation";
import { validateSongRecord } from "./song-validation";

export type UserRole = "user" | "admin";

export interface AuthUser {
  id: string;
  username: string;
  role: UserRole;
  created_at: string;
}

export type SubmissionAction = "create" | "update";

export type SubmissionStatus = "pending" | "approved" | "rejected";

export type SongPayload = Omit<Song, "id">;

/** 已审核发布到公共曲库的玩家谱面。 */
export interface CommunitySong extends Song {
  owner_user_id: string;
  owner_username: string;
  published_at: string;
  updated_at: string;
}

/** 玩家新建投稿或编辑修订的审核记录。 */
export interface SubmissionRecord {
  id: string;
  song_id: string;
  owner_user_id: string;
  action: SubmissionAction;
  status: SubmissionStatus;
  payload: SongPayload;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

/** 创作者登录后在「我的投稿」看到的一首曲目的综合状态。 */
export interface CreatorSongItem {
  song_id: string;
  /** 当前线上正在展示的已发布版本；未通过审核或已下架时为 null。 */
  song: CommunitySong | null;
  deleted: boolean;
  /** 最近一条新建或修订记录，用于展示审核中 / 已驳回及驳回原因。 */
  latest_submission: SubmissionRecord | null;
}

/** 管理员审核队列展示项，包含投稿人用户名与修改前的线上版本。 */
export interface AdminSubmissionItem extends SubmissionRecord {
  owner_username: string;
  current_song: CommunitySong | null;
}

export interface RegisterRequest {
  username: string;
  password: string;
  email?: string;
  turnstile_token?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
  turnstile_token?: string;
}

export interface AuthResponse {
  user: AuthUser;
}

export interface AuthMeResponse {
  user: AuthUser | null;
}

export interface PublicSongsResponse {
  songs: CommunitySong[];
  generated_at: string;
}

export interface CreatorSongsResponse {
  items: CreatorSongItem[];
}

export interface SubmitSongRequest {
  song: Record<string, unknown>;
  turnstile_token?: string;
}

export interface SubmitSongResponse {
  submission: SubmissionRecord;
}

export interface AdminSubmissionsResponse {
  submissions: AdminSubmissionItem[];
}

export interface AdminReviewRequest {
  decision: "approve" | "reject";
  review_note?: string;
}

export interface AdminReviewResponse {
  submission: SubmissionRecord;
  song: CommunitySong | null;
}

export const AUTH_LIMITS = {
  usernameMin: 2,
  usernameMax: 24,
  passwordMin: 6,
  passwordMax: 128,
} as const;

/** 允许中文、英文、数字、下划线与连字符，避免首尾空白和特殊控制字符。 */
const USERNAME_PATTERN = /^[\p{L}\p{N}_-]+$/u;

export function validateUsername(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new Error("用户名需要是字符串");
  }
  const username = raw.trim();
  if (username.length < AUTH_LIMITS.usernameMin || username.length > AUTH_LIMITS.usernameMax) {
    throw new Error(
      `用户名长度需在 ${AUTH_LIMITS.usernameMin}–${AUTH_LIMITS.usernameMax} 个字符之间`,
    );
  }
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error("用户名仅支持中文、字母、数字、下划线或连字符");
  }
  return username;
}

export function validatePassword(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new Error("密码需要是字符串");
  }
  if (raw.length < AUTH_LIMITS.passwordMin || raw.length > AUTH_LIMITS.passwordMax) {
    throw new Error(
      `密码长度需在 ${AUTH_LIMITS.passwordMin}–${AUTH_LIMITS.passwordMax} 个字符之间`,
    );
  }
  return raw;
}

export const SUBMISSION_LIMITS = {
  titleMax: 80,
  subtitleMax: 120,
  authorMax: 40,
  authorUrlMax: 300,
  notesMax: 300,
  tagsMaxCount: 8,
  tagMaxLength: 20,
  bpmMin: 20,
  bpmMax: 400,
  sheetMaxLength: 20_000,
} as const;

/**
 * 校验社区投稿谱面字段：复用基础谱面校验，并增加长度与 BPM 上下限防护，
 * 供前端提交前提示与后端入库前强校验共用。
 */
export function validateSubmissionSong(record: Record<string, unknown>): SongPayload {
  const song = validateSongRecord(record);

  if (song.title.length > SUBMISSION_LIMITS.titleMax) {
    throw new Error(`字段「title」不能超过 ${SUBMISSION_LIMITS.titleMax} 个字符`);
  }
  if (song.bpm < SUBMISSION_LIMITS.bpmMin || song.bpm > SUBMISSION_LIMITS.bpmMax) {
    throw new Error(`字段「bpm」需在 ${SUBMISSION_LIMITS.bpmMin}–${SUBMISSION_LIMITS.bpmMax} 之间`);
  }
  if (song.sheet.length > SUBMISSION_LIMITS.sheetMaxLength) {
    throw new Error(`字段「sheet」不能超过 ${SUBMISSION_LIMITS.sheetMaxLength} 个字符`);
  }
  if (song.subtitle !== undefined && song.subtitle.length > SUBMISSION_LIMITS.subtitleMax) {
    throw new Error(`字段「subtitle」不能超过 ${SUBMISSION_LIMITS.subtitleMax} 个字符`);
  }
  if (song.author !== undefined && song.author.length > SUBMISSION_LIMITS.authorMax) {
    throw new Error(`字段「author」不能超过 ${SUBMISSION_LIMITS.authorMax} 个字符`);
  }
  if (song.author_url !== undefined && song.author_url.length > SUBMISSION_LIMITS.authorUrlMax) {
    throw new Error(`字段「author_url」不能超过 ${SUBMISSION_LIMITS.authorUrlMax} 个字符`);
  }
  if (song.notes !== undefined && song.notes.length > SUBMISSION_LIMITS.notesMax) {
    throw new Error(`字段「notes」不能超过 ${SUBMISSION_LIMITS.notesMax} 个字符`);
  }
  if (song.tags !== undefined) {
    if (song.tags.length > SUBMISSION_LIMITS.tagsMaxCount) {
      throw new Error(`字段「tags」最多填写 ${SUBMISSION_LIMITS.tagsMaxCount} 个标签`);
    }
    for (const tag of song.tags) {
      if (tag.length > SUBMISSION_LIMITS.tagMaxLength) {
        throw new Error(`单个标签不能超过 ${SUBMISSION_LIMITS.tagMaxLength} 个字符`);
      }
    }
  }

  return song;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeOptionalEmail(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error("字段「email」需要是字符串");
  }
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "") {
    return null;
  }
  if (trimmed.length > 120 || !SIMPLE_EMAIL_PATTERN.test(trimmed)) {
    throw new Error("邮箱格式不正确");
  }
  return trimmed;
}
