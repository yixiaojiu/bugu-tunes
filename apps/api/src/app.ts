import {
  type AdminReviewRequest,
  type CreateSubmissionRequest,
  normalizeOptionalEmail,
  type OwnerCredential,
  type SubmissionStatus,
  type UpdateSongRequest,
  validateSubmissionSong,
} from "@bugu-tunes/shared";
import { type Context, Hono } from "hono";
import { cors } from "hono/cors";
import {
  buildSongDetailCacheKey,
  buildSongsListCacheKey,
  type EdgeCache,
  getDefaultEdgeCache,
} from "./cache";
import { generateEditToken, sha256Hex, timingSafeEqual } from "./crypto";
import type { Env } from "./env";
import { CommunityRepository } from "./repository";
import { verifyTurnstileToken } from "./turnstile";

/** 公开曲库响应缓存：浏览器 2 分钟，Cloudflare 边缘节点 30 分钟，支持写操作主动失效。 */
const PUBLIC_CACHE_CONTROL = "public, max-age=120, s-maxage=1800, stale-while-revalidate=3600";
const MAX_LOOKUP_BATCH = 50;

function parseAllowedOrigins(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === "") {
    return [];
  }
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

function requireAdminAuth(c: Context<{ Bindings: Env }>): Response | null {
  const configuredSecret = c.env.ADMIN_SECRET?.trim();
  if (!configuredSecret) {
    return c.json({ error: "服务端未配置 ADMIN_SECRET，暂不可使用审核接口" }, 503);
  }
  const header = c.req.header("Authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match || !timingSafeEqual(match[1].trim(), configuredSecret)) {
    return c.json({ error: "管理员口令不正确" }, 401);
  }
  return null;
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
    // 非 Workers 运行时（如本地 Vitest）没有 executionCtx，直接等待完成以便单测确定性断言。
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

  async function purgeSongCaches(c: Context<{ Bindings: Env }>, songId: string): Promise<void> {
    const cache = resolveCache();
    if (cache === null) {
      return;
    }
    const origin = new URL(c.req.url).origin;
    await runBackground(
      c,
      Promise.allSettled([
        cache.delete(buildSongsListCacheKey(origin)),
        cache.delete(buildSongDetailCacheKey(origin, songId)),
      ]),
    );
  }

  app.use(
    "/api/*",
    cors({
      origin: (origin, c) => {
        const allowed = parseAllowedOrigins(c.env.CORS_ORIGINS);
        if (allowed.length === 0 || allowed.includes("*")) {
          return origin || "*";
        }
        return allowed.includes(origin) ? origin : "";
      },
      allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-Edit-Token"],
      maxAge: 86_400,
    }),
  );

  app.get("/api/v1/health", (c) => c.json({ ok: true }));

  // --- 公开曲库读取（边缘缓存优先，未命中才查 D1，写操作主动失效） ---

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

  app.get("/api/v1/songs/:id", async (c) => {
    const songId = c.req.param("id");
    const cache = resolveCache();
    const cacheKey = buildSongDetailCacheKey(new URL(c.req.url).origin, songId);

    if (cache !== null) {
      const cached = await cache.match(cacheKey);
      if (cached !== undefined) {
        return toMutableHitResponse(cached);
      }
    }

    const repo = new CommunityRepository(c.env.DB);
    const song = await repo.findPublishedSong(songId);
    if (song === null) {
      return c.json({ error: "谱面不存在或已下架" }, 404);
    }

    const body = JSON.stringify({ song });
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

  // --- 玩家自助投稿、状态查询、修订与下架 ---

  app.post("/api/v1/submissions", async (c) => {
    const body = await parseJsonBody<CreateSubmissionRequest>(c);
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
    let authorEmail: string | null;
    try {
      payload = validateSubmissionSong(body.song);
      authorEmail = normalizeOptionalEmail(body.author_email);
    } catch (error) {
      return c.json({ error: (error as Error).message }, 400);
    }

    const editToken = generateEditToken();
    const editTokenHash = await sha256Hex(editToken);
    const repo = new CommunityRepository(c.env.DB);
    const submission = await repo.createSubmission({
      payload,
      editTokenHash,
      authorEmail,
      now: now(),
    });

    return c.json({ submission, edit_token: editToken }, 201);
  });

  app.get("/api/v1/owner/songs/:id", async (c) => {
    const songId = c.req.param("id");
    const editToken = c.req.header("X-Edit-Token")?.trim() ?? "";
    if (editToken === "") {
      return c.json({ error: "缺少编辑口令" }, 401);
    }

    const repo = new CommunityRepository(c.env.DB);
    const status = await repo.verifyOwnerAndGetStatus(songId, await sha256Hex(editToken));
    if (status === null) {
      return c.json({ error: "编辑口令不正确或谱面不存在" }, 403);
    }

    c.header("Cache-Control", "no-store");
    return c.json(status);
  });

  app.post("/api/v1/owner/lookup", async (c) => {
    const body = await parseJsonBody<{ credentials?: OwnerCredential[] }>(c);
    if (body === null || !Array.isArray(body.credentials)) {
      return c.json({ error: "请求体需要包含 credentials 数组" }, 400);
    }
    if (body.credentials.length > MAX_LOOKUP_BATCH) {
      return c.json({ error: `单次最多查询 ${MAX_LOOKUP_BATCH} 条记录` }, 400);
    }

    const repo = new CommunityRepository(c.env.DB);
    const items = [];
    for (const credential of body.credentials) {
      if (
        typeof credential?.song_id !== "string" ||
        typeof credential?.edit_token !== "string" ||
        credential.song_id.trim() === "" ||
        credential.edit_token.trim() === ""
      ) {
        continue;
      }
      const status = await repo.verifyOwnerAndGetStatus(
        credential.song_id.trim(),
        await sha256Hex(credential.edit_token.trim()),
      );
      if (status !== null) {
        items.push(status);
      }
    }

    c.header("Cache-Control", "no-store");
    return c.json({ items });
  });

  app.put("/api/v1/songs/:id", async (c) => {
    const songId = c.req.param("id");
    const editToken = c.req.header("X-Edit-Token")?.trim() ?? "";
    if (editToken === "") {
      return c.json({ error: "缺少编辑口令" }, 401);
    }

    const body = await parseJsonBody<UpdateSongRequest>(c);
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
      songId,
      payload,
      editTokenHash: await sha256Hex(editToken),
      now: now(),
    });
    if (!result.ok) {
      return c.json({ error: result.error }, result.status as 403 | 404 | 409);
    }

    return c.json({ submission: result.submission });
  });

  app.delete("/api/v1/songs/:id", async (c) => {
    const songId = c.req.param("id");
    const editToken = c.req.header("X-Edit-Token")?.trim() ?? "";
    if (editToken === "") {
      return c.json({ error: "缺少编辑口令" }, 401);
    }

    const repo = new CommunityRepository(c.env.DB);
    const result = await repo.takedownByOwner({
      songId,
      editTokenHash: await sha256Hex(editToken),
      now: now(),
    });
    if (!result.ok) {
      return c.json({ error: result.error }, result.status as 403 | 404);
    }

    await purgeSongCaches(c, songId);
    return c.json({ deleted: true, song_id: songId });
  });

  // --- 管理员审核与应急下架 ---

  app.get("/api/v1/admin/submissions", async (c) => {
    const authError = requireAdminAuth(c);
    if (authError !== null) {
      return authError;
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
    const authError = requireAdminAuth(c);
    if (authError !== null) {
      return authError;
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
      await purgeSongCaches(c, result.submission.song_id);
    }
    return c.json({ submission: result.submission, song: result.song });
  });

  app.delete("/api/v1/admin/songs/:id", async (c) => {
    const authError = requireAdminAuth(c);
    if (authError !== null) {
      return authError;
    }

    const songId = c.req.param("id");
    const repo = new CommunityRepository(c.env.DB);
    const deleted = await repo.takedownByAdmin(songId, now());
    if (!deleted) {
      return c.json({ error: "谱面不存在或已下架" }, 404);
    }

    await purgeSongCaches(c, songId);
    return c.json({ deleted: true, song_id: songId });
  });

  return app;
}
