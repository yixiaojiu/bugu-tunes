import {
  type AdminReviewRequest,
  type AuthUser,
  type LoginRequest,
  normalizeOptionalEmail,
  type RegisterRequest,
  type SubmissionStatus,
  type SubmitSongRequest,
  type UserRole,
  validatePassword,
  validateSubmissionSong,
  validateUsername,
} from "@bugu-tunes/shared";
import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { cors } from "hono/cors";
import { buildSongsListCacheKey, type EdgeCache, getDefaultEdgeCache } from "./cache";
import { generateSessionToken, hashPassword, sha256Hex, verifyPassword } from "./crypto";
import type { Env } from "./env";
import { CommunityRepository } from "./repository";
import { verifyTurnstileToken } from "./turnstile";

/** 公开曲库响应缓存：浏览器 2 分钟，Cloudflare 边缘节点 30 分钟，支持写操作主动失效。 */
const PUBLIC_CACHE_CONTROL = "public, max-age=120, s-maxage=1800, stale-while-revalidate=3600";
const SESSION_COOKIE_NAME = "bugu_session";
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function parseCsvList(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === "") {
    return [];
  }
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

function resolveConfiguredRole(username: string, env: Env): UserRole {
  const admins = new Set(parseCsvList(env.ADMIN_USERNAMES).map((name) => name.toLowerCase()));
  return admins.has(username.toLowerCase()) ? "admin" : "user";
}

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

function toMutableHitResponse(cached: Response): Response {
  const headers = new Headers(cached.headers);
  headers.set("X-Cache", "HIT");
  return new Response(cached.body, {
    status: cached.status,
    statusText: cached.statusText,
    headers,
  });
}

function isHttpsRequest(c: Context<{ Bindings: Env }>): boolean {
  return new URL(c.req.url).protocol === "https:";
}

export interface AppOptions {
  fetchImpl?: typeof fetch;
  now?: () => string;
  /** 注入边缘缓存实现；默认在 Workers/Pages 运行时自动使用 caches.default。 */
  cache?: EdgeCache | null;
}

