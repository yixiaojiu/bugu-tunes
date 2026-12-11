import type {
  AdminReviewResponse,
  AdminSubmissionsResponse,
  CreateSubmissionResponse,
  OwnerLookupResponse,
  OwnerSongStatus,
  PublicSongDetailResponse,
  PublicSongsResponse,
  UpdateSongResponse,
} from "@bugu-tunes/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "./app";
import type { EdgeCache } from "./cache";
import type { Env } from "./env";
import { createTestD1Database } from "./test-helpers/sqlite-d1";

const ADMIN_SECRET = "test-admin-secret";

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
      return `2026-12-10T16:00:${String(tick).padStart(2, "0")}.000Z`;
    },
  });
  const env: Env = {
    DB: createTestD1Database(),
    ADMIN_SECRET,
    CORS_ORIGINS: "https://bugu-tunes.yixiaojiu.top,http://localhost:3000",
    ...overrides,
  };
  return { app, env };
}

async function jsonRequest<T>(
  app: ReturnType<typeof createApp>,
  env: Env,
  path: string,
  init: RequestInit = {},
): Promise<{ status: number; data: T; headers: Headers }> {
  const response = await app.request(path, init, env);
  const data = (await response.json()) as T;
  return { status: response.status, data, headers: response.headers };
}

