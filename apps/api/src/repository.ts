import type { LocalizedText } from "@bugu-tunes/shared";
import {
  type AdminSubmissionItem,
  type AuthUser,
  type CommunitySong,
  type CreatorSongItem,
  DEFAULT_INSTRUMENT,
  generateSongId,
  type InstrumentId,
  NOTE_KEYS,
  numericSong,
  SONG_FIELDS,
  type SongPayload,
  type SongReportGroup,
  type SongReportRequest,
  type SubmissionAction,
  type SubmissionRecord,
  type SubmissionStatus,
  type UserRole,
} from "@bugu-tunes/shared";
import { generateSubmissionId, generateUserId } from "./crypto";
import { messages } from "./messages";

// 历史谱面可能是字母谱。忽略排版，保留分拍、延音、休止与双音。
const numericSheetSql = NOTE_KEYS.reduce(
  (sql, { key, degree }) => `replace(${sql}, '${key}', '${degree}')`,
  "upper(sheet)",
);
const compactSheetSql = [..." |\t\r\n\v\f\u00a0\u3000"].reduce(
  (sql, char) => `replace(${sql}, char(${char.charCodeAt(0)}), '')`,
  numericSheetSql,
);
const duplicateSongSql = `SELECT song_id, title FROM (
  SELECT id AS song_id, title, sheet FROM community_songs
  WHERE owner_user_id = ? AND instrument = ? AND id <> ? AND deleted_at IS NULL
  UNION ALL
  SELECT song_id, title, sheet FROM song_submissions
  WHERE owner_user_id = ? AND instrument = ? AND song_id <> ? AND status = 'pending'
) WHERE ${compactSheetSql} = ? LIMIT 1`;

interface UserRow {
  id: string;
  username: string;
  username_lower: string;
  password_hash: string;
  role: UserRole;
  email: string | null;
  failed_login_count: number;
  locked_until: string | null;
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
  blueprint_codes_json: string | null;
  ensemble_json: string | null;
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
  blueprint_codes_json: string | null;
  ensemble_json: string | null;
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
  blueprint_codes_json: string | null;
  ensemble_json: string | null;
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
  if (row.blueprint_codes_json !== null)
    payload.blueprint_codes = JSON.parse(row.blueprint_codes_json);
  if (row.ensemble_json !== null) payload.ensemble = JSON.parse(row.ensemble_json);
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

  async findUserByEmail(email: string): Promise<UserRow | null> {
    return this.db
      .prepare(`SELECT * FROM users WHERE email = ?`)
      .bind(email.trim().toLowerCase())
      .first<UserRow>();
  }

  /** 支持用户名或邮箱登录。 */
  async findUserByLoginIdentifier(identifier: string): Promise<UserRow | null> {
    const normalized = identifier.trim().toLowerCase();
    return this.db
      .prepare(`SELECT * FROM users WHERE username_lower = ? OR email = ? LIMIT 1`)
      .bind(normalized, normalized)
      .first<UserRow>();
  }

  async createUser(params: {
    username: string;
    passwordHash: string;
    email: string | null;
    now: string;
  }): Promise<AuthUser> {
    const row = await this.db
      .prepare(
        `INSERT INTO users (id, username, username_lower, password_hash, email, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         RETURNING id, username, role, created_at`,
      )
      .bind(
        generateUserId(),
        params.username,
        params.username.toLowerCase(),
        params.passwordHash,
        params.email,
        params.now,
      )
      .first<AuthUser>();
    return row!;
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

  async deleteExpiredSessions(now: string): Promise<void> {
    await this.db.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).bind(now).run();
  }

  async recordFailedLogin(params: {
    userId: string;
    now: string;
    maxFailures: number;
    lockUntil: string;
  }): Promise<boolean> {
    // 已过锁定期时从第一次错误重新计数。锁定期间的并发请求不能延长锁定时间。
    const row = await this.db
      .prepare(
        `UPDATE users
         SET failed_login_count = CASE WHEN locked_until IS NULL THEN failed_login_count + 1 ELSE 1 END,
             locked_until = CASE WHEN locked_until IS NULL AND failed_login_count + 1 >= ? THEN ? END
         WHERE id = ? AND (locked_until IS NULL OR locked_until <= ?)
         RETURNING locked_until`,
      )
      .bind(params.maxFailures, params.lockUntil, params.userId, params.now)
      .first<{ locked_until: string | null }>();
    return row === null || row.locked_until !== null;
  }