export function createApp(options: AppOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => new Date().toISOString());
  const resolveCache = () => (options.cache !== undefined ? options.cache : getDefaultEdgeCache());
  const app = new Hono<{ Bindings: Env }>();

  async function purgeSongsListCache(c: Context<{ Bindings: Env }>): Promise<void> {
    const cache = resolveCache();
    if (cache === null) {
      return;
    }
    const origin = new URL(c.req.url).origin;
    await runBackground(c, cache.delete(buildSongsListCacheKey(origin)));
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
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure: isHttpsRequest(c),
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
  }

  async function resolveCurrentUser(c: Context<{ Bindings: Env }>): Promise<AuthUser | null> {
    const token = getCookie(c, SESSION_COOKIE_NAME)?.trim();
    if (!token) {
      return null;
    }
    const repo = new CommunityRepository(c.env.DB);
    const user = await repo.findUserBySessionTokenHash(await sha256Hex(token), now());
    if (user === null) {
      return null;
    }
    const expectedRole = resolveConfiguredRole(user.username, c.env);
    if (user.role !== expectedRole) {
      return repo.updateUserRole(user.id, expectedRole);
    }
    return user;
  }

  async function requireAuth(
    c: Context<{ Bindings: Env }>,
  ): Promise<{ user: AuthUser } | { response: Response }> {
    const user = await resolveCurrentUser(c);
    if (user === null) {
      return { response: c.json({ error: "请先登录账号" }, 401) };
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
      return { response: c.json({ error: "当前账号没有管理员审核权限" }, 403) };
    }
    return auth;
  }

  app.use(
    "/api/*",
    cors({
      origin: (origin, c) => {
        const allowed = parseCsvList(c.env.CORS_ORIGINS);
        if (allowed.length === 0 || allowed.includes("*")) {
          return origin || "";
        }
        return allowed.includes(origin) ? origin : "";
      },
      allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type"],
      credentials: true,
      maxAge: 86_400,
    }),
  );

  app.get("/api/v1/health", (c) => c.json({ ok: true }));

  // --- 唯一公开读接口：返回全部已上架社区曲目（边缘缓存优先，写操作主动失效） ---

  app.get("/api/v1/songs", async (c) => {
    const cache = resolveCache();
    const cacheKey = buildSongsListCacheKey(new URL(c.req.url).origin);

    if (cache !== null) {
      const cached = await cache.match(cacheKey);
      if (cached !== undefined) {
        return toMutableHitResponse(cached);
      }
    }

    const repo = new CommunityRepository(c.env.DB);
    const songs = await repo.listPublishedSongs();
    const body = JSON.stringify({ songs, generated_at: now() });
    const response = new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": PUBLIC_CACHE_CONTROL,
        "X-Cache": "MISS",
      },
    });

    if (cache !== null) {
      await runBackground(c, cache.put(cacheKey, response.clone()));
    }
    return response;
  });

  // --- 创作者与管理员统一登录认证 ---

  app.post("/api/v1/auth/register", async (c) => {
    const body = await parseJsonBody<RegisterRequest>(c);
    if (body === null) {
      return c.json({ error: "请求体格式不正确" }, 400);
    }

    const turnstile = await verifyTurnstileToken(
      c.env.TURNSTILE_SECRET_KEY,
      body.turnstile_token,
      c.req.header("CF-Connecting-IP") ?? null,
      fetchImpl,
    );
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error }, 400);
    }

    let username: string;
    let password: string;
    let email: string | null;
    try {
      username = validateUsername(body.username);
      password = validatePassword(body.password);
      email = normalizeOptionalEmail(body.email);
    } catch (error) {
      return c.json({ error: (error as Error).message }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const existing = await repo.findUserByUsername(username);
    if (existing !== null) {
      return c.json({ error: "该用户名已被注册，请换一个或直接登录" }, 409);
    }

    const passwordHash = await hashPassword(password);
    const role = resolveConfiguredRole(username, c.env);
    const user = await repo.createUser({
      username,
      passwordHash,
      role,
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
      return c.json({ error: "请求体格式不正确" }, 400);
    }

    const turnstile = await verifyTurnstileToken(
      c.env.TURNSTILE_SECRET_KEY,
      body.turnstile_token,
      c.req.header("CF-Connecting-IP") ?? null,
      fetchImpl,
    );
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error }, 400);
    }

    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (username === "" || password === "") {
      return c.json({ error: "请输入用户名和密码" }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const userRow = await repo.findUserByUsername(username);
    if (userRow === null || !(await verifyPassword(password, userRow.password_hash))) {
      return c.json({ error: "用户名或密码不正确" }, 401);
    }

    const expectedRole = resolveConfiguredRole(userRow.username, c.env);
    const user =
      userRow.role !== expectedRole
        ? await repo.updateUserRole(userRow.id, expectedRole)
        : {
            id: userRow.id,
            username: userRow.username,
            role: userRow.role,
            created_at: userRow.created_at,
          };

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
    deleteCookie(c, SESSION_COOKIE_NAME, {
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
      secure: isHttpsRequest(c),
    });
    return c.json({ ok: true });
  });

  app.get("/api/v1/auth/me", async (c) => {
    const user = await resolveCurrentUser(c);
    c.header("Cache-Control", "no-store");
    return c.json({ user });
  });

  // --- 创作者管理（需登录） ---

  app.get("/api/v1/my/songs", async (c) => {
    const auth = await requireAuth(c);
    if ("response" in auth) {
      return auth.response;
    }
    const repo = new CommunityRepository(c.env.DB);
    const items = await repo.listCreatorSongs(auth.user.id);
    c.header("Cache-Control", "no-store");
    return c.json({ items });
  });

  app.post("/api/v1/my/songs", async (c) => {
    const auth = await requireAuth(c);
    if ("response" in auth) {
      return auth.response;
    }

    const body = await parseJsonBody<SubmitSongRequest>(c);
    if (body === null || typeof body.song !== "object" || body.song === null) {
      return c.json({ error: "请求体格式不正确，需要包含 song 对象" }, 400);
    }

    const turnstile = await verifyTurnstileToken(
      c.env.TURNSTILE_SECRET_KEY,
      body.turnstile_token,
      c.req.header("CF-Connecting-IP") ?? null,
      fetchImpl,
    );
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error }, 400);
    }

    let payload: ReturnType<typeof validateSubmissionSong>;
    try {
      payload = validateSubmissionSong(body.song);
    } catch (error) {
      return c.json({ error: (error as Error).message }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const submission = await repo.createSubmission({
      ownerUserId: auth.user.id,
      payload,
      now: now(),
    });
    return c.json({ submission }, 201);
  });

  app.put("/api/v1/my/songs/:id", async (c) => {
    const auth = await requireAuth(c);
    if ("response" in auth) {
      return auth.response;
    }

    const body = await parseJsonBody<SubmitSongRequest>(c);
    if (body === null || typeof body.song !== "object" || body.song === null) {
      return c.json({ error: "请求体格式不正确，需要包含 song 对象" }, 400);
    }

    const turnstile = await verifyTurnstileToken(
      c.env.TURNSTILE_SECRET_KEY,
      body.turnstile_token,
      c.req.header("CF-Connecting-IP") ?? null,
      fetchImpl,
    );
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error }, 400);
    }

    let payload: ReturnType<typeof validateSubmissionSong>;
    try {
      payload = validateSubmissionSong(body.song);
    } catch (error) {
      return c.json({ error: (error as Error).message }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const result = await repo.submitRevision({
      songId: c.req.param("id"),
      ownerUserId: auth.user.id,
      payload,
      now: now(),
    });
    if (!result.ok) {
      return c.json({ error: result.error }, result.status as 403 | 404 | 409);
    }
    return c.json({ submission: result.submission });
  });

  app.delete("/api/v1/my/songs/:id", async (c) => {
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
      return c.json({ error: result.error }, result.status as 403 | 404);
    }

    await purgeSongsListCache(c);
    return c.json({ deleted: true, song_id: songId });
  });

  // --- 管理员审核与应急下架（需登录且 role=admin） ---

  app.get("/api/v1/admin/submissions", async (c) => {
    const auth = await requireAdmin(c);
    if ("response" in auth) {
      return auth.response;
    }

    const rawStatus = c.req.query("status") ?? "pending";
    if (!["pending", "approved", "rejected", "all"].includes(rawStatus)) {
      return c.json({ error: "status 参数仅支持 pending / approved / rejected / all" }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const submissions = await repo.listSubmissionsForAdmin(rawStatus as SubmissionStatus | "all");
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
      return c.json({ error: "decision 必填，仅支持 approve 或 reject" }, 400);
    }

    let reviewNote: string | null = null;
    if (body.review_note !== undefined) {
      if (typeof body.review_note !== "string") {
        return c.json({ error: "review_note 需要是字符串" }, 400);
      }
      const trimmed = body.review_note.trim();
      if (trimmed.length > 200) {
        return c.json({ error: "review_note 不能超过 200 个字符" }, 400);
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
      return c.json({ error: result.error }, result.status as 404 | 409);
    }

    if (body.decision === "approve") {
      await purgeSongsListCache(c);
    }
    return c.json({ submission: result.submission, song: result.song });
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
      return c.json({ error: "谱面不存在或已下架" }, 404);
    }

    await purgeSongsListCache(c);
    return c.json({ deleted: true, song_id: songId });
  });

  return app;
}
