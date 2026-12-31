import {
  type AdminBatchApproveRequest,
  type AdminReviewRequest,
  type AuthUser,
  errorMessage,
  type Language,
  languageFromTag,
  type LoginRequest,
  legacySong,
  normalizeOptionalEmail,
  numericSong,
  REPORT_REASONS,
  type RegisterRequest,
  type RequestChanges,
  type Song,
  type SongReportRequest,
  type SubmissionStatus,
  type SubmitSongRequest,
  type UpdateUsernameRequest,
  validatePassword,
  validateSubmissionSong,
  validateUsername,
} from "@bugu-tunes/shared";
import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { cors } from "hono/cors";
import { fetchSponsorCount } from "./afdian";
import { queryAdminAnalytics, recordSongsFeedVisit } from "./analytics";
import { builtInSongs as defaultBuiltInSongs, ensemblePicks } from "./builtin-songs";
import {
  type EdgeCache,
  getDefaultEdgeCache,
  type SongsFeedVersion,
} from "./cache";
import { generateSessionToken, hashPassword, sha256Hex, verifyPassword } from "./crypto";
import type { Env } from "./env";
import { notifySongReport, notifySubmission } from "./feishu";
import { messages } from "./messages";
import { CommunityRepository } from "./repository";
import { buildSongsFeed, saveSongsFeed } from "./songs-feed";
import { verifyTurnstileToken } from "./turnstile";

function requestLanguage(c: Context<{ Bindings: Env }>): Language {
  const tag = c.req.header("Accept-Language")?.split(/[,;]/, 1)[0];
  return (tag && languageFromTag(tag)) || "zh-CN";
}

// 内置曲库和单曲详情继续使用边缘缓存。
const EDGE_CACHE_TTL_MS = 15 * 60 * 1000;
const SESSION_COOKIE_NAME = "bugu_session";
/** 非敏感登录标记 Cookie（非 HttpOnly），让前端跳过对未登录游客的 /auth/me 请求以省 Worker 额度。 */
const SESSION_HINT_COOKIE_NAME = "bugu_logged_in";
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const MAX_PENDING_SUBMISSIONS_PER_USER = 10;
const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCK_SECONDS = 15 * 60;

async function parseJsonBody<T>(c: Context<{ Bindings: Env }>): Promise<T | null> {
  try {
    const body = await c.req.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return null;
    }
    return body as T;
  } catch {
    return null;
  }
}

function runBackground(c: Context<{ Bindings: Env }>, task: Promise<unknown>): Promise<void> {
  try {
    c.executionCtx.waitUntil(task);
    return Promise.resolve();
  } catch {
    return task.then(
      () => undefined,
      () => undefined,
    );
  }
}

