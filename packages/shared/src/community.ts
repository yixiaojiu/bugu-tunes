import type { Song } from "./notation";
import { validateSongRecord } from "./song-validation";

export type SubmissionAction = "create" | "update";

export type SubmissionStatus = "pending" | "approved" | "rejected";

export type SongPayload = Omit<Song, "id">;

/** 已审核发布到公共曲库的玩家谱面。 */
export interface CommunitySong extends Song {
  published_at: string;
  updated_at: string;
}

/** 玩家新建投稿或编辑修订的审核记录。 */
export interface SubmissionRecord {
  id: string;
  song_id: string;
  action: SubmissionAction;
  status: SubmissionStatus;
  payload: SongPayload;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

/** 管理员审核队列展示项，修改修订时会附带当前线上版本以便对比。 */
export interface AdminSubmissionItem extends SubmissionRecord {
  current_song: CommunitySong | null;
}

export interface CreateSubmissionRequest {
  song: Record<string, unknown>;
  turnstile_token?: string;
  author_email?: string;
}

export interface CreateSubmissionResponse {
  submission: SubmissionRecord;
  /** 仅在首次投稿创建成功时返回一次，前端保存到 localStorage 并提示玩家妥善备份。 */
  edit_token: string;
}

export interface UpdateSongRequest {
  song: Record<string, unknown>;
  turnstile_token?: string;
}

export interface UpdateSongResponse {
  submission: SubmissionRecord;
}

export interface OwnerCredential {
  song_id: string;
  edit_token: string;
}

export interface OwnerSongStatus {
  song_id: string;
  /** 当前线上正在展示的已发布版本；未通过审核或已下架时为 null。 */
  song: CommunitySong | null;
  deleted: boolean;
  /** 最近一条新建或修订记录，用于展示审核中 / 已驳回及驳回原因。 */
  latest_submission: SubmissionRecord | null;
}

export interface OwnerLookupResponse {
  items: OwnerSongStatus[];
}

export interface PublicSongsResponse {
  songs: CommunitySong[];
  generated_at: string;
}

export interface PublicSongDetailResponse {
  song: CommunitySong;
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
    throw new Error("字段「author_email」需要是字符串");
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