describe("bugu-tunes community API", () => {
  it("完整闭环：投稿 -> 审核上线 -> 修订再审（旧版保活） -> 过审覆盖 -> 作者即时下架", async () => {
    const { app, env } = setup();

    // 1. 初始公开曲库为空
    const emptyList = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(emptyList.status).toBe(200);
    expect(emptyList.data.songs).toEqual([]);
    expect(emptyList.headers.get("cache-control")).toContain("s-maxage=1800");

    // 2. 玩家投稿（自动将 1-7 归一化为 A-L，返回 edit_token，但不泄露到公开曲库）
    const created = await jsonRequest<CreateSubmissionResponse>(app, env, "/api/v1/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ song: SAMPLE_SONG, author_email: "Player@Example.com" }),
    });
    expect(created.status).toBe(201);
    expect(created.data.edit_token).toMatch(/^bg_/);
    expect(created.data.submission.status).toBe("pending");
    expect(created.data.submission.action).toBe("create");
    expect(created.data.submission.payload.sheet).toBe("A S D F | J K L - |");

    const songId = created.data.submission.song_id;
    const editToken = created.data.edit_token;

    // 未审核通过前，公开曲库查不到
    const beforeApprove = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(beforeApprove.data.songs).toHaveLength(0);

    // 3. 作者凭 edit_token 可查到待审状态；错误口令被拒绝
    const ownerBad = await jsonRequest<{ error: string }>(
      app,
      env,
      `/api/v1/owner/songs/${songId}`,
      {
        headers: { "X-Edit-Token": "bg_wrong_token" },
      },
    );
    expect(ownerBad.status).toBe(403);

    const ownerPending = await jsonRequest<OwnerSongStatus>(
      app,
      env,
      `/api/v1/owner/songs/${songId}`,
      { headers: { "X-Edit-Token": editToken } },
    );
    expect(ownerPending.status).toBe(200);
    expect(ownerPending.data.song).toBeNull();
    expect(ownerPending.data.latest_submission?.status).toBe("pending");

    // 4. 管理员审核通过
    const adminList = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      "/api/v1/admin/submissions?status=pending",
      { headers: { Authorization: `Bearer ${ADMIN_SECRET}` } },
    );
    expect(adminList.status).toBe(200);
    expect(adminList.data.submissions).toHaveLength(1);
    expect(adminList.data.submissions[0].current_song).toBeNull();

    const approved = await jsonRequest<AdminReviewResponse>(
      app,
      env,
      `/api/v1/admin/submissions/${created.data.submission.id}/review`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ADMIN_SECRET}`,
        },
        body: JSON.stringify({ decision: "approve", review_note: "好听" }),
      },
    );
    expect(approved.status).toBe(200);
    expect(approved.data.submission.status).toBe("approved");
    expect(approved.data.song?.id).toBe(songId);
    // 确认公开结果不会泄露敏感字段
    expect(approved.data.song).not.toHaveProperty("edit_token_hash");
    expect(approved.data.song).not.toHaveProperty("author_email");

    // 重复审核返回 409
    const doubleReview = await jsonRequest<{ error: string }>(
      app,
      env,
      `/api/v1/admin/submissions/${created.data.submission.id}/review`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ADMIN_SECRET}`,
        },
        body: JSON.stringify({ decision: "approve" }),
      },
    );
    expect(doubleReview.status).toBe(409);

    // 公开列表和详情均可查到
    const publicDetail = await jsonRequest<PublicSongDetailResponse>(
      app,
      env,
      `/api/v1/songs/${songId}`,
    );
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.data.song.title).toBe("测试曲目");

    // 5. 作者提交编辑修订：旧版继续在线，新版进入 pending；再次修订原地覆盖待审草稿
    const revision1 = await jsonRequest<UpdateSongResponse>(app, env, `/api/v1/songs/${songId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Edit-Token": editToken },
      body: JSON.stringify({ song: { ...SAMPLE_SONG, title: "测试曲目 v2", bpm: 120 } }),
    });
    expect(revision1.status).toBe(200);
    expect(revision1.data.submission.action).toBe("update");
    expect(revision1.data.submission.status).toBe("pending");

    const revision2 = await jsonRequest<UpdateSongResponse>(app, env, `/api/v1/songs/${songId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Edit-Token": editToken },
      body: JSON.stringify({ song: { ...SAMPLE_SONG, title: "测试曲目 v2.1", bpm: 125 } }),
    });
    expect(revision2.status).toBe(200);
    expect(revision2.data.submission.id).toBe(revision1.data.submission.id);

    // 此时线上仍是 v1
    const stillV1 = await jsonRequest<PublicSongDetailResponse>(
      app,
      env,
      `/api/v1/songs/${songId}`,
    );
    expect(stillV1.data.song.title).toBe("测试曲目");

    // 管理员队列中能看到 current_song 对比
    const adminPendingUpdate = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      "/api/v1/admin/submissions?status=pending",
      { headers: { Authorization: `Bearer ${ADMIN_SECRET}` } },
    );
    expect(adminPendingUpdate.data.submissions).toHaveLength(1);
    expect(adminPendingUpdate.data.submissions[0].current_song?.title).toBe("测试曲目");
    expect(adminPendingUpdate.data.submissions[0].payload.title).toBe("测试曲目 v2.1");

    // 管理员通过修订 -> 线上立即变成 v2.1
    const approvedUpdate = await jsonRequest<AdminReviewResponse>(
      app,
      env,
      `/api/v1/admin/submissions/${revision2.data.submission.id}/review`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ADMIN_SECRET}`,
        },
        body: JSON.stringify({ decision: "approve" }),
      },
    );
    expect(approvedUpdate.status).toBe(200);
    expect(approvedUpdate.data.song?.title).toBe("测试曲目 v2.1");
    expect(approvedUpdate.data.song?.bpm).toBe(125);

    // 6. 批量查询我的投稿（忽略无效口令）
    const lookup = await jsonRequest<OwnerLookupResponse>(app, env, "/api/v1/owner/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        credentials: [
          { song_id: songId, edit_token: editToken },
          { song_id: songId, edit_token: "bg_invalid" },
        ],
      }),
    });
    expect(lookup.status).toBe(200);
    expect(lookup.data.items).toHaveLength(1);
    expect(lookup.data.items[0].song?.title).toBe("测试曲目 v2.1");

    // 7. 作者即时下架
    const takedownBad = await jsonRequest<{ error: string }>(app, env, `/api/v1/songs/${songId}`, {
      method: "DELETE",
      headers: { "X-Edit-Token": "bg_wrong" },
    });
    expect(takedownBad.status).toBe(403);

    const takedownOk = await jsonRequest<{ deleted: boolean }>(
      app,
      env,
      `/api/v1/songs/${songId}`,
      { method: "DELETE", headers: { "X-Edit-Token": editToken } },
    );
    expect(takedownOk.status).toBe(200);
    expect(takedownOk.data.deleted).toBe(true);

    // 下架后公开查询立刻 404，列表清空
    const afterDelete = await jsonRequest<{ error: string }>(app, env, `/api/v1/songs/${songId}`);
    expect(afterDelete.status).toBe(404);
    const listAfterDelete = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(listAfterDelete.data.songs).toHaveLength(0);
  });

  it("被驳回的投稿可由原作者凭口令修改后重新提交审核", async () => {
    const { app, env } = setup();

    const created = await jsonRequest<CreateSubmissionResponse>(app, env, "/api/v1/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ song: SAMPLE_SONG }),
    });
    const songId = created.data.submission.song_id;
    const editToken = created.data.edit_token;

    const rejected = await jsonRequest<AdminReviewResponse>(
      app,
      env,
      `/api/v1/admin/submissions/${created.data.submission.id}/review`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ADMIN_SECRET}`,
        },
        body: JSON.stringify({ decision: "reject", review_note: "速度偏慢，请调整 BPM" }),
      },
    );
    expect(rejected.status).toBe(200);
    expect(rejected.data.submission.status).toBe("rejected");
    expect(rejected.data.submission.review_note).toBe("速度偏慢，请调整 BPM");

    const resubmitted = await jsonRequest<UpdateSongResponse>(app, env, `/api/v1/songs/${songId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Edit-Token": editToken },
      body: JSON.stringify({ song: { ...SAMPLE_SONG, bpm: 132 } }),
    });
    expect(resubmitted.status).toBe(200);
    expect(resubmitted.data.submission.action).toBe("create");
    expect(resubmitted.data.submission.status).toBe("pending");
    expect(resubmitted.data.submission.payload.bpm).toBe(132);
  });

  it("校验非法字段、管理员鉴权与 Turnstile 开关", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ success: false }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

    const { app, env } = setup({ TURNSTILE_SECRET_KEY: "secret-key" }, mockFetch);

    // 开启 Turnstile 时缺少 token 或校验失败都会被拒
    const missingToken = await jsonRequest<{ error: string }>(app, env, "/api/v1/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ song: SAMPLE_SONG }),
    });
    expect(missingToken.status).toBe(400);
    expect(missingToken.data.error).toContain("人机验证");

    const failedToken = await jsonRequest<{ error: string }>(app, env, "/api/v1/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ song: SAMPLE_SONG, turnstile_token: "bad-token" }),
    });
    expect(failedToken.status).toBe(400);
    expect(failedToken.data.error).toContain("人机验证未通过");

    // 关闭 Turnstile 后，非法谱面或超长标题会被拦截
    const { app: app2, env: env2 } = setup({ ADMIN_SECRET: undefined });
    const badSheet = await jsonRequest<{ error: string }>(app2, env2, "/api/v1/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ song: { ...SAMPLE_SONG, sheet: "A Q |" } }),
    });
    expect(badSheet.status).toBe(400);
    expect(badSheet.data.error).toContain("Q");

    // 未配置 ADMIN_SECRET 时审核接口 fail-closed 返回 503
    const unconfiguredAdmin = await jsonRequest<{ error: string }>(
      app2,
      env2,
      "/api/v1/admin/submissions",
      { headers: { Authorization: "Bearer anything" } },
    );
    expect(unconfiguredAdmin.status).toBe(503);

    // 配置了 ADMIN_SECRET 但口令不对返回 401
    const wrongAdmin = await jsonRequest<{ error: string }>(app, env, "/api/v1/admin/submissions", {
      headers: { Authorization: "Bearer wrong" },
    });
    expect(wrongAdmin.status).toBe(401);
  });

  it("管理员可直接下架违规的已发布谱面", async () => {
    const { app, env } = setup();
    const created = await jsonRequest<CreateSubmissionResponse>(app, env, "/api/v1/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ song: SAMPLE_SONG }),
    });
    await jsonRequest(app, env, `/api/v1/admin/submissions/${created.data.submission.id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ADMIN_SECRET}` },
      body: JSON.stringify({ decision: "approve" }),
    });

    const del = await jsonRequest<{ deleted: boolean }>(
      app,
      env,
      `/api/v1/admin/songs/${created.data.submission.song_id}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${ADMIN_SECRET}` } },
    );
    expect(del.status).toBe(200);
    expect(del.data.deleted).toBe(true);

    const check = await jsonRequest(app, env, `/api/v1/songs/${created.data.submission.song_id}`);
    expect(check.status).toBe(404);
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

    // 1. 首次查询未命中缓存 -> 查 D1（MISS）
    const first = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(first.headers.get("x-cache")).toBe("MISS");
    expect(first.data.songs).toEqual([]);
    const callsAfterFirst = prepareCalls;
    expect(callsAfterFirst).toBeGreaterThan(0);

    // 2. 再次查询命中边缘缓存 -> 0 次 D1 查询（HIT）
    const second = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(second.headers.get("x-cache")).toBe("HIT");
    expect(prepareCalls).toBe(callsAfterFirst);

    // 3. 玩家投稿并审核通过 -> 主动清掉列表缓存
    const created = await jsonRequest<CreateSubmissionResponse>(app, env, "/api/v1/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ song: SAMPLE_SONG }),
    });
    const songId = created.data.submission.song_id;
    await jsonRequest(app, env, `/api/v1/admin/submissions/${created.data.submission.id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ADMIN_SECRET}` },
      body: JSON.stringify({ decision: "approve" }),
    });

    const afterApprove = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(afterApprove.headers.get("x-cache")).toBe("MISS");
    expect(afterApprove.data.songs).toHaveLength(1);

    // 4. 单曲详情同样走边缘缓存（MISS -> HIT，不查 D1）
    const detail1 = await jsonRequest<PublicSongDetailResponse>(
      app,
      env,
      `/api/v1/songs/${songId}`,
    );
    expect(detail1.headers.get("x-cache")).toBe("MISS");
    const callsAfterDetail1 = prepareCalls;

    const detail2 = await jsonRequest<PublicSongDetailResponse>(
      app,
      env,
      `/api/v1/songs/${songId}`,
    );
    expect(detail2.headers.get("x-cache")).toBe("HIT");
    expect(prepareCalls).toBe(callsAfterDetail1);

    // 5. 作者下架后，列表和单曲缓存同时被主动清除
    await jsonRequest(app, env, `/api/v1/songs/${songId}`, {
      method: "DELETE",
      headers: { "X-Edit-Token": created.data.edit_token },
    });

    const listAfterDelete = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(listAfterDelete.headers.get("x-cache")).toBe("MISS");
    expect(listAfterDelete.data.songs).toHaveLength(0);

    const detailAfterDelete = await jsonRequest(app, env, `/api/v1/songs/${songId}`);
    expect(detailAfterDelete.status).toBe(404);
  });
});
