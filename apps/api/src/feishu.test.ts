import type { AuthResponse, SubmitSongResponse } from "@bugu-tunes/shared";
import { describe, expect, it, vi } from "vitest";
import { builtInSongs } from "./builtin-songs";
import { CommunityRepository } from "./repository";
import { createMemoryCache, jsonRequest, SAMPLE_SONG, setup } from "./test-helpers/api-test-utils";

describe("曲谱反馈", () => {
  it("仅登录用户可反馈，飞书失败可重试，成功后限频，内置谱不含下架入口", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ code: 0, access_token: "mock", expires_in: 7200 }))
      .mockResolvedValueOnce(Response.json({ code: 1 }))
      .mockImplementation(async () => Response.json({ code: 0 }));
    const { app, env } = setup({}, fetchImpl, createMemoryCache());
    const register = async (username: string) =>
      jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ username, password: "password123" }),
      });
    const user = await register("反馈测试");
    const { data } = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v3/my/songs",
      {
        method: "POST",
        body: JSON.stringify({ song: SAMPLE_SONG }),
      },
      user.cookie,
    );
    const repo = new CommunityRepository(env.DB);
    const report = (song_id: string, cookie: string, reason = "short", description = "第2小节") =>
      jsonRequest(
        app,
        env,
        "/api/v1/song-reports",
        { method: "POST", body: JSON.stringify({ song_id, reason, description }) },
        cookie,
      );
    const id = data.submission.song_id;
    expect((await report(id, "")).status).toBe(401);
    expect((await report(builtInSongs[0].id, user.cookie)).status).toBe(503);
    Object.assign(env, {
      FEISHU_APP_ID: "cli_report",
      FEISHU_APP_SECRET: "mock",
      FEISHU_CHAT_ID: "chat",
    });
    expect((await report(id, user.cookie)).status).toBe(404);
    await repo.reviewSubmission({
      submissionId: data.submission.id,
      decision: "approve",
      reviewNote: null,
      now: new Date().toISOString(),
    });
    expect((await report(id, user.cookie, "bad")).status).toBe(400);
    expect((await report(id, user.cookie, "short", "a".repeat(201))).status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect((await report(id, user.cookie)).status).toBe(200);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect((await report(id, user.cookie)).status).toBe(429);
    const other = await register("另一位玩家");
    expect((await report(builtInSongs[0].id, other.cookie)).status).toBe(503);
    const builtin = await jsonRequest(
      app,
      env,
      "/api/v1/song-reports",
      {
        method: "POST",
        body: JSON.stringify({
          song_id: builtInSongs[0].id,
          reason: "short",
          description: "第2小节",
          groupId: "client",
        }),
      },
      other.cookie,
    );
    expect(builtin.status).toBe(200);
    const card = () => JSON.parse(String(fetchImpl.mock.calls.at(-1)?.[1]?.body)).content;
    expect(card()).toContain("第2小节");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(await repo.listReports({ songId: "" })).toMatchObject([
      { song_id: builtInSongs[0].id, status: "forwarded", entries: [{ description: "第2小节" }] },
      { song_id: id, status: "unread" },
    ]);
    expect(card()).not.toContain("/admin");
    expect(card()).toContain("/song?id=");
    expect(await repo.findPublishedSong(id)).not.toBeNull();
  });
});

