import type { AuthResponse, PublicSongsResponse, SubmitSongResponse } from "@bugu-tunes/shared";
import { describe, expect, it } from "vitest";
import type { EdgeCache } from "./cache";
import { jsonRequest, SAMPLE_SONG, setup } from "./test-helpers/api-test-utils";
import { createTestD1Database } from "./test-helpers/sqlite-d1";

describe("公开曲库接口与边缘缓存", () => {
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
      batch: rawDb.batch.bind(rawDb),
      prepare(query: string) {
        prepareCalls += 1;
        return rawDb.prepare(query);
      },
    } as unknown as D1Database;

    const { app, env } = setup({ DB: countedDb }, undefined, memoryCache);

    const first = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(first.headers.get("x-cache")).toBe("MISS");
    expect(first.headers.get("cache-control")).toBe("public, must-revalidate");
    const expires = first.headers.get("expires")!;
    expect(Date.parse(expires) - Date.parse(first.data.generated_at)).toBe(15 * 60 * 1000);
    const firstEtag = first.headers.get("etag");
    expect(firstEtag).toBeTruthy();
    const callsAfterFirst = prepareCalls;
    expect(callsAfterFirst).toBeGreaterThan(0);

    const second = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(second.headers.get("x-cache")).toBe("HIT");
    expect(second.headers.get("expires")).toBe(expires);
    expect(prepareCalls).toBe(callsAfterFirst);

    // 带 If-None-Match 命中 ETag 直接返回 304（0 字节、0 次 D1 查询）
    const notModified = await app.request(
      "/api/v1/songs",
      { headers: { "If-None-Match": firstEtag! } },
      env,
    );
    expect(notModified.status).toBe(304);
    expect(notModified.headers.get("x-cache")).toBe("HIT");
    expect(notModified.headers.get("expires")).toBe(expires);
    expect(await notModified.text()).toBe("");
    expect(prepareCalls).toBe(callsAfterFirst);

    const admin = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "yixiaojiu",
        password: "password123",
        email: "admin2@qq.com",
      }),
    });
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?")
      .bind(admin.data.user.id)
      .run();
    const draft = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      { method: "POST", body: JSON.stringify({ song: SAMPLE_SONG }) },
      admin.cookie,
    );
    const withdrawn = await jsonRequest<{ unpublished: boolean }>(
      app,
      env,
      `/api/v1/my/songs/${draft.data.submission.song_id}`,
      { method: "DELETE" },
      admin.cookie,
    );
    expect(withdrawn.data.unpublished).toBe(false);
    const afterWithdraw = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(afterWithdraw.headers.get("x-cache")).toBe("HIT");
    expect(afterWithdraw.headers.get("expires")).toBe(expires);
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
    expect(afterApprove.headers.get("etag")).not.toBe(firstEtag);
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

  it("公开曲库 v1 仅下发竖笛兼容旧版客户端，v2 下发全乐器且写操作同时失效双缓存", async () => {
    const store = new Map<string, Response>();
    const memoryCache: EdgeCache = {
      async match(key) {
        return store.get(typeof key === "string" ? key : key.url)?.clone();
      },
      async put(key, response) {
        store.set(typeof key === "string" ? key : key.url, response.clone());
      },
      async delete(key) {
        return store.delete(typeof key === "string" ? key : key.url);
      },
    };
    const { app, env } = setup(undefined, undefined, memoryCache);
    const creator = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "multi_creator", password: "password123" }),
    });
    const admin = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "multi_admin", password: "password123" }),
    });
    await env.DB.prepare(`UPDATE users SET role = 'admin' WHERE id = ?`)
      .bind(admin.data.user.id)
      .run();

    // 先预热 v1 和 v2 空列表缓存
    expect(
      (await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs")).data.songs,
    ).toHaveLength(0);
    expect(
      (await jsonRequest<PublicSongsResponse>(app, env, "/api/v2/songs")).data.songs,
    ).toHaveLength(0);

    const recorderSub = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        body: JSON.stringify({ song: { ...SAMPLE_SONG, instrument: "recorder", title: "竖笛曲" } }),
      },
      creator.cookie,
    );
    const guitarSub = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        body: JSON.stringify({ song: { ...SAMPLE_SONG, instrument: "guitar", title: "吉他曲" } }),
      },
      creator.cookie,
    );
    expect(guitarSub.status).toBe(201);

    for (const sub of [recorderSub, guitarSub]) {
      const reviewed = await jsonRequest(
        app,
        env,
        `/api/v1/admin/submissions/${sub.data.submission.id}/review`,
        { method: "POST", body: JSON.stringify({ decision: "approve" }) },
        admin.cookie,
      );
      expect(reviewed.status).toBe(200);
    }

    const v1 = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(v1.headers.get("X-Cache")).toBe("MISS");
    expect(v1.data.songs.map((s) => s.title)).toEqual(["竖笛曲"]);

    const v1Hit = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(v1Hit.headers.get("X-Cache")).toBe("HIT");

    const v2 = await jsonRequest<PublicSongsResponse>(app, env, "/api/v2/songs");
    expect(v2.headers.get("X-Cache")).toBe("MISS");
    expect(v2.data.songs.map((s) => s.title).sort()).toEqual(["吉他曲", "竖笛曲"]);

    const v2Hit = await jsonRequest<PublicSongsResponse>(app, env, "/api/v2/songs");
    expect(v2Hit.headers.get("X-Cache")).toBe("HIT");

    // 下架吉他曲后 v2 同步刷新（v1 缓存也一并失效）
    const removed = await jsonRequest(
      app,
      env,
      `/api/v1/my/songs/${guitarSub.data.submission.song_id}`,
      { method: "DELETE" },
      creator.cookie,
    );
    expect(removed.status).toBe(200);

    const v2After = await jsonRequest<PublicSongsResponse>(app, env, "/api/v2/songs");
    expect(v2After.headers.get("X-Cache")).toBe("MISS");
    expect(v2After.data.songs.map((s) => s.title)).toEqual(["竖笛曲"]);
  });
});
