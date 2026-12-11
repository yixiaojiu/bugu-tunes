import {
  type AdminSubmissionItem,
  type AuthUser,
  type CommunitySong,
  type CreatorSongItem,
  DEFAULT_INSTRUMENT,
  generateSongId,
  type InstrumentId,
  type SongPayload,
  type SubmissionAction,
  type SubmissionRecord,
  type SubmissionStatus,
  type UserRole,
} from "@bugu-tunes/shared";
import { generateSubmissionId, generateUserId } from "./crypto";

interface UserRow {
  id: string;
  username: string;
  username_lower: string;
  password_hash: string;
  role: UserRole;
  email: string | null;
  created_at: string;
}

interface CommunitySongRow {
  id: string;
  owner_user_id: string;
  owner_username?: string;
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
  published_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface SubmissionRow {
  id: string;
  song_id: string;
  owner_user_id: string;
  owner_username?: string;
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
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

function rowToAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    created_at: row.created_at,
  };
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
    owner_user_id: row.owner_user_id,
    owner_username: row.owner_username ?? "",
    ...rowToPayload(row),
    published_at: row.published_at,
    updated_at: row.updated_at,
  };
}

function rowToSubmission(row: SubmissionRow): SubmissionRecord {
  return {
    id: row.id,
    song_id: row.song_id,
    owner_user_id: row.owner_user_id,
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

  // --- 用户与会话 ---

  async findUserByUsername(username: string): Promise<UserRow | null> {
    return this.db
      .prepare(`SELECT * FROM users WHERE username_lower = ?`)
      .bind(username.trim().toLowerCase())
      .first<UserRow>();
  }

  async createUser(params: {
    username: string;
    passwordHash: string;
    role: UserRole;
    email: string | null;
    now: string;
  }): Promise<AuthUser> {
    const id = generateUserId();
    await this.db
      .prepare(
        `INSERT INTO users (id, username, username_lower, password_hash, role, email, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        params.username,
        params.username.toLowerCase(),
        params.passwordHash,
        params.role,
        params.email,
        params.now,
      )
      .run();

    const created = await this.db
      .prepare(`SELECT * FROM users WHERE id = ?`)
      .bind(id)
      .first<UserRow>();
    return rowToAuthUser(created!);
  }

  async updateUserRole(userId: string, role: UserRole): Promise<AuthUser> {
    await this.db.prepare(`UPDATE users SET role = ? WHERE id = ?`).bind(role, userId).run();
    const row = await this.db
      .prepare(`SELECT * FROM users WHERE id = ?`)
      .bind(userId)
      .first<UserRow>();
    return rowToAuthUser(row!);
  }

  async createSession(params: {
    tokenHash: string;
    userId: string;
    expiresAt: string;
    now: string;
  }): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(params.tokenHash, params.userId, params.expiresAt, params.now)
      .run();
  }

  async findUserBySessionTokenHash(tokenHash: string, now: string): Promise<AuthUser | null> {
    const row = await this.db
      .prepare(
        `SELECT u.*
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?`,
      )
      .bind(tokenHash, now)
      .first<UserRow>();
    return row ? rowToAuthUser(row) : null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
  }

  // --- 公开曲库 ---

  async listPublishedSongs(): Promise<CommunitySong[]> {
    const result = await this.db
      .prepare(
        `SELECT s.*, u.username AS owner_username
         FROM community_songs s
         JOIN users u ON u.id = s.owner_user_id
         WHERE s.deleted_at IS NULL
         ORDER BY s.published_at DESC, s.id ASC`,
      )
      .all<CommunitySongRow>();
    return result.results.map(rowToCommunitySong);
  }

  async findPublishedSong(songId: string): Promise<CommunitySong | null> {
    const row = await this.db
      .prepare(
        `SELECT s.*, u.username AS owner_username
         FROM community_songs s
         JOIN users u ON u.id = s.owner_user_id
         WHERE s.id = ? AND s.deleted_at IS NULL`,
      )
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

  // --- 创作者名下曲目与投稿 ---

  async listCreatorSongs(userId: string): Promise<CreatorSongItem[]> {
    const [songRowsResult, subRowsResult] = await Promise.all([
      this.db
        .prepare(
          `SELECT s.*, u.username AS owner_username
           FROM community_songs s
           JOIN users u ON u.id = s.owner_user_id
           WHERE s.owner_user_id = ?`,
        )
        .bind(userId)
        .all<CommunitySongRow>(),
      this.db
        .prepare(
          `SELECT * FROM song_submissions
           WHERE owner_user_id = ?
           ORDER BY created_at DESC, rowid DESC`,
        )
        .bind(userId)
        .all<SubmissionRow>(),
    ]);

    const songById = new Map<string, CommunitySongRow>();
    for (const row of songRowsResult.results) {
      songById.set(row.id, row);
    }

    const latestSubBySongId = new Map<string, SubmissionRow>();
    for (const row of subRowsResult.results) {
      if (!latestSubBySongId.has(row.song_id)) {
        latestSubBySongId.set(row.song_id, row);
      }
    }

    const allSongIds = new Set<string>([...songById.keys(), ...latestSubBySongId.keys()]);
    const items: (CreatorSongItem & { sortAt: string })[] = [];

    for (const songId of allSongIds) {
      const songRow = songById.get(songId) ?? null;
      const latestSub = latestSubBySongId.get(songId) ?? null;
      const deleted = songRow !== null && songRow.deleted_at !== null;
      const sortAt = latestSub?.created_at ?? songRow?.updated_at ?? "";
      items.push({
        song_id: songId,
        song: songRow !== null && !deleted ? rowToCommunitySong(songRow) : null,
        deleted,
        latest_submission: latestSub !== null ? rowToSubmission(latestSub) : null,
        sortAt,
      });
    }

    items.sort((a, b) => b.sortAt.localeCompare(a.sortAt));
    return items.map(({ sortAt: _sortAt, ...rest }) => rest);
  }

  async createSubmission(params: {
    ownerUserId: string;
    payload: SongPayload;
    now: string;
  }): Promise<SubmissionRecord> {
    const songId = await this.allocateUniqueSongId();
    const submissionId = generateSubmissionId();
    const { ownerUserId, payload, now } = params;

    await this.db
      .prepare(
        `INSERT INTO song_submissions (
          id, song_id, owner_user_id, action, status, instrument, title, subtitle, author,
          author_url, notes, tags_json, difficulty, bpm, sheet, review_note, created_at, reviewed_at
        ) VALUES (?, ?, ?, 'create', 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)`,
      )
      .bind(
        submissionId,
        songId,
        ownerUserId,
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
      )
      .run();

    const created = await this.db
      .prepare(`SELECT * FROM song_submissions WHERE id = ?`)
      .bind(submissionId)
      .first<SubmissionRow>();

    return rowToSubmission(created!);
  }

  async submitRevision(params: {
    songId: string;
    ownerUserId: string;
    payload: SongPayload;
    now: string;
  }): Promise<
    { ok: true; submission: SubmissionRecord } | { ok: false; status: number; error: string }
  > {
    const { songId, ownerUserId, payload, now } = params;
    const [songRow, latestSub] = await Promise.all([
      this.findSongRow(songId),
      this.findLatestSubmissionRow(songId),
    ]);

    const realOwnerId = songRow?.owner_user_id ?? latestSub?.owner_user_id;
    if (realOwnerId === undefined) {
      return { ok: false, status: 404, error: "找不到对应的投稿谱面" };
    }
    if (realOwnerId !== ownerUserId) {
      return { ok: false, status: 403, error: "你只能修改自己投稿的谱面" };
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

    await this.db
      .prepare(
        `INSERT INTO song_submissions (
          id, song_id, owner_user_id, action, status, instrument, title, subtitle, author,
          author_url, notes, tags_json, difficulty, bpm, sheet, review_note, created_at, reviewed_at
        ) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)`,
      )
      .bind(
        submissionId,
        songId,
        ownerUserId,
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
        now,
      )
      .run();

    const created = await this.db
      .prepare(`SELECT * FROM song_submissions WHERE id = ?`)
      .bind(submissionId)
      .first<SubmissionRow>();
    return { ok: true, submission: rowToSubmission(created!) };
  }

  async takedownByOwner(params: {
    songId: string;
    ownerUserId: string;
    now: string;
  }): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const { songId, ownerUserId, now } = params;
    const [songRow, latestSub] = await Promise.all([
      this.findSongRow(songId),
      this.findLatestSubmissionRow(songId),
    ]);

    const realOwnerId = songRow?.owner_user_id ?? latestSub?.owner_user_id;
    if (realOwnerId === undefined) {
      return { ok: false, status: 404, error: "找不到对应的投稿谱面" };
    }
    if (realOwnerId !== ownerUserId) {
      return { ok: false, status: 403, error: "你只能下架自己投稿的谱面" };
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

  // --- 管理员审核 ---

  async listSubmissionsForAdmin(status: SubmissionStatus | "all"): Promise<AdminSubmissionItem[]> {
    const query =
      status === "all"
        ? this.db
            .prepare(
              `SELECT sub.*, u.username AS owner_username
               FROM song_submissions sub
               JOIN users u ON u.id = sub.owner_user_id
               ORDER BY sub.created_at DESC
               LIMIT 100`,
            )
            .all<SubmissionRow>()
        : this.db
            .prepare(
              `SELECT sub.*, u.username AS owner_username
               FROM song_submissions sub
               JOIN users u ON u.id = sub.owner_user_id
               WHERE sub.status = ?
               ORDER BY sub.created_at DESC
               LIMIT 100`,
            )
            .bind(status)
            .all<SubmissionRow>();

    const rows = (await query).results;
    const items: AdminSubmissionItem[] = [];
    for (const row of rows) {
      const currentSong = await this.findPublishedSong(row.song_id);
      items.push({
        ...rowToSubmission(row),
        owner_username: row.owner_username ?? "",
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
            id, owner_user_id, instrument, title, subtitle, author, author_url, notes, tags_json,
            difficulty, bpm, sheet, published_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        )
        .bind(
          row.song_id,
          row.owner_user_id,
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