describe("飞书审核通知", () => {
  it("仅新入队时发飞书卡片，改稿不重复通知，驳回重投和过审后修订会再次通知", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ code: 0, access_token: "test-token", expires_in: 7200 }),
      )
      .mockImplementation(async () => Response.json({ code: 0 }));
    const { app, env } = setup(
      {
        FEISHU_APP_ID: "cli_test",
        FEISHU_APP_SECRET: "test-secret",
        FEISHU_CHAT_ID: "oc_test",
      },
      fetchImpl,
    );
    const { cookie } = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "提醒测试", password: "password123" }),
    });
    const path = "/api/v1/my/songs";
    const body = JSON.stringify({ song: SAMPLE_SONG });
    await jsonRequest(app, env, "/api/v1/songs");
    await jsonRequest(app, env, path, { method: "POST", body: "{}" }, cookie);
    expect(fetchImpl).not.toHaveBeenCalled();

    const created = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      path,
      {
        method: "POST",
        headers: { Origin: "http://localhost:3721" },
        body,
      },
      cookie,
    );
    expect(created.status).toBe(201);
    expect((await jsonRequest(app, env, path, { method: "POST", body }, cookie)).status).toBe(409);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [tokenRequest, messageRequest] = fetchImpl.mock.calls;
    expect(tokenRequest[0]).toBe("https://accounts.feishu.cn/oauth/v3/token");
    expect(Object.fromEntries(tokenRequest[1]?.body as URLSearchParams)).toEqual({
      client_id: "cli_test",
      client_secret: "test-secret",
      grant_type: "client_credentials",
      scope: "im:message:send_as_bot",
    });
    expect(messageRequest[0]).toBe(
      "https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id",
    );
    expect(messageRequest[1]?.headers).toMatchObject({ Authorization: "Bearer test-token" });
    const message = JSON.parse(messageRequest[1]?.body as string);
    expect(message).toMatchObject({
      receive_id: "oc_test",
      msg_type: "interactive",
      uuid: created.data.submission.id,
    });
    const card = JSON.parse(message.content);
    expect(card.header.title.content).toContain("新投稿");
    expect(card.body.elements[0].text.tag).toBe("plain_text");
    expect(card.body.elements[0].text.content).toContain(SAMPLE_SONG.title);
    expect(card.body.elements[0].text.content).toContain("进阶");
    expect(card.body.elements[1].behaviors[0].default_url).toBe("http://localhost:3721/admin");
    expect(message.content).not.toContain("提醒测试");
    expect(message.content).not.toContain(created.data.submission.payload.sheet);
    expect(message.content).not.toContain("test-secret");

    const repo = new CommunityRepository(env.DB);
    const edit = () =>
      jsonRequest<SubmitSongResponse>(
        app,
        env,
        `${path}/${created.data.submission.song_id}`,
        { method: "PUT", body },
        cookie,
      );
    const edited = await edit();
    expect(edited.data.submission.id).not.toBe(created.data.submission.id);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await repo.reviewSubmission({
      submissionId: edited.data.submission.id,
      decision: "reject",
      reviewNote: null,
      now: new Date().toISOString(),
    });
    const resubmitted = await edit();
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(JSON.parse(fetchImpl.mock.calls[2][1]?.body as string).uuid).toBe(
      resubmitted.data.submission.id,
    );
    await repo.reviewSubmission({
      submissionId: resubmitted.data.submission.id,
      decision: "approve",
      reviewNote: null,
      now: new Date().toISOString(),
    });
    const revisions = await Promise.all([edit(), edit()]);
    expect(revisions.map((r) => r.status)).toEqual([200, 200]);
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    expect(fetchImpl.mock.calls[3][1]?.body).toContain("修订待审核");

    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 7_200_000);
    try {
      fetchImpl.mockResolvedValueOnce(
        Response.json({ code: 0, access_token: "renewed", expires_in: 7200 }),
      );
      const origin = "https://bugu-tunes.yixiaojiu.top";
      await jsonRequest(
        app,
        env,
        origin + path,
        {
          method: "POST",
          body: JSON.stringify({ song: { ...SAMPLE_SONG, sheet: SAMPLE_SONG.sheet.repeat(2) } }),
        },
        cookie,
      );
      expect(fetchImpl).toHaveBeenCalledTimes(6);
      expect(fetchImpl.mock.calls[4][0]).toBe(tokenRequest[0]);
      const refreshed = fetchImpl.mock.calls[5][1];
      expect(refreshed?.headers).toMatchObject({ Authorization: "Bearer renewed" });
      expect(refreshed?.body).toContain(origin + "/admin");
    } finally {
      clock.mockRestore();
    }
  });

  it("不配置飞书时没有外部请求，令牌或消息失败也不会影响投稿", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ code: 20063 }, { status: 400 }))
      .mockResolvedValueOnce(
        Response.json({ code: 0, access_token: "fake-token", expires_in: 7200 }),
      )
      .mockResolvedValueOnce(Response.json({ code: 230002 }))
      .mockRejectedValueOnce(new Error("模拟网络错误"));
    const { app, env } = setup({}, fetchImpl);
    const { cookie } = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "失败测试", password: "password123" }),
    });
    const waitUntil = vi.fn<(task: Promise<unknown>) => void>();
    const submit = (extraNotes: number) =>
      app.request(
        "/api/v1/my/songs",
        {
          method: "POST",
          headers: { Cookie: cookie },
          body: JSON.stringify({
            song: { ...SAMPLE_SONG, sheet: SAMPLE_SONG.sheet + " 1".repeat(extraNotes) },
          }),
        },
        env,
        { waitUntil, passThroughOnException: vi.fn(), props: {} },
      );
    expect((await submit(0)).status).toBe(201);
    expect(waitUntil).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
    env.FEISHU_APP_ID = "cli_failure";
    env.FEISHU_APP_SECRET = "fake-secret";
    env.FEISHU_CHAT_ID = "oc_failure";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      for (let i = 0; i < 3; i++) {
        expect((await submit(i + 1)).status).toBe(201);
        await waitUntil.mock.calls[i][0];
      }
      expect(waitUntil).toHaveBeenCalledTimes(3);
      expect(fetchImpl).toHaveBeenCalledTimes(4);
      expect(log).toHaveBeenCalledTimes(3);
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/fake-secret|fake-token/);
      expect(await new CommunityRepository(env.DB).listSubmissionsForAdmin("pending")).toHaveLength(
        4,
      );
    } finally {
      log.mockRestore();
    }
  });
});