function matchesIfNoneMatch(headerValue: string | undefined, etag: string | null): boolean {
  if (!headerValue || !etag) {
    return false;
  }
  const normalizedTarget = etag.replace(/^W\//, "").trim();
  return headerValue.split(",").some((part) => {
    const token = part.trim();
    return token === "*" || token.replace(/^W\//, "") === normalizedTarget;
  });
}

function conditionalResponse(c: Context<{ Bindings: Env }>, response: Response): Response {
  if (!matchesIfNoneMatch(c.req.header("If-None-Match"), response.headers.get("ETag"))) {
    return response;
  }
  void response.body?.cancel();
  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  return new Response(null, { status: 304, headers });
}

function isHttpsRequest(c: Context<{ Bindings: Env }>): boolean {
  return new URL(c.req.url).protocol === "https:";
}

export interface AppOptions {
  fetchImpl?: typeof fetch;
  now?: () => string;
  /** 注入边缘缓存实现；默认在 Workers/Pages 运行时自动使用 caches.default。 */
  cache?: EdgeCache | null;
  /** 注入内置曲库列表（默认复用网站内置曲库，供测试覆写）。 */
  builtInSongs?: readonly Song[];
}

export function createApp(options: AppOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => new Date().toISOString());
  const resolveCache = () => (options.cache !== undefined ? options.cache : getDefaultEdgeCache());
  const builtInSongs = options.builtInSongs ?? defaultBuiltInSongs;
  const builtinInstruments = new Map(builtInSongs.map((song) => [song.id, song.instrument]));
  const app = new Hono<{ Bindings: Env }>();
  const reporting = new Set<string>();

  async function refreshPublishedSongs(c: Context<{ Bindings: Env }>, songId?: string) {
    if (songId) {
      await resolveCache()?.delete(`${new URL(c.req.url).origin}/api/v3/songs/${songId}`);
    }
    const feeds = buildSongsFeed(new CommunityRepository(c.env.DB), builtInSongs, now());
    await runBackground(c, feeds.then((data) => saveSongsFeed(c.env.SONGS_CACHE, data)));
  }

  async function issueSessionCookie(
    c: Context<{ Bindings: Env }>,
    repo: CommunityRepository,
    userId: string,
  ): Promise<void> {
    const token = generateSessionToken();
    const tokenHash = await sha256Hex(token);
    const currentIso = now();
    const expiresAt = new Date(
      Date.parse(currentIso) + SESSION_MAX_AGE_SECONDS * 1000,
    ).toISOString();

    await repo.createSession({ tokenHash, userId, expiresAt, now: currentIso });
    await runBackground(c, repo.deleteExpiredSessions(currentIso));
    const secure = isHttpsRequest(c);
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure,
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    setCookie(c, SESSION_HINT_COOKIE_NAME, "1", {
      httpOnly: false,
      sameSite: "Lax",
      secure,
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
  }

  async function resolveCurrentUser(c: Context<{ Bindings: Env }>): Promise<AuthUser | null> {
    const token = getCookie(c, SESSION_COOKIE_NAME)?.trim();
    const user = token
      ? await new CommunityRepository(c.env.DB).findUserBySessionTokenHash(
          await sha256Hex(token),
          now(),
        )
      : null;
    if (user === null && getCookie(c, SESSION_HINT_COOKIE_NAME)) {
      deleteCookie(c, SESSION_HINT_COOKIE_NAME, {
        path: "/",
        sameSite: "Lax",
        secure: isHttpsRequest(c),
      });
    }
    return user;
  }

  async function requireAuth(
    c: Context<{ Bindings: Env }>,
  ): Promise<{ user: AuthUser } | { response: Response }> {
    const user = await resolveCurrentUser(c);
    if (user === null) {
      return { response: c.json({ error: messages.login[requestLanguage(c)] }, 401) };
    }
    return { user };
  }

  async function requireAdmin(
    c: Context<{ Bindings: Env }>,
  ): Promise<{ user: AuthUser } | { response: Response }> {
    const auth = await requireAuth(c);
    if ("response" in auth) {
      return auth;
    }
    if (auth.user.role !== "admin") {
      return { response: c.json({ error: messages.admin[requestLanguage(c)] }, 403) };
    }
    return auth;
  }

  // 仅允许单曲公开读取跨域，不经过下方带凭据的站内 CORS 中间件。
  const songPath = "/api/v3/songs/:id";
  const publicRead = cors({
    origin: "*",
    allowMethods: ["GET", "HEAD"],
    allowHeaders: ["If-None-Match"],
    exposeHeaders: ["ETag", "X-Cache"],
    maxAge: 86400,
  });
  app.options(songPath, publicRead);
  app.get(songPath, publicRead, async (c) => {
    const id = c.req.param("id");
    if (!/^[a-z0-9]{8}$/.test(id)) return c.json({ error: "Song not found" }, 404);
    const cache = resolveCache();
    const key = `${new URL(c.req.url).origin}/api/v3/songs/${id}`;
    const cached = await cache?.match(key);
    if (cached) {
      const response = new Response(cached.body, cached);
      response.headers.set("X-Cache", "HIT");
      return conditionalResponse(c, response);
    }

    const repo = new CommunityRepository(c.env.DB);
    const builtin = builtInSongs.find((song) => song.id === id);
    const published = builtin ?? (await repo.findPublishedSong(id));
    if (!published) return c.json({ error: "Song not found" }, 404);
    const song = numericSong(published);
    if (!builtin && song.ensemble) {
      const ids = song.ensemble
        .map((link) => link.song_id)
        .filter((key) => !builtinInstruments.has(key));
      const available = ids.length ? await repo.publishedEnsembleIds(ids) : [];
      song.ensemble = song.ensemble.filter(({ song_id }) =>
        builtinInstruments.has(song_id)
          ? builtinInstruments.get(song_id) !== "music_tiles"
          : available.includes(song_id),
      );
      if (!song.ensemble.length) delete song.ensemble;
    }
    // 署名使用 author / author_url，跨站导入无需站内账号标识。
    const { owner_user_id, owner_username, ...score } = song as Song & {
      owner_user_id?: string;
      owner_username?: string;
    };
    const body = JSON.stringify(score);
    const response = new Response(body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, must-revalidate",
        Expires: new Date(Date.parse(now()) + EDGE_CACHE_TTL_MS).toUTCString(),
        ETag: `"${(await sha256Hex(body)).slice(0, 16)}"`,
        "X-Cache": "MISS",
      },
    });
    if (cache) await runBackground(c, cache.put(key, response.clone()));
    return conditionalResponse(c, response);
  });

  app.use("/api/*", async (c, next) => {
    const origin = c.req.header("Origin");
    if (
      origin &&
      origin !== new URL(c.req.url).origin &&
      !c.env.CORS_ORIGINS?.split(",").some((entry) => entry.trim() === origin)
    ) {
      return c.json({ error: messages.origin[requestLanguage(c)] }, 403);
    }
    await next();
  });
  app.use(
    "/api/*",
    cors({
      origin: (origin) => origin,
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "If-None-Match", "X-Client-Platform", "X-Client-Version"],
      exposeHeaders: ["ETag", "X-Cache", "Expires"],
      credentials: true,
      maxAge: 86_400,
    }),
  );

  app.get("/api/v1/health", (c) => c.json({ ok: true }));

  app.get("/api/v1/support", async (c) => {
    const { SUPPORT_CACHE: kv, AFDIAN_USER_ID: userId, AFDIAN_API_TOKEN: token } = c.env;
    if (!kv || !userId || !token) return c.json({ count: null }, 200, { "Cache-Control": "public, max-age=300" });

    const key = `afdian:${userId}`;
    const current = Date.parse(now());
    const cached = await kv.get<{ count: number; updatedAt: number }>(key, "json");
    const refresh = async () => {
      const count = await fetchSponsorCount(userId, token, Math.floor(current / 1000), fetchImpl);
      await kv.put(key, JSON.stringify({ count, updatedAt: current }));
      return count;
    };

    if (cached && current - cached.updatedAt >= 6 * 60 * 60 * 1000) {
      await runBackground(c, refresh());
      return c.json({ count: cached.count }, 200, { "Cache-Control": "no-store" });
    }
    const count = cached ? cached.count : await refresh().catch(() => null);
    if (count === null) return c.body(null, 502);
    return c.json({ count }, 200, { "Cache-Control": "public, max-age=300" });
  });

  // --- 公开曲库读接口：v1 仅下发竖笛兼容旧版客户端，v2 竖笛和吉他，v3 包含地砖 ---

  async function handlePublicSongsList(
    c: Context<{ Bindings: Env }>,
    version: SongsFeedVersion,
  ): Promise<Response> {
    const current = now();
    await runBackground(c, recordSongsFeedVisit(c, version, current));
    if (version !== "builtin-v2" && version !== "builtin-v3") {
      const kv = c.env.SONGS_CACHE;
      const { value, metadata } = await kv.getWithMetadata<{ etag: string }>(version, {
        type: "stream",
        cacheTtl: 30,
      });
      let feed: { body: ReadableStream | string; etag: string };
      if (value === null) {
        // 冷启动时直接返回本次结果，请求不等待 KV 回填。
        const feeds = await buildSongsFeed(new CommunityRepository(c.env.DB), builtInSongs, current);
        await runBackground(c, saveSongsFeed(kv, feeds));
        feed = feeds[version];
      } else {
        feed = { body: value, etag: metadata!.etag };
      }
      const response = new Response(feed.body, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "private, must-revalidate",
          Expires: new Date(Date.parse(current) + 60_000).toUTCString(),
          ETag: feed.etag,
          "X-Cache": value === null ? "MISS" : "HIT",
        },
      });
      return conditionalResponse(c, response);
    }
    const cache = resolveCache();
    const cacheKey = new URL(c.req.path, c.req.url).href;

    const cached = await cache?.match(cacheKey);
    let response: Response;
    if (cached) {
      response = new Response(cached.body, cached);
      response.headers.set("X-Cache", "HIT");
    } else {
      const songs =
        version === "builtin-v3"
          ? builtInSongs.map(numericSong)
          : builtInSongs.filter((song) => song.instrument !== "music_tiles").map(legacySong);
      const generatedAt = current;
      const picks = version === "builtin-v3" && ensemblePicks.length ? ensemblePicks : undefined;
      // 推荐组合变动也需要刷新客户端缓存，生成时间不参与哈希。
      const etag = `"${(await sha256Hex(JSON.stringify(picks ? [songs, picks] : songs))).slice(0, 16)}"`;
      response = Response.json(
        { songs, ensemble_picks: picks, generated_at: generatedAt },
        {
          headers: {
            "Cache-Control": "public, must-revalidate",
            Expires: new Date(Date.parse(generatedAt) + EDGE_CACHE_TTL_MS).toUTCString(),
            ETag: etag,
            "X-Cache": "MISS",
          },
        },
      );
      if (cache !== null) await runBackground(c, cache.put(cacheKey, response.clone()));
    }
    return conditionalResponse(c, response);
  }

  app.get("/api/v1/songs", (c) => handlePublicSongsList(c, "v1"));
  app.get("/api/v3/songs", (c) => handlePublicSongsList(c, "v3"));
  app.get("/api/v3/builtin-songs", (c) => handlePublicSongsList(c, "builtin-v3"));
  app.get("/api/v2/songs", (c) => handlePublicSongsList(c, "v2"));
  // 客户端内置曲库专用读接口：走 Worker 边缘缓存并搭便车记录多端埋点统计（0 D1 读取）。
  app.get("/api/v2/builtin-songs", (c) => handlePublicSongsList(c, "builtin-v2"));

  // --- 创作者与管理员统一登录认证 ---

  app.post("/api/v1/auth/register", async (c) => {
    const body = await parseJsonBody<RegisterRequest>(c);
    if (body === null) {
      return c.json({ error: messages.body[requestLanguage(c)] }, 400);
    }

    const turnstile = await verifyTurnstileToken(
      c.env.TURNSTILE_SECRET_KEY,
      body.turnstile_token,
      c.req.header("CF-Connecting-IP") ?? null,
      fetchImpl,
    );
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error[requestLanguage(c)] }, 400);
    }

    let username: string;
    let password: string;
    let email: string | null;
    try {
      username = validateUsername(body.username);
      password = validatePassword(body.password);
      email = normalizeOptionalEmail(body.email);
    } catch (error) {
      return c.json({ error: errorMessage(error as Error, requestLanguage(c)) }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const [existingByName, existingByEmail] = await Promise.all([
      repo.findUserByUsername(username),
      email === null ? null : repo.findUserByEmail(email),
    ]);
    if (existingByName !== null) {
      return c.json({ error: messages.username[requestLanguage(c)] }, 409);
    }
    if (existingByEmail !== null) {
      return c.json({ error: messages.email[requestLanguage(c)] }, 409);
    }

    const passwordHash = await hashPassword(password);
    const user = await repo.createUser({
      username,
      passwordHash,
      email,
      now: now(),
    });
    await issueSessionCookie(c, repo, user.id);

    c.header("Cache-Control", "no-store");
    return c.json({ user }, 201);
  });

  app.post("/api/v1/auth/login", async (c) => {
    const body = await parseJsonBody<LoginRequest>(c);
    if (body === null) {
      return c.json({ error: messages.body[requestLanguage(c)] }, 400);
    }

    const turnstile = await verifyTurnstileToken(
      c.env.TURNSTILE_SECRET_KEY,
      body.turnstile_token,
      c.req.header("CF-Connecting-IP") ?? null,
      fetchImpl,
    );
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error[requestLanguage(c)] }, 400);
    }

    const identifier = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (identifier === "" || password === "") {
      return c.json({ error: messages.credentials[requestLanguage(c)] }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const userRow = await repo.findUserByLoginIdentifier(identifier);
    const currentIso = now();
    if (userRow === null) {
      return c.json({ error: messages.incorrect[requestLanguage(c)] }, 401);
    }
    if (userRow.locked_until !== null && userRow.locked_until > currentIso) {
      return c.json({ error: messages.locked[requestLanguage(c)] }, 429);
    }
    if (!(await verifyPassword(password, userRow.password_hash))) {
      const locked = await repo.recordFailedLogin({
        userId: userRow.id,
        now: currentIso,
        maxFailures: MAX_LOGIN_FAILURES,
        lockUntil: new Date(Date.parse(currentIso) + LOGIN_LOCK_SECONDS * 1000).toISOString(),
      });
      if (locked) {
        return c.json({ error: messages.locked[requestLanguage(c)] }, 429);
      }
      return c.json({ error: messages.incorrect[requestLanguage(c)] }, 401);
    }

    const user = await repo.resetLoginFailures(userRow.id, currentIso);
    if (user === null) {
      return c.json({ error: messages.locked[requestLanguage(c)] }, 429);
    }
    await issueSessionCookie(c, repo, user.id);
    c.header("Cache-Control", "no-store");
    return c.json({ user });
  });

  app.post("/api/v1/auth/logout", async (c) => {
    const token = getCookie(c, SESSION_COOKIE_NAME)?.trim();
    if (token) {
      const repo = new CommunityRepository(c.env.DB);
      await repo.deleteSession(await sha256Hex(token));
    }
    const secure = isHttpsRequest(c);
    deleteCookie(c, SESSION_COOKIE_NAME, {
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
      secure,
    });
    deleteCookie(c, SESSION_HINT_COOKIE_NAME, {
      path: "/",
      httpOnly: false,
      sameSite: "Lax",
      secure,
    });
    return c.json({ ok: true });
  });

  app.get("/api/v1/auth/me", async (c) => {
    const user = await resolveCurrentUser(c);
    c.header("Cache-Control", "no-store");
    return c.json({ user });
  });

  app.patch("/api/v1/auth/username", async (c) => {
    const auth = await requireAuth(c);
    if ("response" in auth) {
      return auth.response;
    }
    const body = await parseJsonBody<UpdateUsernameRequest>(c);
    if (body === null) {
      return c.json({ error: messages.body[requestLanguage(c)] }, 400);
    }

    let nextUsername: string;
    try {
      nextUsername = validateUsername(body.username);
    } catch (error) {
      return c.json({ error: errorMessage(error as Error, requestLanguage(c)) }, 400);
    }

    if (nextUsername === auth.user.username) {
      c.header("Cache-Control", "no-store");
      return c.json({ user: auth.user });
    }

    const repo = new CommunityRepository(c.env.DB);
    const result = await repo.updateUsername({
      userId: auth.user.id,
      oldUsername: auth.user.username,
      newUsername: nextUsername,
      syncAuthor: body.sync_author !== false,
      now: now(),
    });
    if (!result.ok) {
      return c.json({ error: result.error[requestLanguage(c)] }, result.status);
    }

    await refreshPublishedSongs(c);
    c.header("Cache-Control", "no-store");
    return c.json({ user: result.user });
  });

  // --- 创作者管理（需登录） ---

  app.get("/api/:version{v1|v3}/my/songs", async (c) => {
    const auth = await requireAuth(c);
    if ("response" in auth) {
      return auth.response;
    }
    const repo = new CommunityRepository(c.env.DB);
    const legacy = c.req.param("version") === "v1";
    const format = legacy ? legacySong : numericSong;
    const items = (await repo.listCreatorSongs(auth.user.id)).filter(
      (item) =>
        !legacy ||
        (item.song?.instrument !== "music_tiles" &&
          item.latest_submission?.payload.instrument !== "music_tiles"),
    );
    for (const item of items) {
      if (item.song) item.song = format(item.song);
      if (item.latest_submission)
        item.latest_submission.payload = format(item.latest_submission.payload);
    }
    c.header("Cache-Control", "no-store");
    return c.json({ items });
  });

  async function submitSong(c: Context<{ Bindings: Env }>, songId: string | null) {
    const auth = await requireAuth(c);
    if ("response" in auth) {
      return auth.response;
    }

    const body = await parseJsonBody<SubmitSongRequest>(c);
    if (body === null || typeof body.song !== "object" || body.song === null) {
      return c.json({ error: messages.song[requestLanguage(c)] }, 400);
    }

    const turnstile = await verifyTurnstileToken(
      c.env.TURNSTILE_SECRET_KEY,
      body.turnstile_token,
      c.req.header("CF-Connecting-IP") ?? null,
      fetchImpl,
    );
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error[requestLanguage(c)] }, 400);
    }

    let payload: ReturnType<typeof validateSubmissionSong>;
    try {
      payload = validateSubmissionSong(body.song);
      if (c.req.param("version") === "v1" && payload.instrument === "music_tiles") {
        return c.json({ error: "Music tiles require /api/v3/my/songs" }, 400);
      }
      if (c.req.param("version") === "v1" && payload.ensemble !== undefined) {
        return c.json({ error: "Ensemble links require /api/v3/my/songs" }, 400);
      }
    } catch (error) {
      return c.json({ error: errorMessage(error as Error, requestLanguage(c)) }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    if (payload.ensemble?.length) {
      const ids = payload.ensemble.map((link) => link.song_id);
      const communityIds = ids.filter((id) => !builtinInstruments.has(id));
      if (
        ids.some((id) => id === songId || builtinInstruments.get(id) === "music_tiles") ||
        (communityIds.length &&
          (await repo.publishedEnsembleIds(communityIds)).length !== communityIds.length)
      ) {
        return c.json({ error: messages.ensemble[requestLanguage(c)] }, 400);
      }
    }
    const result = await repo.submitSong({
      songId,
      ownerUserId: auth.user.id,
      payload,
      now: now(),
      maxPending: auth.user.role === "admin" ? null : MAX_PENDING_SUBMISSIONS_PER_USER,
    });
    if (!result.ok) {
      return c.json({ error: result.error[requestLanguage(c)] }, result.status);
    }
    if ("song" in result) {
      await refreshPublishedSongs(c, result.song.id);
      return c.json({ song: result.song });
    }
    const { FEISHU_APP_ID: appId, FEISHU_APP_SECRET: appSecret, FEISHU_CHAT_ID: chatId } = c.env;
    if (
      result.enteredPending &&
      c.env.AI_REVIEW_ENABLED !== "true" &&
      appId &&
      appSecret &&
      chatId
    ) {
      // 跨域开发时使用已通过上方来源校验的前端地址，同域请求直接使用站点地址。
      const siteUrl = c.req.header("Origin") ?? c.req.url;
      await runBackground(
        c,
        notifySubmission({ appId, appSecret, chatId }, result.submission, siteUrl, fetchImpl).catch(
          () => console.error("飞书投稿通知请求失败", result.submission.id),
        ),
      );
    }
    if (c.req.param("version") === "v1") {
      result.submission.payload = legacySong(result.submission.payload);
    }
    return c.json({ submission: result.submission }, songId === null ? 201 : 200);
  }

  app.post("/api/:version{v1|v3}/my/songs", (c) => submitSong(c, null));
  app.put("/api/:version{v1|v3}/my/songs/:id", (c) => submitSong(c, c.req.param("id")));

  app.delete("/api/:version{v1|v3}/my/songs/:id", async (c) => {
    const auth = await requireAuth(c);
    if ("response" in auth) {
      return auth.response;
    }

    const songId = c.req.param("id");
    const repo = new CommunityRepository(c.env.DB);
    const result = await repo.takedownByOwner({
      songId,
      ownerUserId: auth.user.id,
      now: now(),
    });
    if (!result.ok) {
      return c.json({ error: result.error[requestLanguage(c)] }, result.status);
    }

    if (result.unpublished) {
      await refreshPublishedSongs(c, songId);
    }
    return c.json({ deleted: true, song_id: songId, unpublished: result.unpublished });
  });

  app.delete("/api/v3/my/songs/:id/record", async (c) => {
    const auth = await requireAuth(c);
    if ("response" in auth) return auth.response;

    const result = await new CommunityRepository(c.env.DB).removeCreatorSong({
      songId: c.req.param("id"),
      ownerUserId: auth.user.id,
    });
    if (!result.ok) {
      return c.json({ error: result.error[requestLanguage(c)] }, result.status);
    }
    return c.json({ deleted: true });
  });

  app.post("/api/v1/song-reports", async (c) => {
    const auth = await requireAuth(c);
    if ("response" in auth) return auth.response;
    const lang = requestLanguage(c);
    const body = await parseJsonBody<SongReportRequest>(c);
    if (
      !body ||
      typeof body.song_id !== "string" ||
      !body.song_id ||
      !REPORT_REASONS.includes(body.reason) ||
      (body.description !== undefined &&
        (typeof body.description !== "string" || body.description.length > 200))
    ) {
      return c.json({ error: messages.reportInvalid[lang] }, 400);
    }
    const userId = auth.user.id;
    const cache = resolveCache();
    const key = new URL(`/__report-limit/${userId}`, c.req.url).href;
    if (reporting.has(userId)) return c.json({ error: messages.reportBusy[lang] }, 429);
    reporting.add(userId);
    try {
      if (await cache?.match(key)) return c.json({ error: messages.reportBusy[lang] }, 429);
      const builtin = builtInSongs.find((song) => song.id === body.song_id);
      const repo = new CommunityRepository(c.env.DB);
      if (builtin) {
        const {
          FEISHU_APP_ID: appId,
          FEISHU_APP_SECRET: appSecret,
          FEISHU_CHAT_ID: chatId,
        } = c.env;
        if (!appId || !appSecret || !chatId)
          return c.json({ error: messages.reportFailed[lang] }, 503);
        const sent = await notifySongReport(
          { appId, appSecret, chatId },
          builtin,
          { reason: body.reason, description: body.description },
          c.req.header("Origin") ?? c.req.url,
          fetchImpl,
        ).catch(() => false);
        if (!sent) return c.json({ error: messages.reportFailed[lang] }, 503);
        const version = await sha256Hex(JSON.stringify(builtin));
        await repo.addSongReport(
          { id: builtin.id, title: builtin.title, version, owner: null },
          userId,
          body,
          now(),
        );
      } else {
        const song = await repo.findPublishedSong(body.song_id);
        if (!song) return c.json({ error: messages.missing[lang] }, 404);
        await repo.addSongReport(
          { id: song.id, title: song.title, version: song.updated_at, owner: song.owner_user_id },
          userId,
          body,
          now(),
        );
      }
      await cache?.put(
        key,
        new Response("", { headers: { "Cache-Control": "public, max-age=60" } }),
      );
      return c.json({ sent: true });
    } finally {
      reporting.delete(userId);
    }
  });

  app.patch("/api/v1/my/song-reports/:id", async (c) => {
    const auth = await requireAuth(c);
    if ("response" in auth) return auth.response;
    const status = (await parseJsonBody<{ status: string }>(c))?.status;
    const id = Number(c.req.param("id"));
    if (!Number.isSafeInteger(id) || (status !== "read" && status !== "resolved"))
      return c.json({ error: messages.reportStatus[requestLanguage(c)] }, 400);
    const updated = await new CommunityRepository(c.env.DB).updateReport(auth.user.id, id, status);
    if (!updated) return c.json({ error: messages.missing[requestLanguage(c)] }, 404);
    return c.json({ ok: true });
  });

  app.get("/api/v1/admin/song-reports", async (c) => {
    const auth = await requireAdmin(c);
    if ("response" in auth) return auth.response;
    const reports = await new CommunityRepository(c.env.DB).listReports({
      songId: c.req.query("song_id")?.trim() ?? "",
    });
    c.header("Cache-Control", "no-store");
    return c.json({ reports });
  });

  // --- 管理员审核与应急下架（需登录且 role=admin） ---

  app.get("/api/v1/admin/submissions", async (c) => {
    const auth = await requireAdmin(c);
    if ("response" in auth) {
      return auth.response;
    }

    const rawStatus = c.req.query("status") ?? "pending";
    if (!["pending", "approved", "rejected", "all"].includes(rawStatus)) {
      return c.json({ error: messages.status[requestLanguage(c)] }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const submissions = await repo.listSubmissionsForAdmin(
      rawStatus as SubmissionStatus | "all",
      c.req.query("song_id")?.trim(),
    );
    c.header("Cache-Control", "no-store");
    return c.json({ submissions });
  });

  app.post("/api/v1/admin/submissions/:id/review", async (c) => {
    const auth = await requireAdmin(c);
    if ("response" in auth) {
      return auth.response;
    }

    const body = await parseJsonBody<AdminReviewRequest>(c);
    if (body === null || (body.decision !== "approve" && body.decision !== "reject")) {
      return c.json({ error: messages.decision[requestLanguage(c)] }, 400);
    }

    let reviewNote: string | null = null;
    if (body.review_note !== undefined) {
      if (typeof body.review_note !== "string") {
        return c.json({ error: messages.note[requestLanguage(c)] }, 400);
      }
      const trimmed = body.review_note.trim();
      if (trimmed.length > 200) {
        return c.json({ error: messages.noteLimit[requestLanguage(c)] }, 400);
      }
      reviewNote = trimmed === "" ? null : trimmed;
    }

    const repo = new CommunityRepository(c.env.DB);
    const result = await repo.reviewSubmission({
      submissionId: c.req.param("id"),
      decision: body.decision,
      reviewNote,
      now: now(),
    });
    if (!result.ok) {
      return c.json({ error: result.error[requestLanguage(c)] }, result.status);
    }

    if (body.decision === "approve") {
      await refreshPublishedSongs(c, result.submission.song_id);
    }
    return c.json({ submission: result.submission, song: result.song });
  });

  app.post("/api/v1/admin/submissions/approve-batch", async (c) => {
    const auth = await requireAdmin(c);
    if ("response" in auth) {
      return auth.response;
    }

    const body = await parseJsonBody<AdminBatchApproveRequest>(c);
    if (body === null || !Array.isArray(body.submission_ids)) {
      return c.json({ error: messages.batchIds[requestLanguage(c)] }, 400);
    }
    const uniqueIds = [
      ...new Set(
        body.submission_ids
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter((item) => item.length > 0 && item.length <= 64),
      ),
    ];
    if (uniqueIds.length === 0 || uniqueIds.length > 100) {
      return c.json({ error: messages.batchIds[requestLanguage(c)] }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const { approvedIds, skippedIds } = await repo.approveSubmissionsBatch({
      submissionIds: uniqueIds,
      now: now(),
    });
    if (approvedIds.length > 0) {
      await refreshPublishedSongs(c);
    }
    return c.json({ approved_ids: approvedIds, skipped_ids: skippedIds });
  });

  app.post("/api/v1/admin/songs/:id/request-changes", async (c) => {
    const auth = await requireAdmin(c);
    if ("response" in auth) return auth.response;
    const body = await parseJsonBody<RequestChanges>(c);
    const lang = requestLanguage(c);
    if (!body || typeof body.updated_at !== "string" || !body.updated_at)
      return c.json({ error: messages.body[lang] }, 400);
    if (typeof body.review_note !== "string" || !body.review_note.trim())
      return c.json({ error: messages.changesRequired[lang] }, 400);
    const note = body.review_note.trim();
    if (note.length > 200) return c.json({ error: messages.noteLimit[lang] }, 400);
    const repo = new CommunityRepository(c.env.DB);
    const changed = await repo.requestChanges(c.req.param("id"), body.updated_at, note, now());
    if (!changed) return c.json({ error: messages.changed[lang] }, 409);
    await refreshPublishedSongs(c, c.req.param("id"));
    return c.json({ unpublished: true });
  });

  app.delete("/api/v1/admin/songs/:id", async (c) => {
    const auth = await requireAdmin(c);
    if ("response" in auth) {
      return auth.response;
    }

    const songId = c.req.param("id");
    const repo = new CommunityRepository(c.env.DB);
    const deleted = await repo.takedownByAdmin(songId, now());
    if (!deleted) {
      return c.json({ error: messages.missing[requestLanguage(c)] }, 404);
    }

    await refreshPublishedSongs(c, songId);
    return c.json({ deleted: true, song_id: songId });
  });

  app.get("/api/v1/admin/analytics", async (c) => {
    const auth = await requireAdmin(c);
    if ("response" in auth) {
      return auth.response;
    }

    const rawDays = c.req.query("days");
    const parsedDays = rawDays === undefined ? 14 : Number(rawDays);
    const days = Number.isFinite(parsedDays)
      ? Math.min(30, Math.max(1, Math.trunc(parsedDays)))
      : 14;

    try {
      const report = await queryAdminAnalytics(c.env, { days, fetchImpl });
      c.header("Cache-Control", "no-store");
      return c.json(report);
    } catch {
      return c.json({ error: messages.analyticsUnavailable[requestLanguage(c)] }, 502);
    }
  });

  return app;
}
