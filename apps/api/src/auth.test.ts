import type { AuthResponse, PublicSongsResponse, SubmitSongResponse } from "@bugu-tunes/shared";
import { describe, expect, it, vi } from "vitest";
import { CommunityRepository } from "./repository";
import { jsonRequest, SAMPLE_SONG, setup } from "./test-helpers/api-test-utils";

describe("账号认证、权限与安全", () => {
  it("多个用户均能跳过邮箱注册，邮箱存为 NULL，仍可用用户名登录", async () => {
    const { app, env } = setup();
    const prepare = vi.spyOn(env.DB, "prepare");
    for (const account of [{ username: "没填邮箱" }, { username: "空白邮箱", email: "  " }]) {
      const registration = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ ...account, password: "password123" }),
      });
      expect(registration.status).toBe(201);
      expect(registration.data.user.username).toBe(account.username);
    }
    expect(prepare).not.toHaveBeenCalledWith(expect.stringMatching(/WHERE email =/));
    prepare.mockRestore();
    expect(
      await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE email IS NULL").first("n"),
    ).toBe(2);

    const login = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "没填邮箱", password: "password123" }),
    });
    expect(login.status).toBe(200);
    expect(login.data.user.username).toBe("没填邮箱");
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
      body: JSON.stringify({
        username: "测试人",
        password: "password123",
        email: "test1@qq.com",
      }),
    });
    expect(blocked.status).toBe(400);
    expect(blocked.data.error).toContain("人机验证");

    const { app: app2, env: env2 } = setup();
    await jsonRequest(app2, env2, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "测试人",
        password: "password123",
        email: "test2@qq.com",
      }),
    });
    const wrongPass = await jsonRequest<{ error: string }>(app2, env2, "/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "测试人", password: "wrong-password" }),
    });
    expect(wrongPass.status).toBe(401);

    // 连续 5 次输错密码触发 429 锁定
    for (let attempt = 2; attempt <= 4; attempt += 1) {
      const retry = await jsonRequest<{ error: string }>(app2, env2, "/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "测试人", password: "wrong-password" }),
      });
      expect(retry.status).toBe(401);
    }
    const fifthFail = await jsonRequest<{ error: string }>(app2, env2, "/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "测试人", password: "wrong-password" }),
    });
    expect(fifthFail.status).toBe(429);
    expect(fifthFail.data.error).toContain("15 分钟");

    // 锁定期间即使输入正确密码也拒绝
    const lockedGoodPass = await jsonRequest<{ error: string }>(app2, env2, "/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "测试人", password: "password123" }),
    });
    expect(lockedGoodPass.status).toBe(429);
  });

  it("未配置跨域或填写星号时拒绝其他来源，允许同域和明确配置的来源", async () => {
    const { app, env } = setup();
    const path = "https://music.example/api/v1/auth/logout";
    const origin = "https://editor.example";
    for (const config of [undefined, "*", "https://music.example"]) {
      const response = await app.request(
        path,
        { method: "POST", headers: { Origin: origin } },
        { ...env, CORS_ORIGINS: config },
      );
      expect(response.status).toBe(403);
      expect(response.headers.has("Access-Control-Allow-Origin")).toBe(false);
    }
    const allowed = await app.request(
      path,
      { method: "OPTIONS", headers: { Origin: origin } },
      { ...env, CORS_ORIGINS: "https://other.example, https://editor.example" },
    );
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    expect(
      (
        await app.request(
          path,
          { method: "POST", headers: { Origin: "https://music.example" } },
          env,
        )
      ).status,
    ).toBe(200);
  });

  it("并发密码错误累计锁定，过期后从 1 重新计数，成功登录清零", async () => {
    const { app, env } = setup();
    const {
      data: { user },
    } = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: "锁定测试",
        email: "lock@example.com",
        password: "password123",
      }),
    });
    const repo = new CommunityRepository(env.DB);
    const failure = {
      userId: user.id,
      now: "2026-12-12T01:00:00.000Z",
      lockUntil: "2026-12-12T01:15:00.000Z",
      maxFailures: 5,
    };
    const locked = await Promise.all(
      Array.from({ length: 6 }, () => repo.recordFailedLogin(failure)),
    );
    expect(locked.filter(Boolean)).toHaveLength(2);
    expect(await repo.resetLoginFailures(user.id, failure.now)).toBeNull();
    expect(
      await repo.recordFailedLogin({
        ...failure,
        now: failure.lockUntil,
        lockUntil: "2026-12-12T01:30:00.000Z",
      }),
    ).toBe(false);
    expect((await repo.findUserByUsername(user.username))?.failed_login_count).toBe(1);
    expect(await repo.resetLoginFailures(user.id, failure.lockUntil)).toEqual(user);
    expect((await repo.findUserByUsername(user.username))?.failed_login_count).toBe(0);
  });

  it("每次请求独立选择校验和鉴权报错语言", async () => {
    const { app, env } = setup();
    const failures = await Promise.all(
      ["en", "ja-JP", "zh-CN", "zh-TW", "zh-Hant-HK;q=1,en;q=0.5"].map((language) =>
        jsonRequest<{ error: string }>(app, env, "/api/v1/auth/register", {
          method: "POST",
          headers: { "Accept-Language": language },
          body: JSON.stringify({ username: "sample", password: "123456", email: "bad-address" }),
        }),
      ),
    );
    expect(failures.map((r) => r.data.error)).toEqual([
      "Invalid email address.",
      "メールアドレスの形式が正しくありません。",
      "邮箱格式不正确",
      "電子信箱格式不正確",
      "電子信箱格式不正確",
    ]);

    const guest = await jsonRequest<{ error: string }>(app, env, "/api/v1/my/songs", {
      headers: { "Accept-Language": "ja" },
    });
    expect(guest.status).toBe(401);
    expect(guest.data.error).toBe("ログインしてください。");
  });

  it("登录用户可修改用户名，支持大小写变更、唯一性校验与同步曲目署名", async () => {
    const { app, env } = setup();

    const guest = await jsonRequest(app, env, "/api/v1/auth/username", {
      method: "PATCH",
      body: JSON.stringify({ username: "新名字" }),
    });
    expect(guest.status).toBe(401);

    const userA = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "123456", password: "password123" }),
    });
    const userB = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "TakenName", password: "password123" }),
    });
    await env.DB.prepare(`UPDATE users SET role = 'admin' WHERE id = ?`)
      .bind(userB.data.user.id)
      .run();

    // 投稿两首曲子：一首署名与原用户名一致，一首署名为原作者
    const ownAuthorSub = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: "自制曲", author: "123456" } }),
      },
      userA.cookie,
    );
    const otherAuthorSub = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        body: JSON.stringify({
          song: {
            ...SAMPLE_SONG,
            title: "搬运曲",
            sheet: SAMPLE_SONG.sheet.repeat(2),
            author: "原作者B",
          },
        }),
      },
      userA.cookie,
    );
    for (const sub of [ownAuthorSub, otherAuthorSub]) {
      await jsonRequest(
        app,
        env,
        `/api/v1/admin/submissions/${sub.data.submission.id}/review`,
        { method: "POST", body: JSON.stringify({ decision: "approve" }) },
        userB.cookie,
      );
    }
    // 先预热公开曲库缓存
    const beforeSongs = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(beforeSongs.data.songs).toHaveLength(2);

    // 重名（忽略大小写）被拒
    const conflict = await jsonRequest<{ error: string }>(
      app,
      env,
      "/api/v1/auth/username",
      { method: "PATCH", body: JSON.stringify({ username: "takenname" }) },
      userA.cookie,
    );
    expect(conflict.status).toBe(409);

    // 非法用户名被拒
    const invalid = await jsonRequest<{ error: string }>(
      app,
      env,
      "/api/v1/auth/username",
      { method: "PATCH", body: JSON.stringify({ username: "a" }) },
      userA.cookie,
    );
    expect(invalid.status).toBe(400);

    // 正常改名并默认同步一致的署名
    const renamed = await jsonRequest<AuthResponse>(
      app,
      env,
      "/api/v1/auth/username",
      { method: "PATCH", body: JSON.stringify({ username: "布谷乐手" }) },
      userA.cookie,
    );
    expect(renamed.status).toBe(200);
    expect(renamed.data.user.username).toBe("布谷乐手");

    // 公开曲库缓存已刷新：两首歌的 owner_username 都变新名，仅原署名一致那首同步 author
    const afterSongs = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    const ownSong = afterSongs.data.songs.find((s) => s.title === "自制曲")!;
    const otherSong = afterSongs.data.songs.find((s) => s.title === "搬运曲")!;
    expect(ownSong.owner_username).toBe("布谷乐手");
    expect(ownSong.author).toBe("布谷乐手");
    expect(otherSong.owner_username).toBe("布谷乐手");
    expect(otherSong.author).toBe("原作者B");

    // 支持仅修改大小写，且允许不勾选 sync_author
    const reCased = await jsonRequest<AuthResponse>(
      app,
      env,
      "/api/v1/auth/username",
      { method: "PATCH", body: JSON.stringify({ username: "takenName", sync_author: false }) },
      userB.cookie,
    );
    expect(reCased.status).toBe(200);
    expect(reCased.data.user.username).toBe("takenName");

    // 旧用户名无法登录，新用户名可以登录
    const oldLogin = await jsonRequest(app, env, "/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "123456", password: "password123" }),
    });
    expect(oldLogin.status).toBe(401);
    const newLogin = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "布谷乐手", password: "password123" }),
    });
    expect(newLogin.status).toBe(200);
    expect(newLogin.data.user.username).toBe("布谷乐手");
  });
});