  async resetLoginFailures(userId: string, now: string): Promise<AuthUser | null> {
    return this.db
      .prepare(
        `UPDATE users SET failed_login_count = 0, locked_until = NULL
         WHERE id = ? AND (locked_until IS NULL OR locked_until <= ?)
         RETURNING id, username, role, created_at`,
      )
      .bind(userId, now)
      .first<AuthUser>();
  }

  async updateUsername(params: {
    userId: string;
    oldUsername: string;
    newUsername: string;
    syncAuthor: boolean;
    now: string;
  }): Promise<
    { ok: true; user: AuthUser } | { ok: false; status: 404 | 409; error: LocalizedText }
  > {
    const statements: D1PreparedStatement[] = [
      this.db
        .prepare(
          `UPDATE users
           SET username = ?, username_lower = ?
           WHERE id = ?
           RETURNING id, username, role, created_at`,
        )
        .bind(params.newUsername, params.newUsername.toLowerCase(), params.userId),
    ];
    if (params.syncAuthor && params.oldUsername !== params.newUsername) {
      statements.push(
        this.db
          .prepare(
            `UPDATE community_songs
             SET author = ?, updated_at = ?
             WHERE owner_user_id = ? AND author = ?`,
          )
          .bind(params.newUsername, params.now, params.userId, params.oldUsername),
        this.db
          .prepare(
            `UPDATE song_submissions
             SET author = ?
             WHERE owner_user_id = ? AND status = 'pending' AND author = ?`,
          )
          .bind(params.newUsername, params.userId, params.oldUsername),
      );
    }
    try {
      const results = await this.db.batch(statements);
      const user = (results[0]?.results?.[0] as AuthUser | undefined) ?? null;
      if (user === null) {
        return { ok: false, status: 404, error: messages.login };
      }
      return { ok: true, user };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/unique/i.test(message) && /username_lower/i.test(message)) {
        return { ok: false, status: 409, error: messages.usernameTaken };
      }
      throw error;
    }
  }

  // --- 公开曲库 ---

  async listPublishedSongs(options?: { instrument?: InstrumentId }): Promise<CommunitySong[]> {
    const query =
      options?.instrument !== undefined
        ? this.db
            .prepare(
              `SELECT s.*, u.username AS owner_username
               FROM community_songs s
               JOIN users u ON u.id = s.owner_user_id
               WHERE s.deleted_at IS NULL AND s.instrument = ?
               ORDER BY s.published_at DESC, s.id ASC`,
            )
            .bind(options.instrument)
        : this.db.prepare(
            `SELECT s.*, u.username AS owner_username
             FROM community_songs s
             JOIN users u ON u.id = s.owner_user_id
             WHERE s.deleted_at IS NULL
             ORDER BY s.published_at DESC, s.id ASC`,
          );
    const result = await query.all<CommunitySongRow>();
    return result.results.map(rowToCommunitySong);
  }

  async publishedEnsembleIds(ids: string[]): Promise<string[]> {
    const rows = await this.db
      .prepare(
        `SELECT id FROM community_songs
       WHERE id IN (SELECT value FROM json_each(?)) AND deleted_at IS NULL
         AND instrument IN ('recorder', 'guitar')`,
      )
      .bind(JSON.stringify(ids))
      .all<{ id: string }>();
    return rows.results.map((row) => row.id);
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

  private async findSongOwner(songId: string): Promise<string | null> {
    return this.db
      .prepare(`SELECT owner_user_id FROM song_submissions WHERE song_id = ? LIMIT 1`)
      .bind(songId)
      .first<string>("owner_user_id");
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

  async addSongReport(
    song: { id: string; title: string; version: string; owner: string | null },
    reporter: string,
    report: SongReportRequest,
    now: string,
  ) {
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO song_report_groups (id, song_id, version, title, owner_user_id, reason)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(song_id, version, reason) DO NOTHING`,
        )
        .bind(crypto.randomUUID(), song.id, song.version, song.title, song.owner, report.reason),
      this.db
        .prepare(
          `INSERT INTO song_reports (group_id, reporter_id, description, created_at)
         SELECT id, ?, ?, ? FROM song_report_groups
         WHERE song_id = ? AND version = ? AND reason = ?`,
        )
        .bind(
          reporter,
          report.description?.trim() ?? "",
          now,
          song.id,
          song.version,
          report.reason,
        ),
    ]);
  }

  async listReports(filter: { owner: string } | { songId: string }): Promise<SongReportGroup[]> {
    const byOwner = "owner" in filter;
    const rows = await this.db
      .prepare(
        `SELECT g.song_id, g.title, g.version, g.reason, max(r.id) AS last_id,
         count(DISTINCT r.reporter_id) AS reporter_count,
         CASE WHEN g.owner_user_id IS NULL THEN 'forwarded'
              WHEN g.resolved_through >= max(r.id) THEN 'resolved'
              WHEN g.read_through >= max(r.id) THEN 'read' ELSE 'unread' END AS status,
         json_group_array(json_object('id',r.id,'description',r.description,'created_at',r.created_at)
                          ORDER BY r.id DESC) AS entries
       FROM song_report_groups g JOIN song_reports r ON r.group_id = g.id
       WHERE ${byOwner ? "g.owner_user_id = ?" : "(?1 = '' OR g.song_id = ?1)"}
       GROUP BY g.id ORDER BY last_id DESC`,
      )
      .bind(byOwner ? filter.owner : filter.songId)
      .all<Omit<SongReportGroup, "entries"> & { entries: string }>();
    return rows.results.map((row) => ({ ...row, entries: JSON.parse(row.entries) }));
  }

  // 只处理作者实际看到的反馈，较晚到达的已读请求也不能回退进度。
  async updateReport(owner: string, lastId: number, status: "read" | "resolved") {
    const result = await this.db
      .prepare(
        `UPDATE song_report_groups SET read_through = max(read_through, ?1),
         resolved_through = CASE WHEN ?2 = 'resolved' THEN max(resolved_through, ?1)
                                 ELSE resolved_through END
       WHERE owner_user_id = ?3 AND id = (SELECT group_id FROM song_reports WHERE id = ?1)`,
      )
      .bind(lastId, status, owner)
      .run();
    return result.meta.changes === 1;
  }

  // 只统计当前线上版本尚未处理的反馈。每组只提醒一次，重叠任务不能重复领取。
  async claimReportAlerts(now: string, weekAgo: string, previousRun: string) {
    const rows = await this.db
      .prepare(
        `UPDATE song_report_groups SET alert_claimed_at = ? WHERE id IN (
         SELECT g.id FROM song_report_groups g
         JOIN community_songs s ON s.id = g.song_id AND s.updated_at = g.version
           AND s.owner_user_id = g.owner_user_id AND s.deleted_at IS NULL
         JOIN song_reports r ON r.group_id = g.id AND r.id > g.resolved_through
         WHERE g.owner_user_id IS NOT NULL AND g.alerted_at IS NULL
           AND (g.alert_claimed_at IS NULL OR g.alert_claimed_at <= ?)
         GROUP BY g.id HAVING count(DISTINCT r.reporter_id) >= 3 AND min(r.created_at) <= ?
         ORDER BY min(r.id) LIMIT 10
       ) RETURNING id, song_id, title, reason`,
      )
      .bind(now, previousRun, weekAgo)
      .all<Pick<SongReportGroup, "song_id" | "title" | "reason"> & { id: string }>();
    return rows.results;
  }

  async markReportAlertSent(id: string, now: string) {
    await this.db
      .prepare("UPDATE song_report_groups SET alerted_at = ? WHERE id = ?")
      .bind(now, id)
      .run();
  }

  // --- 创作者名下曲目与投稿 ---

  async listCreatorSongs(userId: string): Promise<CreatorSongItem[]> {
    const [songRowsResult, subRowsResult, reports] = await Promise.all([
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
      this.listReports({ owner: userId }),
    ]);

    const reportsBySong = new Map<string, SongReportGroup[]>();
    for (const report of reports) {
      const group = reportsBySong.get(report.song_id);
      if (group) group.push(report);
      else reportsBySong.set(report.song_id, [report]);
    }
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
        reports: reportsBySong.get(songId) ?? [],
        song: songRow !== null && !deleted ? rowToCommunitySong(songRow) : null,
        deleted,
        latest_submission: latestSub !== null ? rowToSubmission(latestSub) : null,
        sortAt,
      });
    }

    items.sort((a, b) => b.sortAt.localeCompare(a.sortAt));
    return items.map(({ sortAt: _sortAt, ...rest }) => rest);
  }

  async submitSong(params: {
    songId: string | null;
    ownerUserId: string;
    payload: SongPayload;
    now: string;
    maxPending: number | null;
  }): Promise<
    | { ok: true; submission: SubmissionRecord; enteredPending: boolean }
    | { ok: true; song: CommunitySong }
    | { ok: false; status: 403 | 404 | 409 | 429; error: LocalizedText }
  > {
    const { ownerUserId, payload, now, maxPending } = params;
    const tiles = payload.instrument === "music_tiles";
    const codes = payload.blueprint_codes ? JSON.stringify(payload.blueprint_codes) : null;
    const links = payload.ensemble?.length ? payload.ensemble : undefined;
    const ensemble = links ? JSON.stringify(links) : null;
    // 修订未携带 ensemble 时沿用原值。只有显式传 [] 或改为地砖才清空。
    const keepLinks = params.songId !== null && !tiles && payload.ensemble === undefined;
    if (params.songId !== null) {
      const owner = await this.findSongOwner(params.songId);
      if (owner === null) {
        return { ok: false, status: 404, error: messages.submission };
      }
      if (owner !== ownerUserId) {
        return { ok: false, status: 403, error: messages.edit };
      }
      if (!keepLinks) {
        const current = await this.findPublishedSong(params.songId);
        const published = current && numericSong(current);
        const field = tiles ? "blueprint_codes" : "ensemble";
        if (
          published !== null &&
          JSON.stringify(published[field]) !==
            JSON.stringify(tiles ? payload.blueprint_codes : links) &&
          SONG_FIELDS.every(
            (key) =>
              key === field ||
              (key === "instrument"
                ? published.instrument === (payload.instrument ?? DEFAULT_INSTRUMENT)
                : JSON.stringify(published[key]) === JSON.stringify(payload[key])),
          )
        ) {
          // 同步同类待审稿，避免通过后把旧关联或蓝图码写回公开曲谱。
          const [saved] = await this.db.batch([
            this.db
              .prepare(
                `UPDATE community_songs SET blueprint_codes_json = ?, ensemble_json = ?, updated_at = ?
                 WHERE id = ? AND owner_user_id = ? AND deleted_at IS NULL AND updated_at = ?`,
              )
              .bind(codes, ensemble, now, params.songId, ownerUserId, published.updated_at),
            this.db
              .prepare(
                `UPDATE song_submissions SET blueprint_codes_json = ?, ensemble_json = ?
                 WHERE song_id = ? AND owner_user_id = ? AND status = 'pending'
                   AND (instrument = 'music_tiles') = ? AND changes() = 1`,
              )
              .bind(codes, ensemble, params.songId, ownerUserId, Number(tiles)),
          ]);
          if (saved.meta.changes !== 1) {
            return { ok: false, status: 409, error: messages.changed };
          }
          return {
            ok: true,
            song: {
              ...published,
              blueprint_codes: payload.blueprint_codes,
              ensemble: links,
              updated_at: now,
            },
          };
        }
      }
    }

    const songId = params.songId ?? (await this.allocateUniqueSongId());
    // 查重和入队使用同一条 SQL，防止连点或并发请求各自插入一份。
    const scope = [ownerUserId, payload.instrument ?? DEFAULT_INSTRUMENT, songId];
    const duplicateArgs = [...scope, ...scope, payload.sheet.replace(/[\s|]/g, "")];
    // 新入队和覆盖待审稿分别绑定不同的审核 ID。根据 RETURNING 判断实际写入分支，
    // 并发改稿时只有插入者需要发通知，旧页面也无法批准新内容。
    // 修订写入时原投稿必须仍然存在，避免并发删除后重新创建。
    const insertId = generateSubmissionId();
    const replacementId = generateSubmissionId();
    const row = await this.db
      .prepare(
        `INSERT INTO song_submissions (
           id, song_id, owner_user_id, action, instrument, title, subtitle, author,
           author_url, notes, tags_json, blueprint_codes_json, ensemble_json, difficulty, bpm, sheet, created_at
         )
         SELECT ?, ?, ?, CASE WHEN EXISTS (SELECT 1 FROM song_submissions WHERE song_id = ? AND status = 'approved')
           THEN 'update' ELSE 'create' END, ?, ?, ?, ?, ?, ?, ?, ?,
           CASE WHEN ? THEN CASE WHEN EXISTS (SELECT 1 FROM community_songs WHERE id = ?)
             THEN (SELECT ensemble_json FROM community_songs WHERE id = ?)
             ELSE (SELECT ensemble_json FROM song_submissions WHERE song_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1)
           END ELSE ? END,
           ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM community_songs WHERE id = ? AND deleted_at IS NOT NULL)
           AND (? IS NULL OR EXISTS (
             SELECT 1 FROM song_submissions WHERE song_id = ? AND owner_user_id = ?
           ))
           AND NOT EXISTS (${duplicateSongSql})
           AND (? IS NULL OR (SELECT COUNT(*) FROM song_submissions
             WHERE owner_user_id = ? AND status = 'pending' AND song_id <> ?) < ?)
         ON CONFLICT(song_id) WHERE status = 'pending' DO UPDATE SET
           id = ?, instrument = excluded.instrument, title = excluded.title,
           subtitle = excluded.subtitle, author = excluded.author, author_url = excluded.author_url,
           notes = excluded.notes, tags_json = excluded.tags_json, blueprint_codes_json = excluded.blueprint_codes_json,
           ensemble_json = CASE WHEN ? THEN song_submissions.ensemble_json ELSE excluded.ensemble_json END,
           difficulty = excluded.difficulty,
           bpm = excluded.bpm, sheet = excluded.sheet, created_at = excluded.created_at,
           ai_reviewed_at = NULL, review_note = NULL
         WHERE song_submissions.owner_user_id = excluded.owner_user_id
         RETURNING *`,
      )
      .bind(
        insertId,
        songId,
        ownerUserId,
        songId,
        payload.instrument ?? DEFAULT_INSTRUMENT,
        payload.title,
        payload.subtitle ?? null,
        payload.author ?? null,
        payload.author_url ?? null,
        payload.notes ?? null,
        payload.tags ? JSON.stringify(payload.tags) : null,
        codes,
        Number(keepLinks),
        songId,
        songId,
        songId,
        ensemble,
        payload.difficulty ?? null,
        payload.bpm,
        payload.sheet,
        now,
        songId,
        params.songId,
        songId,
        ownerUserId,
        ...duplicateArgs,
        maxPending,
        ownerUserId,
        songId,
        maxPending,
        replacementId,
        Number(keepLinks),
      )
      .first<SubmissionRow>();

    if (row !== null) {
      return { ok: true, submission: rowToSubmission(row), enteredPending: row.id === insertId };
    }
    if (
      params.songId !== null &&
      (await this.db
        .prepare(
          `SELECT 1 WHERE EXISTS (SELECT 1 FROM community_songs WHERE id = ? AND deleted_at IS NOT NULL)
             OR NOT EXISTS (SELECT 1 FROM song_submissions WHERE song_id = ?)`,
        )
        .bind(songId, songId)
        .first())
    ) {
      return { ok: false, status: 409, error: messages.deleted };
    }
    const duplicate = await this.db
      .prepare(duplicateSongSql)
      .bind(...duplicateArgs)
      .first<{ song_id: string; title: string }>();
    if (duplicate) {
      return {
        ok: false,
        status: 409,
        error: {
          "zh-CN": `你已投稿过相同的谱面《${duplicate.title}》（${duplicate.song_id}），请在「我的投稿」里修改原谱。`,
          "zh-TW": `你已投稿過相同的譜面《${duplicate.title}》（${duplicate.song_id}），請在「我的投稿」裡修改原譜。`,
          en: `You already submitted this score as “${duplicate.title}” (${duplicate.song_id}). Edit it in My submissions.`,
          ja: `同じ楽譜「${duplicate.title}」（${duplicate.song_id}）を投稿済みです。自分の投稿から元の楽譜を編集してください。`,
        },
      };
    }
    return {
      ok: false,
      status: 429,
      error: {
        "zh-CN": `待审核投稿已达上限（最多同时 ${maxPending} 条），请等待审核完成或撤回旧投稿后再提交`,
        "zh-TW": `待審核投稿已達上限（最多同時 ${maxPending} 條），請等待審核完成或撤回舊投稿後再提交`,
        en: `You can have up to ${maxPending} pending submissions. Wait for a review or withdraw an earlier submission.`,
        ja: `審査待ちは最大${maxPending}件です。審査が終わるまで待つか、以前の投稿を取り消してください。`,
      },
    };
  }

  async takedownByOwner(params: {
    songId: string;
    ownerUserId: string;
    now: string;
  }): Promise<
    { ok: true; unpublished: boolean } | { ok: false; status: 403 | 404; error: LocalizedText }
  > {
    const { songId, ownerUserId, now } = params;
    const owner = await this.findSongOwner(songId);
    if (owner === null) {
      return { ok: false, status: 404, error: messages.submission };
    }
    if (owner !== ownerUserId) {
      return { ok: false, status: 403, error: messages.remove };
    }

    const [unpublished] = await this.db.batch([
      this.db
        .prepare(
          `UPDATE community_songs SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND owner_user_id = ? AND deleted_at IS NULL`,
        )
        .bind(now, now, songId, ownerUserId),
      this.db
        .prepare(
          `UPDATE song_submissions
         SET status = 'rejected', reviewed_at = ?,
             review_note = CASE WHEN EXISTS (SELECT 1 FROM community_songs WHERE id = ?)
               THEN '作者已主动下架' ELSE '作者已撤回投稿' END
         WHERE song_id = ? AND owner_user_id = ? AND status = 'pending'`,
        )
        .bind(now, songId, songId, ownerUserId),
    ]);
    return { ok: true, unpublished: unpublished.meta.changes === 1 };
  }

  async removeCreatorSong(params: {
    songId: string;
    ownerUserId: string;
  }): Promise<{ ok: true } | { ok: false; status: 403 | 404 | 409; error: LocalizedText }> {
    const { songId, ownerUserId } = params;
    // 整首歌没有公开版或待审稿时，才能一次删除全部修订及已下架的曲谱。
    const [removed] = await this.db.batch([
      this.db
        .prepare(
          `DELETE FROM song_submissions
           WHERE song_id = ? AND owner_user_id = ?
             AND NOT EXISTS (SELECT 1 FROM community_songs WHERE id = ? AND deleted_at IS NULL)
             AND NOT EXISTS (SELECT 1 FROM song_submissions WHERE song_id = ? AND status = 'pending')`,
        )
        .bind(songId, ownerUserId, songId, songId),
      this.db
        .prepare(
          `DELETE FROM community_songs
           WHERE id = ? AND owner_user_id = ? AND deleted_at IS NOT NULL AND changes() > 0`,
        )
        .bind(songId, ownerUserId),
    ]);
    if (removed.meta.changes > 0) return { ok: true };

    const owner = await this.findSongOwner(songId);
    if (owner === null) return { ok: false, status: 404, error: messages.submission };
    if (owner !== ownerUserId) return { ok: false, status: 403, error: messages.deleteRecord };
    return { ok: false, status: 409, error: messages.activeSubmission };
  }

  // --- 管理员审核 ---

  async claimAiReviews(now: string) {
    // 一条 SQL 领取，重叠的定时任务不会拿到同一版谱。只返回模型需要的字段。
    const rows = await this.db
      .prepare(
        `UPDATE song_submissions SET ai_reviewed_at = ?
       WHERE id IN (
         SELECT id FROM song_submissions WHERE status = 'pending' AND ai_reviewed_at IS NULL
         ORDER BY created_at, rowid LIMIT 10
       )
       RETURNING id, instrument, bpm, sheet, ensemble_json IS NOT NULL AS linked`,
      )
      .bind(now)
      .all<{ id: string; instrument: InstrumentId; bpm: number; sheet: string; linked: number }>();
    return rows.results;
  }

  async pendingReviewAlerts(ids: string[], expiredBefore: string) {
    // 只通知仍待审的版本。上次执行中断或飞书未送达的稿件，下一轮直接转人工。
    const rows = await this.db
      .prepare(
        `SELECT id, song_id, title FROM song_submissions
       WHERE status = 'pending' AND ai_reviewed_at IS NOT NULL AND review_note IS NULL
         AND (id IN (SELECT value FROM json_each(?)) OR ai_reviewed_at <= ?)
       ORDER BY ai_reviewed_at, created_at LIMIT 10`,
      )
      .bind(JSON.stringify(ids), expiredBefore)
      .all<{ id: string; song_id: string; title: string }>();
    return rows.results;
  }

  async markReviewAlertsSent(ids: string[]) {
    await this.db
      .prepare(
        `UPDATE song_submissions SET review_note = '已转人工复核'
       WHERE status = 'pending' AND id IN (SELECT value FROM json_each(?))`,
      )
      .bind(JSON.stringify(ids))
      .run();
  }

  async listSubmissionsForAdmin(
    status: SubmissionStatus | "all",
    songId?: string,
  ): Promise<AdminSubmissionItem[]> {
    const filters: string[] = [];
    const values: string[] = [];
    if (status !== "all") {
      filters.push("sub.status = ?");
      values.push(status);
    }
    if (songId) {
      filters.push("sub.song_id = ?");
      values.push(songId);
    }
    const query = this.db.prepare(
      `SELECT sub.*, u.username AS owner_username,
         CASE WHEN s.id IS NOT NULL THEN json_object(
           'id', s.id, 'owner_user_id', s.owner_user_id, 'owner_username', u.username,
           'instrument', s.instrument, 'title', s.title, 'subtitle', s.subtitle,
           'author', s.author, 'author_url', s.author_url, 'notes', s.notes,
           'blueprint_codes_json', s.blueprint_codes_json, 'ensemble_json', s.ensemble_json,
           'tags_json', s.tags_json, 'difficulty', s.difficulty, 'bpm', s.bpm,
           'sheet', s.sheet, 'published_at', s.published_at, 'updated_at', s.updated_at
         ) END AS current_song
       FROM song_submissions sub
       JOIN users u ON u.id = sub.owner_user_id
       LEFT JOIN community_songs s ON s.id = sub.song_id AND s.deleted_at IS NULL
       ${filters.length ? `WHERE ${filters.join(" AND ")}` : ""}
       ORDER BY sub.created_at DESC, sub.rowid DESC
       LIMIT 100`,
    );
    const rows = await (values.length ? query.bind(...values) : query).all<
      SubmissionRow & { owner_username: string; current_song: string | null }
    >();
    return rows.results.map((row) => ({
      ...rowToSubmission(row),
      owner_username: row.owner_username,
      current_song:
        row.current_song === null ? null : rowToCommunitySong(JSON.parse(row.current_song)),
    }));
  }

  async reviewSubmission(params: {
    submissionId: string;
    decision: "approve" | "reject";
    reviewNote: string | null;
    now: string;
  }): Promise<
    | { ok: true; submission: SubmissionRecord; song: CommunitySong | null }
    | { ok: false; status: 409; error: LocalizedText }
  > {
    const { submissionId, decision, reviewNote, now } = params;
    let row: SubmissionRow | undefined | null;
    if (decision === "reject") {
      row = await this.db
        .prepare(
          `UPDATE song_submissions SET status = 'rejected', review_note = ?, reviewed_at = ?
           WHERE id = ? AND status = 'pending' RETURNING *`,
        )
        .bind(reviewNote, now, submissionId)
        .first<SubmissionRow>();
    } else {
      // 只发布当前仍在审核中的版本。发布和标记通过在同一笔 D1 事务中完成。
      const [, reviewed] = await this.db.batch<SubmissionRow>([
        this.db
          .prepare(
            `INSERT INTO community_songs (
             id, owner_user_id, instrument, title, subtitle, author, author_url, notes, tags_json, blueprint_codes_json,
             ensemble_json, difficulty, bpm, sheet, published_at, updated_at
           )
           SELECT song_id, owner_user_id, instrument, title, subtitle, author, author_url, notes,
                  tags_json, blueprint_codes_json, ensemble_json, difficulty, bpm, sheet, ?, ?
           FROM song_submissions
           WHERE id = ? AND status = 'pending'
           ON CONFLICT(id) DO UPDATE SET
             instrument = excluded.instrument, title = excluded.title, subtitle = excluded.subtitle,
             author = excluded.author, author_url = excluded.author_url, notes = excluded.notes,
             tags_json = excluded.tags_json, blueprint_codes_json = excluded.blueprint_codes_json,
             ensemble_json = excluded.ensemble_json, difficulty = excluded.difficulty, bpm = excluded.bpm,
             sheet = excluded.sheet, updated_at = excluded.updated_at
           WHERE community_songs.deleted_at IS NULL AND community_songs.owner_user_id = excluded.owner_user_id`,
          )
          .bind(now, now, submissionId),
        this.db
          .prepare(
            `UPDATE song_submissions SET status = 'approved', review_note = ?, reviewed_at = ?
           WHERE id = ? AND status = 'pending' AND changes() = 1 RETURNING *`,
          )
          .bind(reviewNote, now, submissionId),
      ]);
      row = reviewed.results[0];
    }
    if (!row) {
      return { ok: false, status: 409, error: messages.changed };
    }
    const song = await this.findPublishedSong(row.song_id);
    return { ok: true, submission: rowToSubmission(row), song };
  }

  async approveSubmissionsBatch(params: {
    submissionIds: string[];
    now: string;
  }): Promise<{ approvedIds: string[]; skippedIds: string[] }> {
    const approvedIds: string[] = [];
    const skippedIds: string[] = [];
    const pending = await this.db
      .prepare(
        `SELECT sub.id FROM song_submissions sub
       LEFT JOIN community_songs s ON s.id = sub.song_id AND s.deleted_at IS NULL
       WHERE sub.status = 'pending' AND sub.id IN (SELECT value FROM json_each(?))
         AND (sub.action = 'create' OR s.id IS NOT NULL)`,
      )
      .bind(JSON.stringify(params.submissionIds))
      .all<{ id: string }>();
    const eligible = new Set(pending.results.map((row) => row.id));
    for (const submissionId of params.submissionIds) {
      if (!eligible.has(submissionId)) {
        skippedIds.push(submissionId);
        continue;
      }
      const result = await this.reviewSubmission({
        submissionId,
        decision: "approve",
        reviewNote: null,
        now: params.now,
      });
      if (result.ok) {
        approvedIds.push(submissionId);
      } else {
        skippedIds.push(submissionId);
      }
    }
    return { approvedIds, skippedIds };
  }

  async requestChanges(
    songId: string,
    updatedAt: string,
    note: string,
    now: string,
  ): Promise<boolean> {
    // 同一事务退回最新待审稿；没有待审稿时从线上版本生成可编辑的驳回记录。
    // 保留已批准的历史和原曲 ID。作者自行下架的 deleted_at 记录不参与此流程。
    const [, , removed] = await this.db.batch([
      this.db
        .prepare(
          `UPDATE song_submissions SET status = 'rejected', review_note = ?, reviewed_at = ?
         WHERE song_id = ? AND status = 'pending' AND EXISTS (
           SELECT 1 FROM community_songs WHERE id = ? AND deleted_at IS NULL AND updated_at = ?
         )`,
        )
        .bind(note, now, songId, songId, updatedAt),
      this.db
        .prepare(
          `INSERT INTO song_submissions (
           id, song_id, owner_user_id, action, status, instrument, title, subtitle, author,
           author_url, notes, tags_json, blueprint_codes_json, ensemble_json, difficulty, bpm, sheet,
           review_note, created_at, reviewed_at
         )
         SELECT ?, id, owner_user_id, 'update', 'rejected', instrument, title, subtitle, author,
                author_url, notes, tags_json, blueprint_codes_json, ensemble_json, difficulty, bpm, sheet, ?, ?, ?
         FROM community_songs WHERE id = ? AND deleted_at IS NULL AND updated_at = ? AND changes() = 0`,
        )
        .bind(generateSubmissionId(), note, now, now, songId, updatedAt),
      this.db
        .prepare(
          "DELETE FROM community_songs WHERE id = ? AND deleted_at IS NULL AND updated_at = ?",
        )
        .bind(songId, updatedAt),
    ]);
    return removed.meta.changes === 1;
  }

  async takedownByAdmin(songId: string, now: string): Promise<boolean> {
    const [deleted] = await this.db.batch([
      this.db
        .prepare(
          `UPDATE community_songs SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL`,
        )
        .bind(now, now, songId),
      this.db
        .prepare(
          `UPDATE song_submissions
         SET status = 'rejected', review_note = '管理员已下架该谱面', reviewed_at = ?
         WHERE song_id = ? AND status = 'pending' AND changes() = 1`,
        )
        .bind(now, songId),
    ]);
    return deleted.meta.changes === 1;
  }
}
