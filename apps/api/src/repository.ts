import {
  type AdminSubmissionItem,
  type CommunitySong,
  DEFAULT_INSTRUMENT,
  generateSongId,
  type InstrumentId,
  type OwnerSongStatus,
  type SongPayload,
  type SubmissionAction,
  type SubmissionRecord,
  type SubmissionStatus,
} from "@bugu-tunes/shared";
import { generateSubmissionId, timingSafeEqual } from "./crypto";

interface CommunitySongRow {
  id: string;
  instrument: string;
  title: string;
  subtitle: string | null;
  author: string | null;
  author_url: string | null;
  notes: string | null;
  tags_json: string | null;
  difficulty: number | null;
  bpm: number;
  sheet: string;
  edit_token_hash: string;
  author_email: string | null;
  published_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface SubmissionRow {
  id: string;
  song_id: string;
  action: SubmissionAction;
  status: SubmissionStatus;
  instrument: string;
  title: string;
  subtitle: string | null;
  author: string | null;
  author_url: string | null;
  notes: string | null;
  tags_json: string | null;
  difficulty: number | null;
  bpm: number;
  sheet: string;
  edit_token_hash: string;
  author_email: string | null;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

function parseTags(tagsJson: string | null): string[] | undefined {
  if (tagsJson === null || tagsJson === "") {
    return undefined;
  }
  try {
    const parsed = JSON.parse(tagsJson);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function rowToPayload(row: {
  instrument: string;
  title: string;
  subtitle: string | null;
  author: string | null;
  author_url: string | null;
  notes: string | null;
  tags_json: string | null;
  difficulty: number | null;
  bpm: number;
  sheet: string;
}): SongPayload {
  const payload: SongPayload = {
    title: row.title,
    bpm: row.bpm,
    sheet: row.sheet,
  };
  if (row.instrument && row.instrument !== DEFAULT_INSTRUMENT) {
    payload.instrument = row.instrument as InstrumentId;
  } else if (row.instrument === DEFAULT_INSTRUMENT) {
    payload.instrument = DEFAULT_INSTRUMENT;
  }
  if (row.subtitle !== null) payload.subtitle = row.subtitle;
  if (row.author !== null) payload.author = row.author;
  if (row.author_url !== null) payload.author_url = row.author_url;
  if (row.notes !== null) payload.notes = row.notes;
  const tags = parseTags(row.tags_json);
  if (tags !== undefined) payload.tags = tags;
  if (row.difficulty === 1 || row.difficulty === 2 || row.difficulty === 3) {
    payload.difficulty = row.difficulty;
  }
  return payload;
}

function rowToCommunitySong(row: CommunitySongRow): CommunitySong {
  return {
    id: row.id,
    ...rowToPayload(row),
    published_at: row.published_at,
    updated_at: row.updated_at,
  };
}

function rowToSubmission(row: SubmissionRow): SubmissionRecord {
  return {
    id: row.id,
    song_id: row.song_id,
    action: row.action,
    status: row.status,
    payload: rowToPayload(row),
    review_note: row.review_note,
    created_at: row.created_at,
    reviewed_at: row.reviewed_at,
  };
}

export class CommunityRepository {
  constructor(private readonly db: D1Database) {}

  async listPublishedSongs(): Promise<CommunitySong[]> {
    const result = await this.db
      .prepare(
        `SELECT * FROM community_songs
         WHERE deleted_at IS NULL
         ORDER BY published_at DESC, id ASC`,
      )
      .all<CommunitySongRow>();
    return result.results.map(rowToCommunitySong);
  }

  async findPublishedSong(songId: string): Promise<CommunitySong | null> {
    const row = await this.db
      .prepare(`SELECT * FROM community_songs WHERE id = ? AND deleted_at IS NULL`)
      .bind(songId)
      .first<CommunitySongRow>();
    return row ? rowToCommunitySong(row) : null;
  }

  private async findSongRow(songId: string): Promise<CommunitySongRow | null> {
    return this.db
      .prepare(`SELECT * FROM community_songs WHERE id = ?`)
      .bind(songId)
      .first<CommunitySongRow>();
  }

  private async findLatestSubmissionRow(songId: string): Promise<SubmissionRow | null> {
    return this.db
      .prepare(
        `SELECT * FROM song_submissions
         WHERE song_id = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT 1`,
      )
      .bind(songId)
      .first<SubmissionRow>();
  }

  private async allocateUniqueSongId(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidate = generateSongId();
      const [existingSong, existingSubmission] = await Promise.all([
        this.db.prepare(`SELECT id FROM community_songs WHERE id = ?`).bind(candidate).first(),
        this.db
          .prepare(`SELECT id FROM song_submissions WHERE song_id = ? LIMIT 1`)
          .bind(candidate)
          .first(),
      ]);
      if (existingSong === null && existingSubmission === null) {
        return candidate;
      }
    }
    throw new Error("分配谱面 ID 失败，请重试");
  }

  async createSubmission(params: {
    payload: SongPayload;
    editTokenHash: string;
    authorEmail: string | null;
    now: string;
  }): Promise<SubmissionRecord> {
    const songId = await this.allocateUniqueSongId();
    const submissionId = generateSubmissionId();
    const { payload, editTokenHash, authorEmail, now } = params;

    await this.db
      .prepare(
        `INSERT INTO song_submissions (
          id, song_id, action, status, instrument, title, subtitle, author, author_url,
          notes, tags_json, difficulty, bpm, sheet, edit_token_hash, author_email,
          review_note, created_at, reviewed_at
        ) VALUES (?, ?, 'create', 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)`,
      )
      .bind(
        submissionId,
        songId,
        payload.instrument ?? DEFAULT_INSTRUMENT,
        payload.title,
        payload.subtitle ?? null,
        payload.author ?? null,
        payload.author_url ?? null,
        payload.notes ?? null,
        payload.tags ? JSON.stringify(payload.tags) : null,
        payload.difficulty ?? null,
        payload.bpm,
        payload.sheet,
        editTokenHash,
        authorEmail,
        now,
      )
      .run();

    const created = await this.db
      .prepare(`SELECT * FROM song_submissions WHERE id = ?`)
      .bind(submissionId)
      .first<SubmissionRow>();

    return rowToSubmission(created!);
  }

  /**
   * 校验作者对某首 song_id 的编辑权限，并返回其线上与最新投稿状态。
   * 未找到或口令不匹配时返回 null。
   */
  async verifyOwnerAndGetStatus(
    songId: string,
    editTokenHash: string,
  ): Promise<OwnerSongStatus | null> {
    const [songRow, latestSub] = await Promise.all([
      this.findSongRow(songId),
      this.findLatestSubmissionRow(songId),
    ]);

    const expectedHash = songRow?.edit_token_hash ?? latestSub?.edit_token_hash;
    if (expectedHash === undefined || !timingSafeEqual(expectedHash, editTokenHash)) {
      return null;
    }

    const deleted = songRow !== null && songRow.deleted_at !== null;
    return {
      song_id: songId,
      song: songRow !== null && !deleted ? rowToCommunitySong(songRow) : null,
      deleted,
      latest_submission: latestSub !== null ? rowToSubmission(latestSub) : null,
    };
  }

  /**
   * 作者提交修订：
   * - 已下架的谱面不允许再编辑；
   * - 若当前已有 pending 记录则原地更新，避免审核队列堆积同一首歌的多份草稿；
   * - 否则插入新的 pending 记录（已发布过则为 update，未发布过如被驳回重提则为 create）。
   */
  async submitRevision(params: {
    songId: string;
    payload: SongPayload;
    editTokenHash: string;
    now: string;
  }): Promise<
    { ok: true; submission: SubmissionRecord } | { ok: false; status: number; error: string }
  > {
    const { songId, payload, editTokenHash, now } = params;
    const [songRow, latestSub] = await Promise.all([
      this.findSongRow(songId),
      this.findLatestSubmissionRow(songId),
    ]);

    const expectedHash = songRow?.edit_token_hash ?? latestSub?.edit_token_hash;
    if (expectedHash === undefined) {
      return { ok: false, status: 404, error: "找不到对应的投稿谱面" };
    }
    if (!timingSafeEqual(expectedHash, editTokenHash)) {
      return { ok: false, status: 403, error: "编辑口令不正确，无法修改这份谱面" };
    }
    if (songRow !== null && songRow.deleted_at !== null) {
      return { ok: false, status: 409, error: "这份谱面已下架，如需重新发布请新建投稿" };
    }

    const pendingRow = await this.db
      .prepare(
        `SELECT * FROM song_submissions
         WHERE song_id = ? AND status = 'pending'
         ORDER BY created_at DESC LIMIT 1`,
      )
      .bind(songId)
      .first<SubmissionRow>();

    if (pendingRow !== null) {
      await this.db
        .prepare(
          `UPDATE song_submissions
           SET instrument = ?, title = ?, subtitle = ?, author = ?, author_url = ?,
               notes = ?, tags_json = ?, difficulty = ?, bpm = ?, sheet = ?, created_at = ?
           WHERE id = ?`,
        )
        .bind(
          payload.instrument ?? DEFAULT_INSTRUMENT,
          payload.title,
          payload.subtitle ?? null,
          payload.author ?? null,
          payload.author_url ?? null,
          payload.notes ?? null,
          payload.tags ? JSON.stringify(payload.tags) : null,
          payload.difficulty ?? null,
          payload.bpm,
          payload.sheet,
          now,
          pendingRow.id,
        )
        .run();

      const updated = await this.db
        .prepare(`SELECT * FROM song_submissions WHERE id = ?`)
        .bind(pendingRow.id)
        .first<SubmissionRow>();
      return { ok: true, submission: rowToSubmission(updated!) };
    }

    const action: SubmissionAction = songRow !== null ? "update" : "create";
    const submissionId = generateSubmissionId();
    const authorEmail = songRow?.author_email ?? latestSub?.author_email ?? null;

    await this.db
      .prepare(
        `INSERT INTO song_submissions (
          id, song_id, action, status, instrument, title, subtitle, author, author_url,
          notes, tags_json, difficulty, bpm, sheet, edit_token_hash, author_email,
          review_note, created_at, reviewed_at
        ) VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)`,
      )
      .bind(
        submissionId,
        songId,
        action,
        payload.instrument ?? DEFAULT_INSTRUMENT,
        payload.title,
        payload.subtitle ?? null,
        payload.author ?? null,
        payload.author_url ?? null,
        payload.notes ?? null,
        payload.tags ? JSON.stringify(payload.tags) : null,
        payload.difficulty ?? null,
        payload.bpm,
        payload.sheet,
        expectedHash,
        authorEmail,
        now,
      )
      .run();

    const created = await this.db
      .prepare(`SELECT * FROM song_submissions WHERE id = ?`)
      .bind(submissionId)
      .first<SubmissionRow>();
    return { ok: true, submission: rowToSubmission(created!) };
  }

  /**
   * 作者主动下架或撤回投稿：校验口令后立即生效。
   */
  async takedownByOwner(params: {
    songId: string;
    editTokenHash: string;
    now: string;
  }): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const { songId, editTokenHash, now } = params;
    const [songRow, latestSub] = await Promise.all([
      this.findSongRow(songId),
      this.findLatestSubmissionRow(songId),
    ]);

    const expectedHash = songRow?.edit_token_hash ?? latestSub?.edit_token_hash;
    if (expectedHash === undefined) {
      return { ok: false, status: 404, error: "找不到对应的投稿谱面" };
    }
    if (!timingSafeEqual(expectedHash, editTokenHash)) {
      return { ok: false, status: 403, error: "编辑口令不正确，无法下架这份谱面" };
    }

    if (songRow !== null && songRow.deleted_at === null) {
      await this.db
        .prepare(`UPDATE community_songs SET deleted_at = ?, updated_at = ? WHERE id = ?`)
        .bind(now, now, songId)
        .run();
    }

    const note = songRow !== null ? "作者已主动下架" : "作者已撤回投稿";
    await this.db
      .prepare(
        `UPDATE song_submissions
         SET status = 'rejected', review_note = ?, reviewed_at = ?
         WHERE song_id = ? AND status = 'pending'`,
      )
      .bind(note, now, songId)
      .run();

    return { ok: true };
  }

  async listSubmissionsForAdmin(status: SubmissionStatus | "all"): Promise<AdminSubmissionItem[]> {
    const query =
      status === "all"
        ? this.db
            .prepare(`SELECT * FROM song_submissions ORDER BY created_at DESC LIMIT 100`)
            .all<SubmissionRow>()
        : this.db
            .prepare(
              `SELECT * FROM song_submissions WHERE status = ? ORDER BY created_at DESC LIMIT 100`,
            )
            .bind(status)
            .all<SubmissionRow>();

    const rows = (await query).results;
    const items: AdminSubmissionItem[] = [];
    for (const row of rows) {
      const currentSong = await this.findPublishedSong(row.song_id);
      items.push({
        ...rowToSubmission(row),
        current_song: currentSong,
      });
    }
    return items;
  }

  async reviewSubmission(params: {
    submissionId: string;
    decision: "approve" | "reject";
    reviewNote: string | null;
    now: string;
  }): Promise<
    | { ok: true; submission: SubmissionRecord; song: CommunitySong | null }
    | { ok: false; status: number; error: string }
  > {
    const { submissionId, decision, reviewNote, now } = params;
    const row = await this.db
      .prepare(`SELECT * FROM song_submissions WHERE id = ?`)
      .bind(submissionId)
      .first<SubmissionRow>();

    if (row === null) {
      return { ok: false, status: 404, error: "找不到该审核记录" };
    }
    if (row.status !== "pending") {
      return { ok: false, status: 409, error: "该投稿已被审核处理，无需重复操作" };
    }

    if (decision === "reject") {
      await this.db
        .prepare(
          `UPDATE song_submissions
           SET status = 'rejected', review_note = ?, reviewed_at = ?
           WHERE id = ?`,
        )
        .bind(reviewNote, now, submissionId)
        .run();

      const updatedSub = await this.db
        .prepare(`SELECT * FROM song_submissions WHERE id = ?`)
        .bind(submissionId)
        .first<SubmissionRow>();
      const currentSong = await this.findPublishedSong(row.song_id);
      return { ok: true, submission: rowToSubmission(updatedSub!), song: currentSong };
    }

    const existingSong = await this.findSongRow(row.song_id);
    if (row.action === "update") {
      if (existingSong === null || existingSong.deleted_at !== null) {
        return { ok: false, status: 409, error: "原谱面已下架，无法合并本次修订" };
      }
      await this.db
        .prepare(
          `UPDATE community_songs
           SET instrument = ?, title = ?, subtitle = ?, author = ?, author_url = ?,
               notes = ?, tags_json = ?, difficulty = ?, bpm = ?, sheet = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(
          row.instrument,
          row.title,
          row.subtitle,
          row.author,
          row.author_url,
          row.notes,
          row.tags_json,
          row.difficulty,
          row.bpm,
          row.sheet,
          now,
          row.song_id,
        )
        .run();
    } else {
      if (existingSong !== null) {
        return { ok: false, status: 409, error: "该谱面 ID 已存在，请检查重复审核" };
      }
      await this.db
        .prepare(
          `INSERT INTO community_songs (
            id, instrument, title, subtitle, author, author_url, notes, tags_json,
            difficulty, bpm, sheet, edit_token_hash, author_email, published_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        )
        .bind(
          row.song_id,
          row.instrument,
          row.title,
          row.subtitle,
          row.author,
          row.author_url,
          row.notes,
          row.tags_json,
          row.difficulty,
          row.bpm,
          row.sheet,
          row.edit_token_hash,
          row.author_email,
          now,
          now,
        )
        .run();
    }

    await this.db
      .prepare(
        `UPDATE song_submissions
         SET status = 'approved', review_note = ?, reviewed_at = ?
         WHERE id = ?`,
      )
      .bind(reviewNote, now, submissionId)
      .run();

    const [updatedSub, publishedSong] = await Promise.all([
      this.db
        .prepare(`SELECT * FROM song_submissions WHERE id = ?`)
        .bind(submissionId)
        .first<SubmissionRow>(),
      this.findPublishedSong(row.song_id),
    ]);

    return { ok: true, submission: rowToSubmission(updatedSub!), song: publishedSong };
  }

  async takedownByAdmin(songId: string, now: string): Promise<boolean> {
    const existing = await this.findSongRow(songId);
    if (existing === null || existing.deleted_at !== null) {
      return false;
    }
    await this.db
      .prepare(`UPDATE community_songs SET deleted_at = ?, updated_at = ? WHERE id = ?`)
      .bind(now, now, songId)
      .run();
    await this.db
      .prepare(
        `UPDATE song_submissions
         SET status = 'rejected', review_note = '管理员已下架该谱面', reviewed_at = ?
         WHERE song_id = ? AND status = 'pending'`,
      )
      .bind(now, songId)
      .run();
    return true;
  }
}
