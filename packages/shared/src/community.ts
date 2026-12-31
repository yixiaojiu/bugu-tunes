import { type LocalizedText, ValidationError } from "./language";
import { tileBpmLimit } from "./music-tiles";
import { type ParsedSheet, parseSheet, type Song } from "./notation";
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

export const REPORT_REASONS = ["melody", "rhythm", "short", "invalid", "other"] as const;
export type SongReportReason = (typeof REPORT_REASONS)[number];

export interface SongReportRequest {
  song_id: string;
  reason: SongReportReason;
  description?: string;
}

export interface SongReportGroup {
  song_id: string;
  title: string;
  version: string;
  reason: SongReportReason;
  status: "unread" | "read" | "resolved" | "forwarded";
  reporter_count: number;
  last_id: number;
  entries: { id: number; description: string; created_at: string }[];
}

export interface RequestChanges {
  updated_at: string;
  review_note: string;
}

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
  reports: SongReportGroup[];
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

/** 只用于公开投稿。双音地砖共用一个起音和一段时值。 */
export function submissionQualityErrors(
  sheet: ParsedSheet,
  instrument: Song["instrument"],
): LocalizedText[] {
  const errors: LocalizedText[] = [];
  const { notes, bars } = sheet;
  let onsets = 0;
  let beats = 0;
  let restBeats = 0;
  for (const bar of bars) {
    for (const beat of bar) {
      let rests = 0;
      for (const step of beat) {
        if (step.noteIndex === null) rests++;
        else if (step.symbol !== "-") onsets++;
      }
      beats++;
      restBeats += rests / beat.length;
    }
  }
  const tiles = instrument === "music_tiles";
  const missing = (tiles ? 6 : 10) - onsets;
  if (missing > 0) {
    errors.push(
      tiles
        ? {
            "zh-CN": `投稿还需再加 ${missing} 处发声位置，双音算一处。`,
            "zh-TW": `投稿還需再加 ${missing} 處發聲位置，雙音算一處。`,
            en: `Add ${missing} more ${missing === 1 ? "position" : "positions"} to submit. Paired tiles count as one.`,
            ja: `あと${missing}か所に音を追加してください。同時に鳴るタイルは1か所と数えます。`,
          }
        : {
            "zh-CN": `投稿还需再写 ${missing} 个音。`,
            "zh-TW": `投稿還需再寫 ${missing} 個音。`,
            en: `Add ${missing} more ${missing === 1 ? "note" : "notes"} to reach the minimum length.`,
            ja: `あと${missing}音追加すると必要な長さになります。`,
          },
    );
  }
  if (notes.every((n) => n.degree === notes[0].degree && n.octave === notes[0].octave)) {
    errors.push({
      "zh-CN": "整首只有一个音高，请加入其他音高。",
      "zh-TW": "整首只有一個音高，請加入其他音高。",
      en: "The score uses only one pitch. Add another pitch.",
      ja: "音の高さが1種類だけです。別の高さの音を加えてください。",
    });
  }
  // 分拍累加可能有浮点误差，避免正好 90% 时各端结果不一致。
  if (restBeats + 1e-9 >= beats * 0.9) {
    errors.push({
      "zh-CN": "休止占了全曲的 90% 或更多，请删减空拍或补充旋律。",
      "zh-TW": "休止佔了全曲的 90% 或更多，請刪減空拍或補充旋律。",
      en: "Rests take up at least 90% of the score. Remove empty beats or add notes.",
      ja: "休符が全体の90%以上です。休符を減らすか、音を追加してください。",
    });
  }
  return errors;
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

export interface UpdateUsernameRequest {
  username: string;
  /** 是否同步更新本人名下与原用户名完全一致的署名（默认 true）。 */
  sync_author?: boolean;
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

export type ReviseSongResponse = SubmitSongResponse | { song: CommunitySong };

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

export interface AdminBatchApproveRequest {
  submission_ids: string[];
}

export interface AdminBatchApproveResponse {
  approved_ids: string[];
  skipped_ids: string[];
}

export type ClientPlatform = "android" | "windows" | "web";

export interface ClientVersionStat {
  client_version: string;
  uv: number;
  requests: number;
}

export interface DailyTrafficStat {
  /** 北京时间自然日（YYYY-MM-DD）。 */
  day: string;
  android_uv: number;
  android_requests: number;
  windows_uv: number;
  windows_requests: number;
  web_uv: number;
  web_requests: number;
  android_versions: ClientVersionStat[];
  windows_versions: ClientVersionStat[];
}

export interface AdminAnalyticsResponse {
  configured: boolean;
  days: number;
  dataset: string;
  daily: DailyTrafficStat[];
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
    throw new ValidationError({
      "zh-CN": "用户名需要是字符串",
      "zh-TW": "使用者名稱需要是字串",
      en: "Username must be a string.",
      ja: "ユーザー名は文字列で入力してください。",
    });
  }
  const username = raw.trim();
  if (username.length < AUTH_LIMITS.usernameMin || username.length > AUTH_LIMITS.usernameMax) {
    throw new ValidationError({
      "zh-CN": `用户名长度需在 ${AUTH_LIMITS.usernameMin}–${AUTH_LIMITS.usernameMax} 个字符之间`,
      "zh-TW": `使用者名稱長度需在 ${AUTH_LIMITS.usernameMin}–${AUTH_LIMITS.usernameMax} 個字元之間`,
      en: `Use ${AUTH_LIMITS.usernameMin}–${AUTH_LIMITS.usernameMax} characters for your username.`,
      ja: `ユーザー名は${AUTH_LIMITS.usernameMin}〜${AUTH_LIMITS.usernameMax}文字で入力してください。`,
    });
  }
  if (!USERNAME_PATTERN.test(username)) {
    throw new ValidationError({
      "zh-CN": "用户名仅支持中文、字母、数字、下划线或连字符",
      "zh-TW": "使用者名稱僅支援中文、字母、數字、底線或連字元",
      en: "Usernames can contain only letters, numbers, underscores and hyphens.",
      ja: "ユーザー名に使えるのは文字・数字・アンダースコア・ハイフンのみです。",
    });
  }
  return username;
}

export function validatePassword(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new ValidationError({
      "zh-CN": "密码需要是字符串",
      "zh-TW": "密碼需要是字串",
      en: "Password must be a string.",
      ja: "パスワードは文字列で入力してください。",
    });
  }
  if (raw.length < AUTH_LIMITS.passwordMin || raw.length > AUTH_LIMITS.passwordMax) {
    throw new ValidationError({
      "zh-CN": `密码长度需在 ${AUTH_LIMITS.passwordMin}–${AUTH_LIMITS.passwordMax} 个字符之间`,
      "zh-TW": `密碼長度需在 ${AUTH_LIMITS.passwordMin}–${AUTH_LIMITS.passwordMax} 個字元之間`,
      en: `Use ${AUTH_LIMITS.passwordMin}–${AUTH_LIMITS.passwordMax} characters for your password.`,
      ja: `パスワードは${AUTH_LIMITS.passwordMin}〜${AUTH_LIMITS.passwordMax}文字で入力してください。`,
    });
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

export function tileBpmError(
  bpm: number,
  limit: ReturnType<typeof tileBpmLimit>,
): LocalizedText | null {
  const { bpmMin, bpmMax } = SUBMISSION_LIMITS;
  if (limit && limit.bpm < bpmMin) {
    return {
      "zh-CN": `第 ${limit.bar} 小节附近的音符太密，最低速度 ${bpmMin} BPM 也摆不下。请把密集的音符拆到多拍。`,
      "zh-TW": `第 ${limit.bar} 小節附近的音符太密，最低速度 ${bpmMin} BPM 也擺不下。請把密集的音符拆到多拍。`,
      en: `Notes near bar ${limit.bar} are too close even at ${bpmMin} BPM. Spread them over more beats.`,
      ja: `第${limit.bar}小節付近は最低速度の${bpmMin} BPMでもタイルを置けません。音符を複数の拍に分けてください。`,
    };
  }
  if (limit && limit.bpm < bpmMax && bpm > limit.bpm) {
    return {
      "zh-CN": `第 ${limit.bar} 小节附近音符太密，最高支持 ${limit.bpm} BPM。请降低速度或拉开音符间隔。`,
      "zh-TW": `第 ${limit.bar} 小節附近音符太密，最高支援 ${limit.bpm} BPM。請降低速度或拉開音符間隔。`,
      en: `Notes near bar ${limit.bar} are too close. Lower the tempo to ${limit.bpm} BPM or less, or space the notes farther apart.`,
      ja: `第${limit.bar}小節付近の音符が密集しています。${limit.bpm} BPM以下にするか、音符の間隔を広げてください。`,
    };
  }
  const max = limit ? Math.min(limit.bpm, bpmMax) : bpmMax;
  if (!Number.isInteger(bpm) || bpm < bpmMin || bpm > max) {
    return {
      "zh-CN": `投稿速度请填写 ${bpmMin}–${max} 之间的整数（BPM）。`,
      "zh-TW": `投稿速度請填寫 ${bpmMin}–${max} 之間的整數（BPM）。`,
      en: `Enter a whole number from ${bpmMin} to ${max} BPM to submit.`,
      ja: `投稿するには速度を${bpmMin}〜${max} BPMの整数で入力してください。`,
    };
  }
  return null;
}

/**
 * 校验社区投稿谱面字段：复用基础谱面校验，并增加长度与 BPM 上下限防护，
 * 供前端提交前提示与后端入库前强校验共用。
 */
export function validateSubmissionSong(record: Record<string, unknown>): SongPayload {
  const song = validateSongRecord(record);

  if (song.title.length > SUBMISSION_LIMITS.titleMax) {
    throw new ValidationError({
      "zh-CN": `字段「title」不能超过 ${SUBMISSION_LIMITS.titleMax} 个字符`,
      "zh-TW": `欄位「title」不能超過 ${SUBMISSION_LIMITS.titleMax} 個字元`,
      en: `Limit “title” to ${SUBMISSION_LIMITS.titleMax} characters.`,
      ja: `「title」は${SUBMISSION_LIMITS.titleMax}文字以内で入力してください。`,
    });
  }
  if (
    song.sheet.length + (song.blueprint_codes?.join("\n").length ?? 0) >
    SUBMISSION_LIMITS.sheetMaxLength
  ) {
    throw new ValidationError({
      "zh-CN": `谱面和蓝图码合计不能超过 ${SUBMISSION_LIMITS.sheetMaxLength} 个字符`,
      "zh-TW": `譜面和藍圖碼合計不能超過 ${SUBMISSION_LIMITS.sheetMaxLength} 個字元`,
      en: `Limit the score and blueprint codes together to ${SUBMISSION_LIMITS.sheetMaxLength} characters.`,
      ja: `楽譜と設計図コードは合計${SUBMISSION_LIMITS.sheetMaxLength}文字以内で入力してください。`,
    });
  }
  const parsed = parseSheet(song.sheet, song.instrument);
  if (song.instrument === "music_tiles") {
    const limit = tileBpmLimit(parsed);
    const error = tileBpmError(song.bpm, limit);
    if (error) throw new ValidationError(error);
  } else if (song.bpm < SUBMISSION_LIMITS.bpmMin || song.bpm > SUBMISSION_LIMITS.bpmMax) {
    throw new ValidationError({
      "zh-CN": `字段「bpm」需在 ${SUBMISSION_LIMITS.bpmMin}–${SUBMISSION_LIMITS.bpmMax} 之间`,
      "zh-TW": `欄位「bpm」需在 ${SUBMISSION_LIMITS.bpmMin}–${SUBMISSION_LIMITS.bpmMax} 之間`,
      en: `“bpm” must be between ${SUBMISSION_LIMITS.bpmMin} and ${SUBMISSION_LIMITS.bpmMax}.`,
      ja: `「bpm」は${SUBMISSION_LIMITS.bpmMin}〜${SUBMISSION_LIMITS.bpmMax}で指定してください。`,
    });
  }
  if (song.subtitle !== undefined && song.subtitle.length > SUBMISSION_LIMITS.subtitleMax) {
    throw new ValidationError({
      "zh-CN": `字段「subtitle」不能超过 ${SUBMISSION_LIMITS.subtitleMax} 个字符`,
      "zh-TW": `欄位「subtitle」不能超過 ${SUBMISSION_LIMITS.subtitleMax} 個字元`,
      en: `Limit “subtitle” to ${SUBMISSION_LIMITS.subtitleMax} characters.`,
      ja: `「subtitle」は${SUBMISSION_LIMITS.subtitleMax}文字以内で入力してください。`,
    });
  }
  if (song.author !== undefined && song.author.length > SUBMISSION_LIMITS.authorMax) {
    throw new ValidationError({
      "zh-CN": `字段「author」不能超过 ${SUBMISSION_LIMITS.authorMax} 个字符`,
      "zh-TW": `欄位「author」不能超過 ${SUBMISSION_LIMITS.authorMax} 個字元`,
      en: `Limit “author” to ${SUBMISSION_LIMITS.authorMax} characters.`,
      ja: `「author」は${SUBMISSION_LIMITS.authorMax}文字以内で入力してください。`,
    });
  }
  if (song.author_url !== undefined && song.author_url.length > SUBMISSION_LIMITS.authorUrlMax) {
    throw new ValidationError({
      "zh-CN": `字段「author_url」不能超过 ${SUBMISSION_LIMITS.authorUrlMax} 个字符`,
      "zh-TW": `欄位「author_url」不能超過 ${SUBMISSION_LIMITS.authorUrlMax} 個字元`,
      en: `Limit “author_url” to ${SUBMISSION_LIMITS.authorUrlMax} characters.`,
      ja: `「author_url」は${SUBMISSION_LIMITS.authorUrlMax}文字以内で入力してください。`,
    });
  }
  if (song.notes !== undefined && song.notes.length > SUBMISSION_LIMITS.notesMax) {
    throw new ValidationError({
      "zh-CN": `字段「notes」不能超过 ${SUBMISSION_LIMITS.notesMax} 个字符`,
      "zh-TW": `欄位「notes」不能超過 ${SUBMISSION_LIMITS.notesMax} 個字元`,
      en: `Limit “notes” to ${SUBMISSION_LIMITS.notesMax} characters.`,
      ja: `「notes」は${SUBMISSION_LIMITS.notesMax}文字以内で入力してください。`,
    });
  }
  if (song.tags !== undefined) {
    if (song.tags.length > SUBMISSION_LIMITS.tagsMaxCount) {
      throw new ValidationError({
        "zh-CN": `字段「tags」最多填写 ${SUBMISSION_LIMITS.tagsMaxCount} 个标签`,
        "zh-TW": `欄位「tags」最多填寫 ${SUBMISSION_LIMITS.tagsMaxCount} 個標籤`,
        en: `Use at most ${SUBMISSION_LIMITS.tagsMaxCount} tags.`,
        ja: `「tags」は${SUBMISSION_LIMITS.tagsMaxCount}個まで指定できます。`,
      });
    }
    for (const tag of song.tags) {
      if (tag.length > SUBMISSION_LIMITS.tagMaxLength) {
        throw new ValidationError({
          "zh-CN": `单个标签不能超过 ${SUBMISSION_LIMITS.tagMaxLength} 个字符`,
          "zh-TW": `每個標籤不能超過 ${SUBMISSION_LIMITS.tagMaxLength} 個字元`,
          en: `Limit each tag to ${SUBMISSION_LIMITS.tagMaxLength} characters.`,
          ja: `タグは1つにつき${SUBMISSION_LIMITS.tagMaxLength}文字以内で入力してください。`,
        });
      }
    }
  }

  const errors = submissionQualityErrors(parsed, song.instrument);
  if (errors.length) {
    throw new ValidationError({
      "zh-CN": errors.map((e) => e["zh-CN"]).join("\n"),
      "zh-TW": errors.map((e) => e["zh-TW"]).join("\n"),
      en: errors.map((e) => e.en).join("\n"),
      ja: errors.map((e) => e.ja).join("\n"),
    });
  }
  return song;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeOptionalEmail(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new ValidationError({
      "zh-CN": "字段「email」需要是字符串",
      "zh-TW": "欄位「email」需要是字串",
      en: "“email” must be a string.",
      ja: "「email」は文字列で入力してください。",
    });
  }
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "") {
    return null;
  }
  if (trimmed.length > 120 || !SIMPLE_EMAIL_PATTERN.test(trimmed)) {
    throw new ValidationError({
      "zh-CN": "邮箱格式不正确",
      "zh-TW": "電子信箱格式不正確",
      en: "Invalid email address.",
      ja: "メールアドレスの形式が正しくありません。",
    });
  }
  return trimmed;
}
