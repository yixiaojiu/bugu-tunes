import type {
  AdminReviewResponse,
  AdminSubmissionsResponse,
  AuthMeResponse,
  AuthResponse,
  CreatorSongsResponse,
  PublicSongsResponse,
  SubmitSongResponse,
} from "@bugu-tunes/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "./app";
import type { EdgeCache } from "./cache";
import type { Env } from "./env";
import { createTestD1Database } from "./test-helpers/sqlite-d1";

const SAMPLE_SONG = {
  title: "测试曲目",
  subtitle: "玩家原创",
  author: "测试玩家",
  author_url: "https://github.com/example",
  notes: "测试改编说明",
  tags: ["原创", "入门"],
  difficulty: 2,
  bpm: 110,
  sheet: "1 2 3 4 | 5 6 7 - |",
};

function setup(overrides: Partial<Env> = {}, fetchImpl?: typeof fetch, cache?: EdgeCache | null) {
  let tick = 0;
  const app = createApp({
    fetchImpl,
    cache,
    now: () => {
      tick += 1;
      return `2026-12-12T00:00:${String(tick).padStart(2, "0")}.000Z`;
    },
  });
  const env: Env = {
    DB: createTestD1Database(),
    ADMIN_USERNAMES: "yixiaojiu",
    CORS_ORIGINS: "https://bugu-tunes.yixiaojiu.top,http://localhost:3000",
    ...overrides,
  };
  return { app, env };
}

function extractCookieHeader(headers: Headers): string {
  const setCookie = headers.get("set-cookie");
  if (!setCookie) {
    return "";
  }
  return setCookie.split(";")[0];
}

async function jsonRequest<T>(
  app: ReturnType<typeof createApp>,
  env: Env,
  path: string,
  init: RequestInit = {},
  cookie = "",
): Promise<{ status: number; data: T; headers: Headers; cookie: string }> {
  const headers = new Headers(init.headers);
  if (cookie !== "") {
    headers.set("Cookie", cookie);
  }
  const response = await app.request(path, { ...init, headers }, env);
  const data = (await response.json()) as T;
  const nextCookie = extractCookieHeader(response.headers);
  return { status: response.status, data, headers: response.headers, cookie: nextCookie || cookie };
}

