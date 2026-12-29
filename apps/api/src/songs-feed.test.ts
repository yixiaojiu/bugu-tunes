import type {
  AuthResponse,
  CommunitySong,
  CreatorSongsResponse,
  PublicSongsResponse,
  SubmitSongResponse,
} from "@bugu-tunes/shared";
import { describe, expect, it, vi } from "vitest";
import * as builtin from "./builtin-songs";
import { createMemoryCache, jsonRequest, SAMPLE_SONG, setup } from "./test-helpers/api-test-utils";
import { createTestD1Database } from "./test-helpers/sqlite-d1";

describe("公开曲库接口与边缘缓存", () => {
  it("单曲 GET 可跨域且复用缓存，其他 API 仍限制来源", async () => {
    const { app, env } = setup({}, undefined, createMemoryCache());
    const path = `/api/v3/songs/${builtin.builtInSongs[0].id}`;
    const headers = { Origin: "https://partner.example" };
    const first = await app.request(path, { headers }, env);
    expect(first.status).toBe(200);
    expect(first.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(first.headers.has("Access-Control-Allow-Credentials")).toBe(false);
    expect(await first.json()).toMatchObject({ id: builtin.builtInSongs[0].id });
    const preflight = await app.request(
      path,
      {
        method: "OPTIONS",
        headers: {
          ...headers,
          "Access-Control-Request-Method": "GET",
          "Access-Control-Request-Headers": "If-None-Match",
        },
      },
      env,
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toContain("If-None-Match");
    const again = await app.request(
      path,
      { headers: { ...headers, "If-None-Match": first.headers.get("ETag")! } },
      env,
    );
    expect(again.status).toBe(304);
    expect(again.headers.get("X-Cache")).toBe("HIT");
    expect(again.headers.get("Access-Control-Allow-Origin")).toBe("*");
    for (const url of ["/api/v3/songs", "/api/v1/auth/me"]) {
      expect((await app.request(url, { headers }, env)).status).toBe(403);
    }
    expect((await app.request(path, { method: "POST", headers }, env)).status).toBe(403);
  });

  it("站长推荐仅随 v3 内置曲库下发，只改搭配也会更新 ETag", async () => {
    const { app, env } = setup({}, undefined, null);
    const picks = vi.spyOn(builtin, "ensemblePicks", "get");
    try {
      picks.mockReturnValue([]);
      const before = await app.request("/api/v3/builtin-songs", {}, env);
      const recommendation = [{ base_id: "base0001", song_id: "part0002", offset_beats: 0.5 }];
      picks.mockReturnValue(recommendation);
      const after = await app.request(
        "/api/v3/builtin-songs",
        {
          headers: { "If-None-Match": before.headers.get("ETag")! },
        },
        env,
      );
      expect(after.status).toBe(200);
      expect(after.headers.get("ETag")).not.toBe(before.headers.get("ETag"));
      expect(await after.json()).toHaveProperty("ensemble_picks", recommendation);
      for (const path of ["/api/v2/builtin-songs", "/api/v3/songs"]) {
        const result = await app.request(path, {}, env);
        expect(await result.json()).not.toHaveProperty("ensemble_picks");
      }
    } finally {
      picks.mockRestore();
    }
  });

  it("空缓存并发请求时，KV 回填限流不影响列表响应", async () => {
    const { app, env } = setup();
    vi.spyOn(env.SONGS_CACHE, "put").mockRejectedValue(new Error("429"));
    const tasks: Promise<unknown>[] = [];
    const ctx = {
      waitUntil(task: Promise<unknown>) {
        tasks.push(task.catch((error) => error.message));
      },
    } as ExecutionContext;
    const results = await Promise.all(
      ["v1", "v3"].map(async (version) => {
        const response = await app.request(`/api/${version}/songs`, {}, env, ctx);
        return response.json();
      }),
    );
    expect(results).toMatchObject([{ songs: [] }, { songs: [] }]);
    expect(await Promise.all(tasks)).toContain("429");
  });

  it("命中 KV 不查询 D1，304 续期，审核通过与下架后主动更新", async () => {
    const rawDb = createTestD1Database();
    let prepareCalls = 0;
    const countedDb = {
      batch: rawDb.batch.bind(rawDb),
      prepare(query: string) {
        prepareCalls += 1;
        return rawDb.prepare(query);
      },
    } as unknown as D1Database;

    const { app, env } = setup({ DB: countedDb }, undefined, createMemoryCache());

    const first = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(first.headers.get("x-cache")).toBe("MISS");
    expect(first.headers.get("cache-control")).toBe("private, must-revalidate");
    const expires = first.headers.get("expires")!;
    expect(Date.parse(expires) - Date.parse(first.data.generated_at)).toBe(60_000);
    const firstEtag = first.headers.get("etag");
    expect(firstEtag).toBeTruthy();
    const callsAfterFirst = prepareCalls;
    expect(callsAfterFirst).toBe(1);

    const second = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(second.headers.get("x-cache")).toBe("HIT");
    expect(second.data.generated_at).toBe(first.data.generated_at);
    expect(Date.parse(second.headers.get("expires")!)).toBe(Date.parse(expires) + 1000);
    expect(prepareCalls).toBe(callsAfterFirst);

    // 带 If-None-Match 命中 ETag 直接返回 304（0 字节、0 次 D1 查询）
    const notModified = await app.request(
      "/api/v1/songs",
      { headers: { "If-None-Match": firstEtag! } },
      env,
    );
    expect(notModified.status).toBe(304);
    expect(notModified.headers.get("x-cache")).toBe("HIT");
    expect(Date.parse(notModified.headers.get("expires")!)).toBe(Date.parse(expires) + 2000);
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
    expect(afterWithdraw.data.generated_at).toBe(first.data.generated_at);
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
    const single = `/api/v3/songs/${created.data.submission.song_id}`;
    expect((await app.request(single, {}, env)).status).toBe(404);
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
    expect(afterApprove.headers.get("x-cache")).toBe("HIT");
    expect(afterApprove.headers.get("etag")).not.toBe(firstEtag);
    expect(afterApprove.data.songs).toHaveLength(1);

    const score = await jsonRequest<CommunitySong>(app, env, single);
    expect(score.data).toMatchObject({
      id: created.data.submission.song_id,
      sheet: SAMPLE_SONG.sheet,
      author: SAMPLE_SONG.author,
    });
    expect(score.data).not.toHaveProperty("owner_user_id");
    expect(score.data).not.toHaveProperty("owner_username");
    const calls = prepareCalls;
    expect((await app.request(single, {}, env)).headers.get("X-Cache")).toBe("HIT");
    expect(prepareCalls).toBe(calls);
    await jsonRequest(
      app,
      env,
      `/api/v1/admin/songs/${created.data.submission.song_id}`,
      { method: "DELETE" },
      admin.cookie,
    );
    expect((await app.request(single, {}, env)).status).toBe(404);
    const afterAdminDelete = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(afterAdminDelete.headers.get("x-cache")).toBe("HIT");
    expect(afterAdminDelete.data.songs).toHaveLength(0);
  });

  it("v1 仅竖笛，v2 加吉他，v3 加地砖，单改蓝图码直接生效，混合修订仍需审核", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ code: 0, access_token: "test-token", expires_in: 7200 }),
      )
      .mockImplementation(async () => Response.json({ code: 0 }));
    const { app, env } = setup(
      { FEISHU_APP_ID: "cli_tiles", FEISHU_APP_SECRET: "test-secret", FEISHU_CHAT_ID: "oc_test" },
      fetchImpl,
      createMemoryCache(),
    );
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

    const builtin = await jsonRequest<PublicSongsResponse>(app, env, "/api/v3/builtin-songs");
    expect(builtin.data.songs.some((s) => s.instrument === "music_tiles")).toBe(true);
    expect(builtin.data.songs.every((s) => !/[a-z]/i.test(s.sheet))).toBe(true);
    const old = await jsonRequest<PublicSongsResponse>(app, env, "/api/v2/builtin-songs");
    expect(old.data.songs.some((s) => s.instrument === "music_tiles")).toBe(false);

    // 先预热各版空列表缓存
    expect(
      (await jsonRequest<PublicSongsResponse>(app, env, "/api/v3/songs")).data.songs,
    ).toHaveLength(0);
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

    const tile = {
      ...SAMPLE_SONG,
      title: "地砖",
      instrument: "music_tiles",
      sheet: "1 [71'] 5 - 2 3",
      blueprint_codes: ["A", "B"],
    };
    const tilesSub = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v3/my/songs",
      { method: "POST", body: JSON.stringify({ song: tile }) },
      creator.cookie,
    );
    expect(tilesSub.status).toBe(201);
    for (const sub of [recorderSub, guitarSub, tilesSub]) {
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
    expect(v1.headers.get("X-Cache")).toBe("HIT");
    expect(v1.data.songs.map((s) => s.title)).toEqual(["竖笛曲"]);

    const v1Hit = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(v1Hit.headers.get("X-Cache")).toBe("HIT");

    const v2 = await jsonRequest<PublicSongsResponse>(app, env, "/api/v2/songs");
    expect(v2.headers.get("X-Cache")).toBe("HIT");
    expect(v2.data.songs.map((s) => s.title).sort()).toEqual(["吉他曲", "竖笛曲"]);

    const v2Hit = await jsonRequest<PublicSongsResponse>(app, env, "/api/v2/songs");
    expect(v2Hit.headers.get("X-Cache")).toBe("HIT");

    const readTiles = async () =>
      (await jsonRequest<PublicSongsResponse>(app, env, "/api/v3/songs")).data.songs.find(
        (s) => s.instrument === "music_tiles",
      );
    expect(await readTiles()).toMatchObject({ sheet: tile.sheet, blueprint_codes: ["A", "B"] });
    expect(
      (await jsonRequest<CreatorSongsResponse>(app, env, "/api/v1/my/songs", {}, creator.cookie))
        .data.items,
    ).toHaveLength(2);
    fetchImpl.mockClear();
    const songId = tilesSub.data.submission.song_id;
    const editCodes = (codes: string[], cookie = creator.cookie) =>
      jsonRequest<{ song: CommunitySong }>(
        app,
        env,
        `/api/v3/my/songs/${songId}`,
        { method: "PUT", body: JSON.stringify({ song: { ...tile, blueprint_codes: codes } }) },
        cookie,
      );
    expect((await editCodes(["X"], admin.cookie)).status).toBe(403);
    expect((await editCodes([])).data.song.blueprint_codes).toBeUndefined();
    expect((await readTiles())?.blueprint_codes).toBeUndefined();
    expect((await editCodes(["B", "A"])).data.song.blueprint_codes).toEqual(["B", "A"]);
    expect((await readTiles())?.blueprint_codes).toEqual(["B", "A"]);
    expect(fetchImpl).not.toHaveBeenCalled();
    const mine = await jsonRequest<CreatorSongsResponse>(
      app,
      env,
      "/api/v3/my/songs",
      {},
      creator.cookie,
    );
    expect(mine.data.items.find((item) => item.song_id === songId)).toMatchObject({
      song: { blueprint_codes: ["B", "A"] },
      latest_submission: {
        id: tilesSub.data.submission.id,
        status: "approved",
        payload: { blueprint_codes: ["A", "B"] },
      },
    });

    const revision = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v3/my/songs/${songId}`,
      {
        method: "PUT",
        body: JSON.stringify({ song: { ...tile, title: "地砖修订", blueprint_codes: ["C", "D"] } }),
      },
      creator.cookie,
    );
    expect(fetchImpl).toHaveBeenCalled();
    expect(revision.data.submission.payload.blueprint_codes).toEqual(["C", "D"]);
    expect(await readTiles()).toMatchObject({ title: "地砖", blueprint_codes: ["B", "A"] });
    // 另一个标签页只更新已发布曲谱的蓝图码，不能把待审标题一起发布。
    await editCodes(["E"]);
    expect(await readTiles()).toMatchObject({ title: "地砖", blueprint_codes: ["E"] });
    await jsonRequest(
      app,
      env,
      `/api/v1/admin/submissions/${revision.data.submission.id}/review`,
      { method: "POST", body: JSON.stringify({ decision: "approve" }) },
      admin.cookie,
    );
    expect(await readTiles()).toMatchObject({ title: "地砖修订", blueprint_codes: ["E"] });
    // 下架吉他曲后 v2 同步刷新
    const removed = await jsonRequest(
      app,
      env,
      `/api/v1/my/songs/${guitarSub.data.submission.song_id}`,
      { method: "DELETE" },
      creator.cookie,
    );
    expect(removed.status).toBe(200);

    const v2After = await jsonRequest<PublicSongsResponse>(app, env, "/api/v2/songs");
    expect(v2After.headers.get("X-Cache")).toBe("HIT");
    expect(v2After.data.songs.map((s) => s.title)).toEqual(["竖笛曲"]);
  });
});