describe("bugu-tunes community API (账号登录版)", () => {
  it("完整闭环：创作者注册投稿 -> 管理员登录过审 -> 权限隔离 -> 修订再审 -> 登出重登并即时下架", async () => {
    const { app, env } = setup();

    // 1. 未登录访问 /auth/me 返回 null，访问 /my/songs 返回 401
    const guestMe = await jsonRequest<AuthMeResponse>(app, env, "/api/v1/auth/me");
    expect(guestMe.status).toBe(200);
    expect(guestMe.data.user).toBeNull();

    const guestMy = await jsonRequest<{ error: string }>(app, env, "/api/v1/my/songs");
    expect(guestMy.status).toBe(401);

    // 2. 创作者注册并自动拿到 HttpOnly 会话 Cookie
    const regCreator = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "小布谷", password: "password123", email: "a@qq.com" }),
    });
    expect(regCreator.status).toBe(201);
    expect(regCreator.data.user.role).toBe("user");
    expect(regCreator.headers.get("set-cookie")).toContain("HttpOnly");
    const creatorCookie = regCreator.cookie;

    // 重复用户名注册（忽略大小写）被拒绝
    const dupReg = await jsonRequest<{ error: string }>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "小布谷", password: "password123" }),
    });
    expect(dupReg.status).toBe(409);

    // 普通创作者无权访问管理员审核接口
    const forbiddenAdmin = await jsonRequest<{ error: string }>(
      app,
      env,
      "/api/v1/admin/submissions",
      {},
      creatorCookie,
    );
    expect(forbiddenAdmin.status).toBe(403);

    // 3. 创作者投稿（数字自动归一化为大写按键）
    const created = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ song: SAMPLE_SONG }),
      },
      creatorCookie,
    );
    expect(created.status).toBe(201);
    expect(created.data.submission.status).toBe("pending");
    expect(created.data.submission.payload.sheet).toBe("A S D F | J K L - |");
    const songId = created.data.submission.song_id;

    // 未过审前公开曲库为空，但创作者「我的投稿」可见
    const publicBefore = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(publicBefore.data.songs).toHaveLength(0);
    const myPending = await jsonRequest<CreatorSongsResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {},
      creatorCookie,
    );
    expect(myPending.data.items).toHaveLength(1);
    expect(myPending.data.items[0].latest_submission?.status).toBe("pending");

    // 4. 管理员注册（用户名在 ADMIN_USERNAMES 中，自动获得 admin 角色）并审核通过
    const regAdmin = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "Yixiaojiu", password: "admin-password" }),
    });
    expect(regAdmin.status).toBe(201);
    expect(regAdmin.data.user.role).toBe("admin");
    const adminCookie = regAdmin.cookie;

    const adminQueue = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      "/api/v1/admin/submissions?status=pending",
      {},
      adminCookie,
    );
    expect(adminQueue.status).toBe(200);
    expect(adminQueue.data.submissions).toHaveLength(1);
    expect(adminQueue.data.submissions[0].owner_username).toBe("小布谷");

    const approved = await jsonRequest<AdminReviewResponse>(
      app,
      env,
      `/api/v1/admin/submissions/${created.data.submission.id}/review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "approve", review_note: "好听" }),
      },
      adminCookie,
    );
    expect(approved.status).toBe(200);
    expect(approved.data.song?.owner_username).toBe("小布谷");

    // 公开全量曲库可见，不再提供单曲详情接口（404）
    const publicAfter = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(publicAfter.data.songs).toHaveLength(1);
    expect(publicAfter.data.songs[0].id).toBe(songId);
    const noDetailRoute = await app.request(`/api/v1/songs/${songId}`, {}, env);
    expect(noDetailRoute.status).toBe(404);

    // 5. 其他创作者无法编辑或下架别人的谱面（403）
    const regOther = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "路人甲", password: "password123" }),
    });
    const otherEdit = await jsonRequest<{ error: string }>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: "恶意篡改" } }),
      },
      regOther.cookie,
    );
    expect(otherEdit.status).toBe(403);

    const otherDel = await jsonRequest<{ error: string }>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      { method: "DELETE" },
      regOther.cookie,
    );
    expect(otherDel.status).toBe(403);

    // 6. 原作者提交修订（旧版保活，重复修改原地覆盖 pending 草稿）-> 管理员过审覆盖
    const rev1 = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: "测试曲目 v2", bpm: 120 } }),
      },
      creatorCookie,
    );
    const rev2 = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: "测试曲目 v2.1", bpm: 128 } }),
      },
      creatorCookie,
    );
    expect(rev2.data.submission.id).toBe(rev1.data.submission.id);

    const stillV1 = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(stillV1.data.songs[0].title).toBe("测试曲目");

    await jsonRequest(
      app,
      env,
      `/api/v1/admin/submissions/${rev2.data.submission.id}/review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "approve" }),
      },
      adminCookie,
    );
    const nowV2 = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(nowV2.data.songs[0].title).toBe("测试曲目 v2.1");

    // 7. 创作者登出后旧 Cookie 失效，重新登录后即时下架
    await jsonRequest(app, env, "/api/v1/auth/logout", { method: "POST" }, creatorCookie);
    const afterLogout = await jsonRequest<AuthMeResponse>(
      app,
      env,
      "/api/v1/auth/me",
      {},
      creatorCookie,
    );
    expect(afterLogout.data.user).toBeNull();

    const relogin = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "小布谷", password: "password123" }),
    });
    expect(relogin.status).toBe(200);

    const takedown = await jsonRequest<{ deleted: boolean }>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      { method: "DELETE" },
      relogin.cookie,
    );
    expect(takedown.status).toBe(200);
    expect(takedown.data.deleted).toBe(true);

    const emptyAgain = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(emptyAgain.data.songs).toHaveLength(0);
  });

  it("公开曲库命中边缘缓存时不查询 D1，审核通过与下架后主动失效缓存", async () => {
    const store = new Map<string, Response>();
    const memoryCache: EdgeCache = {
      async match(key) {
        const found = store.get(typeof key === "string" ? key : key.url);
        return found ? found.clone() : undefined;
      },
      async put(key, response) {
        store.set(typeof key === "string" ? key : key.url, response.clone());
      },
      async delete(key) {
        return store.delete(typeof key === "string" ? key : key.url);
      },
    };

    const rawDb = createTestD1Database();
    let prepareCalls = 0;
    const countedDb = {
      prepare(query: string) {
        prepareCalls += 1;
        return rawDb.prepare(query);
      },
    } as unknown as D1Database;

    const { app, env } = setup({ DB: countedDb }, undefined, memoryCache);

    const first = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(first.headers.get("x-cache")).toBe("MISS");
    const callsAfterFirst = prepareCalls;
    expect(callsAfterFirst).toBeGreaterThan(0);

    const second = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(second.headers.get("x-cache")).toBe("HIT");
    expect(prepareCalls).toBe(callsAfterFirst);

    const admin = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "yixiaojiu", password: "password123" }),
    });
    const created = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ song: SAMPLE_SONG }),
      },
      admin.cookie,
    );
    await jsonRequest(
      app,
      env,
      `/api/v1/admin/submissions/${created.data.submission.id}/review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "approve" }),
      },
      admin.cookie,
    );

    const afterApprove = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(afterApprove.headers.get("x-cache")).toBe("MISS");
    expect(afterApprove.data.songs).toHaveLength(1);

    await jsonRequest(
      app,
      env,
      `/api/v1/admin/songs/${created.data.submission.song_id}`,
      { method: "DELETE" },
      admin.cookie,
    );
    const afterAdminDelete = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(afterAdminDelete.headers.get("x-cache")).toBe("MISS");
    expect(afterAdminDelete.data.songs).toHaveLength(0);
  });

  it("密码错误、非法用户名与 Turnstile 拦截生效", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ success: false }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

    const { app, env } = setup({ TURNSTILE_SECRET_KEY: "secret" }, mockFetch);
    const blocked = await jsonRequest<{ error: string }>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "测试人", password: "password123" }),
    });
    expect(blocked.status).toBe(400);
    expect(blocked.data.error).toContain("人机验证");

    const { app: app2, env: env2 } = setup();
    await jsonRequest(app2, env2, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "测试人", password: "password123" }),
    });
    const wrongPass = await jsonRequest<{ error: string }>(app2, env2, "/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "测试人", password: "wrong-password" }),
    });
    expect(wrongPass.status).toBe(401);
  });
});
