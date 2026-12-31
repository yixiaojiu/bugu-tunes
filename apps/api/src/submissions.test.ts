import type {
  AdminBatchApproveResponse,
  AdminReviewResponse,
  AdminSubmissionsResponse,
  AuthMeResponse,
  AuthResponse,
  CommunitySong,
  CreatorSongsResponse,
  PublicSongsResponse,
  SubmitSongResponse,
} from "@bugu-tunes/shared";
import { describe, expect, it, vi } from "vitest";
import { builtInSongs } from "./builtin-songs";
import { CommunityRepository } from "./repository";
import { createMemoryCache, jsonRequest, SAMPLE_SONG, setup } from "./test-helpers/api-test-utils";

describe("投稿、审核与并发事务", () => {
  it("反馈按版本、原因和账号归组，作者只能处理已看到的内容，管理页可按 ID 查历史", async () => {
    const { app, env } = setup();
    const register = (username: string) =>
      jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ username, password: "password123" }),
      });
    const author = await register("谱主");
    const player = await register("玩家甲");
    const other = await register("玩家乙");
    const repo = new CommunityRepository(env.DB);
    const {
      data: { submission },
    } = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v3/my/songs",
      { method: "POST", body: JSON.stringify({ song: SAMPLE_SONG }) },
      author.cookie,
    );
    await repo.reviewSubmission({
      submissionId: submission.id,
      decision: "approve",
      reviewNote: null,
      now: "2026-01-01",
    });
    const song_id = submission.song_id;
    const send = (cookie: string, description: string, reason = "rhythm") =>
      jsonRequest(
        app,
        env,
        "/api/v1/song-reports",
        { method: "POST", body: JSON.stringify({ song_id, reason, description }) },
        cookie,
      );
    const mine = async () =>
      (await jsonRequest<CreatorSongsResponse>(app, env, "/api/v3/my/songs", {}, author.cookie))
        .data.items[0].reports;
    const mark = (cookie: string, id: number, status: string) =>
      jsonRequest(
        app,
        env,
        `/api/v1/my/song-reports/${id}`,
        { method: "PATCH", body: JSON.stringify({ status }) },
        cookie,
      );
    expect((await send(player.cookie, "第一小节")).status).toBe(200);
    const [first] = await mine();
    expect(first).toMatchObject({
      reporter_count: 1,
      status: "unread",
      entries: [{ description: "第一小节" }],
    });
    expect(JSON.stringify(first)).not.toContain(player.data.user.id);
    expect(await repo.listReports({ owner: player.data.user.id })).toEqual([]);
    expect((await mark(player.cookie, first.last_id, "resolved")).status).toBe(404);
    expect((await mark(author.cookie, first.last_id, "other")).status).toBe(400);
    expect((await mark(author.cookie, first.last_id, "read")).status).toBe(200);
    expect((await mine())[0].status).toBe("read");
    await send(player.cookie, "第二小节");
    await send(other.cookie, "第三小节");
    await mark(author.cookie, first.last_id, "resolved");
    const [next] = await mine();
    expect(next).toMatchObject({ reporter_count: 2, status: "unread" });
    expect(next.entries.map((e) => e.description)).toEqual(["第三小节", "第二小节", "第一小节"]);
    await mark(author.cookie, next.last_id, "resolved");
    await mark(author.cookie, first.last_id, "read");
    expect((await mine())[0].status).toBe("resolved");
    await send(player.cookie, "过短", "short");
    await env.DB.prepare("UPDATE community_songs SET updated_at = '2026-02-02' WHERE id = ?")
      .bind(song_id)
      .run();
    await send(player.cookie, "新版");
    const url = "/api/v1/admin/song-reports?song_id=" + song_id;
    expect((await jsonRequest(app, env, url, {}, author.cookie)).status).toBe(403);
    await env.DB.prepare("UPDATE users SET role='admin' WHERE id=?").bind(other.data.user.id).run();
    const result = await jsonRequest(app, env, url, {}, other.cookie);
    expect(result.data).toEqual({ reports: await mine() });
    expect(await mine()).toMatchObject([
      { version: "2026-02-02", reason: "rhythm", status: "unread" },
      { version: "2026-01-01", reason: "short" },
      { version: "2026-01-01", reason: "rhythm", status: "resolved" },
    ]);
    expect(await repo.listReports({ songId: "absent" })).toEqual([]);
  });

  it("按 ID 找到上架版本，退回保留曲谱或待审稿，原 ID 修改后需逐首复审", async () => {
    const { app, env } = setup({}, undefined, createMemoryCache());
    const { cookie, data } = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "整改测试", password: "password123" }),
    });
    const post = (body: object) => ({ method: "POST", body: JSON.stringify(body) });
    const path = "/api/v3/my/songs";
    const repo = new CommunityRepository(env.DB);
    const first = (
      await jsonRequest<SubmitSongResponse>(app, env, path, post({ song: SAMPLE_SONG }), cookie)
    ).data.submission;
    const id = first.song_id;
    const approve = async (submissionId: string) =>
      (
        await jsonRequest<AdminReviewResponse>(
          app,
          env,
          `/api/v1/admin/submissions/${submissionId}/review`,
          post({ decision: "approve" }),
          cookie,
        )
      ).data.song;
    const correct = (updated_at: string, review_note: string) =>
      jsonRequest(
        app,
        env,
        `/api/v1/admin/songs/${id}/request-changes`,
        post({ updated_at, review_note }),
        cookie,
      );
    expect((await correct("x", "修改")).status).toBe(403);
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(data.user.id).run();
    const published = await approve(first.id);
    const updated = published!.updated_at;
    const publicSongs = async () =>
      (await jsonRequest<PublicSongsResponse>(app, env, "/api/v3/songs")).data.songs;
    expect(await publicSongs()).toHaveLength(1);
    const lookup = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      `/api/v1/admin/submissions?status=all&song_id=${id}`,
      {},
      cookie,
    );
    expect(lookup.data.submissions[0].current_song?.id).toBe(id);
    expect(await repo.listSubmissionsForAdmin("all", "missing")).toHaveLength(0);
    expect((await correct(updated, " ")).status).toBe(400);
    expect((await correct("stale", "节奏有误")).status).toBe(409);
    expect((await correct(updated, "节奏有误")).status).toBe(200);
    expect(await publicSongs()).toHaveLength(0);
    expect((await repo.listCreatorSongs(data.user.id))[0]).toMatchObject({
      song: null,
      deleted: false,
      latest_submission: { review_note: "节奏有误", status: "rejected", payload: SAMPLE_SONG },
    });
    const revise = async (title: string) =>
      (
        await jsonRequest<SubmitSongResponse>(
          app,
          env,
          `${path}/${id}`,
          {
            ...post({ song: { ...SAMPLE_SONG, title, sheet: SAMPLE_SONG.sheet.repeat(2) } }),
            method: "PUT",
          },
          cookie,
        )
      ).data.submission;
    const revision = await revise("新版本");
    expect(revision.action).toBe("update");
    const batch = await repo.approveSubmissionsBatch({
      submissionIds: [revision.id],
      now: updated,
    });
    expect(batch.skippedIds).toEqual([revision.id]);
    expect(await repo.findPublishedSong(id)).toBeNull();
    const restored = await approve(revision.id);
    expect(restored).toMatchObject({ id, title: "新版本" });
    expect(await publicSongs()).toHaveLength(1);
    const draft = await revise("最新待审版");
    expect((await correct(updated, "旧版")).status).toBe(409);
    expect((await repo.listCreatorSongs(data.user.id))[0].latest_submission?.status).toBe(
      "pending",
    );
    expect((await correct(restored!.updated_at, "请补全")).status).toBe(200);
    expect((await repo.listCreatorSongs(data.user.id))[0].latest_submission).toMatchObject({
      id: draft.id,
      review_note: "请补全",
      status: "rejected",
      payload: { title: "最新待审版" },
    });
    expect(await repo.findPublishedSong(id)).toBeNull();
  });

  it("问题一次提示，修好可投稿，正常重复音不强制单独审核", async () => {
    const { app, env } = setup();
    const { cookie } = await jsonRequest(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "质量测试", password: "password123" }),
    });
    const submit = (sheet: string, id?: string) =>
      jsonRequest<SubmitSongResponse & { error: string }>(
        app,
        env,
        "/api/v3/my/songs" + (id ? "/" + id : ""),
        { method: id ? "PUT" : "POST", body: JSON.stringify({ song: { ...SAMPLE_SONG, sheet } }) },
        cookie,
      );
    const bad = await submit("1 " + "0 ".repeat(9));
    expect(bad.status).toBe(400);
    expect(bad.data.error).toMatch(/再写 9 个音.*\n.*一个音高.*\n.*90%/);
    const valid = await submit("1 1 1 1 | 1 1 1 1 | 2 3");
    expect(valid.status).toBe(201);
    const { id, song_id } = valid.data.submission;
    expect((await submit("1 2", song_id)).status).toBe(400);
    const repo = new CommunityRepository(env.DB);
    expect((await repo.listSubmissionsForAdmin("pending")).map((row) => row.id)).toEqual([id]);
    expect(
      (await repo.approveSubmissionsBatch({ submissionIds: [id], now: new Date().toISOString() }))
        .approvedIds,
    ).toEqual([id]);
  });

  it("同作者同乐器并发、换名、改速度和排版不可重复投，允许修订原谱、不同作者及乐器", async () => {
    const { app, env } = setup();
    const register = async (username: string) =>
      (
        await jsonRequest(app, env, "/api/v1/auth/register", {
          method: "POST",
          body: JSON.stringify({ username, password: "password123" }),
        })
      ).cookie;
    const cookie = await register("投稿者甲");
    const submit = (song: object, who = cookie, id?: string) =>
      jsonRequest<SubmitSongResponse & { error: string }>(
        app,
        env,
        "/api/v3/my/songs" + (id ? "/" + id : ""),
        { method: id ? "PUT" : "POST", body: JSON.stringify({ song }) },
        who,
      );
    const results = await Promise.all([submit(SAMPLE_SONG), submit(SAMPLE_SONG)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const { song_id, id } = results.find((r) => r.status === 201)!.data.submission;
    const copy = {
      ...SAMPLE_SONG,
      title: "换个名字",
      bpm: 120,
      sheet: "a S d | F J\nK L - F\tD S A",
    };
    const conflict = await submit(copy);
    expect(conflict.status).toBe(409);
    expect(conflict.data.error).toContain(SAMPLE_SONG.title);
    expect(conflict.data.error).toContain(song_id);
    const repo = new CommunityRepository(env.DB);
    await repo.reviewSubmission({
      submissionId: id,
      decision: "approve",
      reviewNote: null,
      now: new Date().toISOString(),
    });
    // 线上仍有老版本入库的字母谱。
    await env.DB.prepare("UPDATE community_songs SET sheet = ? WHERE id = ?")
      .bind(copy.sheet, song_id)
      .run();
    expect((await submit(SAMPLE_SONG)).status).toBe(409);
    expect((await submit(copy)).status).toBe(409);
    expect((await submit(copy, cookie, song_id)).status).toBe(200);
    expect((await submit(copy, await register("投稿者乙"))).status).toBe(201);
    expect((await submit({ ...copy, instrument: "guitar" })).status).toBe(201);
    const different = await submit({ ...copy, sheet: SAMPLE_SONG.sheet + " 2" });
    expect(different.status).toBe(201);
    expect((await submit(copy, cookie, different.data.submission.song_id)).status).toBe(409);
  });

  it("合奏只关联公开可用的谱，独立修改免审，正文和待审稿各自保留正确的关联", async () => {
    const { app, env } = setup({}, undefined, createMemoryCache());
    const { cookie, data } = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "合奏玩家", password: "password123" }),
    });
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(data.user.id).run();
    const url = "/api/v3/my/songs";
    const submit = <T = SubmitSongResponse>(song: object, id?: string) =>
      jsonRequest<T>(
        app,
        env,
        id ? `${url}/${id}` : url,
        { method: id ? "PUT" : "POST", body: JSON.stringify({ song }) },
        cookie,
      );
    async function approve(id: string) {
      const reviewed = await jsonRequest<AdminReviewResponse>(
        app,
        env,
        `/api/v1/admin/submissions/${id}/review`,
        {
          method: "POST",
          body: JSON.stringify({ decision: "approve" }),
        },
        cookie,
      );
      expect(reviewed.status).toBe(200);
      return reviewed.data.song;
    }
    const builtin = builtInSongs.find((score) => score.instrument === "guitar")!;
    const tile = builtInSongs.find((score) => score.instrument === "music_tiles")!;
    const target = (await submit({ ...SAMPLE_SONG, instrument: "guitar" })).data.submission;
    const links = [{ song_id: target.song_id, offset_beats: -1.5 }];
    const score = { ...SAMPLE_SONG, ensemble: links };
    expect((await submit(score)).status).toBe(400);
    await approve(target.id);
    const original = (await submit(score)).data.submission;
    const id = original.song_id;
    expect((await approve(original.id))?.ensemble).toEqual(links);
    for (const song_id of [id, tile.id, "missing0"]) {
      expect((await submit({ ...score, ensemble: [{ song_id }] }, id)).status).toBe(400);
    }
    const read = async (version = "v3") =>
      (await jsonRequest<PublicSongsResponse>(app, env, `/api/${version}/songs`)).data.songs.find(
        (song) => song.id === id,
      );
    expect((await read())?.ensemble).toEqual(links);
    expect((await read("v2"))?.ensemble).toBeUndefined();
    const updated = [{ song_id: builtin.id, offset_beats: 2 }];
    const pending = await submit({ ...score, title: "新标题", ensemble: updated }, id);
    expect(pending.data.submission.status).toBe("pending");
    expect((await read())?.ensemble).toEqual(links);
    // 旧端覆盖待审稿时不传该字段，须保留待审稿的新搭配。
    const replaced = await submit({ ...SAMPLE_SONG, title: "第二稿" }, id);
    expect(replaced.data.submission.payload.ensemble).toEqual(updated);
    const cleared = await submit<{ song: CommunitySong }>({ ...score, ensemble: [] }, id);
    expect(cleared.data.song.ensemble).toBeUndefined();
    expect((await read())?.ensemble).toBeUndefined();
    const changed = await submit<{ song: CommunitySong }>({ ...score, ensemble: updated }, id);
    expect(changed.data.song.ensemble).toEqual(updated);
    expect((await read())?.ensemble).toEqual(updated);
    expect(await approve(replaced.data.submission.id)).toMatchObject({
      title: "第二稿",
      ensemble: updated,
    });
    const revision = await submit({ ...SAMPLE_SONG, title: "第三稿" }, id);
    expect(revision.data.submission.payload.ensemble).toEqual(updated);
    await approve(revision.data.submission.id);
    const direct = await submit<{ song: CommunitySong }>({ ...score, title: "第三稿" }, id);
    expect(direct.data.song.ensemble).toEqual(links);
    expect((await read())?.ensemble).toEqual(links);
    await jsonRequest(app, env, `${url}/${target.song_id}`, { method: "DELETE" }, cookie);
    expect((await read())?.ensemble).toBeUndefined();
    expect((await submit(score, id)).status).toBe(400);
  });

  it("地砖新投稿和修订都拒绝超速，保留上一次合规的谱面", async () => {
    const { app, env } = setup();
    const { cookie } = await jsonRequest(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "地砖玩家", password: "password123" }),
    });
    const url = "/api/v3/my/songs";
    const song = {
      ...SAMPLE_SONG,
      instrument: "music_tiles",
      sheet: "1 2 | [(15)(26)(37)(41)]",
      bpm: 105,
    };
    const rejected = await jsonRequest<{ error: string }>(
      app,
      env,
      url,
      { method: "POST", body: JSON.stringify({ song }) },
      cookie,
    );
    expect(rejected.status).toBe(400);
    expect(rejected.data.error).toMatch(/第 2 小节.*104 BPM/);

    const accepted = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      url,
      { method: "POST", body: JSON.stringify({ song: { ...song, bpm: 104 } }) },
      cookie,
    );
    expect(accepted.status).toBe(201);
    const revision = await jsonRequest<{ error: string }>(
      app,
      env,
      `${url}/${accepted.data.submission.song_id}`,
      {
        method: "PUT",
        headers: { "Accept-Language": "en" },
        body: JSON.stringify({ song: { ...song, blueprint_codes: ["CN-123"] } }),
      },
      cookie,
    );
    expect(revision.status).toBe(400);
    expect(revision.data.error).toMatch(/bar 2.*104 BPM/);
    const mine = await jsonRequest<CreatorSongsResponse>(app, env, url, {}, cookie);
    expect(mine.data.items).toHaveLength(1);
    expect(mine.data.items[0].latest_submission?.payload.bpm).toBe(104);
  });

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

    // 重复用户名或重复邮箱注册均被拒绝
    const dupReg = await jsonRequest<{ error: string }>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "小布谷", password: "password123", email: "other@qq.com" }),
    });
    expect(dupReg.status).toBe(409);

    const dupEmail = await jsonRequest<{ error: string }>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "新玩家", password: "password123", email: "A@QQ.com" }),
    });
    expect(dupEmail.status).toBe(409);

    const invalidEmail = await jsonRequest<{ error: string }>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "新玩家", password: "password123", email: "bad-address" }),
    });
    expect(invalidEmail.status).toBe(400);
    expect(invalidEmail.data.error).toBe("邮箱格式不正确");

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
    expect(created.data.submission.payload.sheet).toBe("A S D F | J K L - | F D S A |");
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

    // 4. 公开注册一律为普通用户，站长在 D1 授权后，现有会话立即生效。
    const regAdmin = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Yixiaojiu",
        password: "admin-password",
        email: "admin@qq.com",
      }),
    });
    expect(regAdmin.status).toBe(201);
    expect(regAdmin.data.user.role).toBe("user");
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?")
      .bind(regAdmin.data.user.id)
      .run();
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
    const publicAfter = await jsonRequest<PublicSongsResponse>(app, env, "/api/v3/songs");
    expect(publicAfter.data.songs).toHaveLength(1);
    expect(publicAfter.data.songs[0].id).toBe(songId);
    const noDetailRoute = await app.request(`/api/v1/songs/${songId}`, {}, env);
    expect(noDetailRoute.status).toBe(404);

    // 5. 其他创作者无法编辑或下架别人的谱面（403）
    const regOther = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "路人甲",
        password: "password123",
        email: "other2@qq.com",
      }),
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
    const record = `/api/v3/my/songs/${songId}/record`;
    const remove = { method: "DELETE" };
    expect((await jsonRequest(app, env, record, remove)).status).toBe(401);
    expect((await jsonRequest(app, env, record, remove, creatorCookie)).status).toBe(409);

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
    expect(rev2.data.submission.id).not.toBe(rev1.data.submission.id);
    for (const decision of ["approve", "reject"]) {
      const stale = await jsonRequest(
        app,
        env,
        `/api/v1/admin/submissions/${rev1.data.submission.id}/review`,
        { method: "POST", body: JSON.stringify({ decision }) },
        adminCookie,
      );
      expect(stale.status).toBe(409);
    }
    const queue = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      "/api/v1/admin/submissions",
      {},
      adminCookie,
    );
    expect(queue.data.submissions).toHaveLength(1);
    expect(queue.data.submissions[0].current_song).toEqual(publicAfter.data.songs[0]);
    expect(queue.data.submissions[0].payload.title).toBe("测试曲目 v2.1");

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

    // 修订被拒不影响已上架的版本，不能直接删除整份投稿。
    const declined = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v3/my/songs/${songId}`,
      { method: "PUT", body: JSON.stringify({ song: SAMPLE_SONG }) },
      creatorCookie,
    );
    const rejection = await jsonRequest(
      app,
      env,
      `/api/v1/admin/submissions/${declined.data.submission.id}/review`,
      { method: "POST", body: JSON.stringify({ decision: "reject", review_note: "请再修订" }) },
      adminCookie,
    );
    expect(rejection.status).toBe(200);
    expect((await jsonRequest(app, env, record, remove, creatorCookie)).status).toBe(409);

    const revision = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      {
        method: "PUT",
        body: JSON.stringify({ song: SAMPLE_SONG }),
      },
      creatorCookie,
    );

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

    // 支持用邮箱直接重新登录
    const relogin = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "A@qq.com", password: "password123" }),
    });
    expect(relogin.status).toBe(200);

    const takedown = await jsonRequest<{ deleted: boolean; unpublished: boolean }>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      { method: "DELETE" },
      relogin.cookie,
    );
    expect(takedown.status).toBe(200);
    expect(takedown.data.deleted).toBe(true);
    expect(takedown.data.unpublished).toBe(true);

    const emptyAgain = await jsonRequest<PublicSongsResponse>(app, env, "/api/v1/songs");
    expect(emptyAgain.data.songs).toHaveLength(0);
    const afterTakedown = await jsonRequest(
      app,
      env,
      `/api/v1/admin/submissions/${revision.data.submission.id}/review`,
      { method: "POST", body: JSON.stringify({ decision: "approve" }) },
      adminCookie,
    );
    expect(afterTakedown.status).toBe(409);
    const editDeleted = await jsonRequest(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      { method: "PUT", body: JSON.stringify({ song: SAMPLE_SONG }) },
      relogin.cookie,
    );
    expect(editDeleted.status).toBe(409);
    expect((await jsonRequest(app, env, record, remove, regOther.cookie)).status).toBe(403);
    // 第二条删除语句失败时，前面的审核记录删除也必须回滚。
    await env.DB.prepare(
      `CREATE TRIGGER fail_song_delete BEFORE DELETE ON community_songs
       BEGIN SELECT RAISE(ABORT, '模拟删除失败'); END`,
    ).run();
    const repo = new CommunityRepository(env.DB);
    await expect(
      repo.removeCreatorSong({ songId, ownerUserId: relogin.data.user.id }),
    ).rejects.toThrow("模拟删除失败");
    expect(await repo.listSubmissionsForAdmin("all")).toHaveLength(4);
    await env.DB.prepare("DROP TRIGGER fail_song_delete").run();
    expect((await jsonRequest(app, env, record, remove, relogin.cookie)).status).toBe(200);
    expect(
      await env.DB.prepare("SELECT id FROM community_songs WHERE id = ?").bind(songId).first(),
    ).toBeNull();
    for (const version of ["v1", "v3"]) {
      const mine = await jsonRequest<CreatorSongsResponse>(
        app,
        env,
        `/api/${version}/my/songs`,
        {},
        relogin.cookie,
      );
      expect(mine.data.items).toEqual([]);
    }
    const history = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      "/api/v1/admin/submissions?status=all",
      {},
      adminCookie,
    );
    expect(history.data.submissions).toEqual([]);
    await env.DB.prepare("UPDATE users SET role = 'user' WHERE id = ?")
      .bind(regAdmin.data.user.id)
      .run();
    expect((await jsonRequest(app, env, "/api/v1/admin/submissions", {}, adminCookie)).status).toBe(
      403,
    );
  });

  it("撤回和未通过的投稿可删除，重新送审后禁止删除，删除后旧链接不能再改稿", async () => {
    const { app, env } = setup();
    const { cookie } = await jsonRequest(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "投稿玩家", password: "password123" }),
    });
    const url = "/api/v3/my/songs";
    const body = JSON.stringify({ song: SAMPLE_SONG });
    const repo = new CommunityRepository(env.DB);
    for (const action of ["withdraw", "reject"]) {
      const created = await jsonRequest<SubmitSongResponse>(
        app,
        env,
        url,
        { method: "POST", body },
        cookie,
      );
      const { id, song_id } = created.data.submission;
      const path = `${url}/${song_id}`;
      const remove = () => jsonRequest(app, env, `${path}/record`, { method: "DELETE" }, cookie);
      const edit = () => jsonRequest(app, env, path, { method: "PUT", body }, cookie);
      if (action === "reject") {
        await repo.reviewSubmission({
          submissionId: id,
          decision: "reject",
          reviewNote: "改稿",
          now: new Date().toISOString(),
        });
      } else {
        expect((await remove()).status).toBe(409);
        await jsonRequest(app, env, path, { method: "DELETE" }, cookie);
        expect((await edit()).status).toBe(200);
        expect((await remove()).status).toBe(409);
        await jsonRequest(app, env, path, { method: "DELETE" }, cookie);
      }
      expect((await remove()).status).toBe(200);
      expect((await remove()).status).toBe(404);
      expect((await edit()).status).toBe(404);
      const mine = await jsonRequest<CreatorSongsResponse>(app, env, url, {}, cookie);
      expect(mine.data.items).toEqual([]);
    }
    expect(await repo.listSubmissionsForAdmin("all")).toEqual([]);
  });

  it("普通账号最多同时保留 10 条待审核投稿，原地修改草稿不重复计数", async () => {
    const { app, env } = setup();
    const user = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "高产玩家",
        password: "password123",
        email: "prolific@qq.com",
      }),
    });

    let firstSongId = "";
    for (let i = 1; i <= 10; i += 1) {
      const res = await jsonRequest<SubmitSongResponse>(
        app,
        env,
        "/api/v1/my/songs",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            song: { ...SAMPLE_SONG, sheet: SAMPLE_SONG.sheet + " 1".repeat(i), title: `曲目 ${i}` },
          }),
        },
        user.cookie,
      );
      expect(res.status).toBe(201);
      if (i === 1) {
        firstSongId = res.data.submission.song_id;
      }
    }

    // 第 11 条新投稿被 429 拦截
    const eleventh = await jsonRequest<{ error: string }>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: "曲目 11" } }),
      },
      user.cookie,
    );
    expect(eleventh.status).toBe(429);
    expect(eleventh.data.error).toContain("10 条");

    // 原地编辑已有的 pending 草稿依然允许
    const editExisting = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v1/my/songs/${firstSongId}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: "曲目 1（修改版）" } }),
      },
      user.cookie,
    );
    expect(editExisting.status).toBe(200);
  });

  it("并发新建不会超过限额，同一首歌的并发修订只保留一条待审记录", async () => {
    const { app, env } = setup();
    const { cookie } = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: "并发玩家",
        email: "many@example.com",
        password: "password123",
      }),
    });
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        jsonRequest<SubmitSongResponse>(
          app,
          env,
          "/api/v1/my/songs",
          {
            method: "POST",
            body: JSON.stringify({
              song: { ...SAMPLE_SONG, sheet: SAMPLE_SONG.sheet + " 1".repeat(i) },
            }),
          },
          cookie,
        ),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(10);
    expect(results.filter((r) => r.status === 429)).toHaveLength(2);
    const first = results.find((r) => r.status === 201)!.data.submission;
    const edits = await Promise.all(
      [1, 2].map(() =>
        jsonRequest<SubmitSongResponse>(
          app,
          env,
          `/api/v1/my/songs/${first.song_id}`,
          { method: "PUT", body: JSON.stringify({ song: first.payload }) },
          cookie,
        ),
      ),
    );
    expect(edits[0].data.submission.id).not.toBe(edits[1].data.submission.id);
    const repo = new CommunityRepository(env.DB);
    const queue = await repo.listSubmissionsForAdmin("pending");
    expect(queue).toHaveLength(10);
    expect(queue.filter((s) => s.song_id === first.song_id)).toHaveLength(1);
  });

  it("审核 100 条列表含鉴权只查询两次，失败的发布和下架整批回滚", async () => {
    const { app, env } = setup();
    const {
      cookie,
      data: { user },
    } = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: "审核员",
        email: "batch@example.com",
        password: "password123",
      }),
    });
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(user.id).run();
    await env.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<100)
        INSERT INTO song_submissions(id,song_id,owner_user_id,action,title,bpm,sheet,created_at)
        SELECT 'sub_'||i,'song_'||i,?,'create','测试',100,'A S |','2026-12-12' FROM n`,
    )
      .bind(user.id)
      .run();
    const prepare = vi.spyOn(env.DB, "prepare");
    const queue = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      "/api/v1/admin/submissions",
      {},
      cookie,
    );
    expect(queue.data.submissions).toHaveLength(100);
    expect(prepare).toHaveBeenCalledTimes(2);
    const all = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      "/api/v1/admin/submissions?status=all",
      {},
      cookie,
    );
    expect(all.data.submissions[0].id).toBe("sub_100");
    expect(all.data.submissions.at(-1)?.id).toBe("sub_1");
    expect(prepare).toHaveBeenCalledTimes(4);
    prepare.mockRestore();

    const repo = new CommunityRepository(env.DB);
    const review = {
      submissionId: "sub_1",
      decision: "approve" as const,
      reviewNote: null,
      now: "2026-12-12T01:00:00.000Z",
    };
    await env.DB.prepare(
      `CREATE TRIGGER fail_review BEFORE UPDATE OF status ON song_submissions
      BEGIN SELECT RAISE(ABORT, '模拟写入失败'); END`,
    ).run();
    await expect(repo.reviewSubmission(review)).rejects.toThrow("模拟写入失败");
    expect(await repo.findPublishedSong("song_1")).toBeNull();
    await env.DB.prepare("DROP TRIGGER fail_review").run();
    const results = await Promise.all([
      repo.reviewSubmission(review),
      repo.reviewSubmission(review),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const draft = await repo.submitSong({
      songId: "song_1",
      ownerUserId: user.id,
      payload: { title: "新稿", bpm: 90, sheet: "A S |" },
      now: review.now,
      maxPending: null,
    });
    expect(draft.ok).toBe(true);
    await env.DB.prepare(
      `CREATE TRIGGER fail_delete BEFORE UPDATE OF status ON song_submissions
      BEGIN SELECT RAISE(ABORT, '模拟下架失败'); END`,
    ).run();
    await expect(repo.takedownByAdmin("song_1", review.now)).rejects.toThrow("模拟下架失败");
    expect(await repo.findPublishedSong("song_1")).not.toBeNull();
    await env.DB.prepare("DROP TRIGGER fail_delete").run();
    expect(await repo.takedownByAdmin("song_1", review.now)).toBe(true);
    expect((await repo.listSubmissionsForAdmin("rejected"))[0].current_song).toBeNull();
    expect(await repo.takedownByAdmin("song_2", review.now)).toBe(false);
    expect(await repo.listSubmissionsForAdmin("pending")).toHaveLength(99);
  });

  it("管理员可批量通过当前待审列表并安全跳过失效/不存在的 ID，新到投稿不受影响", async () => {
    const { app, env } = setup();

    const creator = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "batch_author", password: "password123" }),
    });
    const admin = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "batch_admin", password: "password123" }),
    });
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?")
      .bind(admin.data.user.id)
      .run();

    const sub1 = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          song: { ...SAMPLE_SONG, sheet: SAMPLE_SONG.sheet.repeat(2), title: "批量曲目一" },
        }),
      },
      creator.cookie,
    );
    const sub2 = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          song: { ...SAMPLE_SONG, sheet: SAMPLE_SONG.sheet.repeat(3), title: "批量曲目二" },
        }),
      },
      creator.cookie,
    );
    const sub3 = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      "/api/v1/my/songs",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: "新到达未选曲目三" } }),
      },
      creator.cookie,
    );

    // 普通用户无权调用
    const forbidden = await jsonRequest<{ error: string }>(
      app,
      env,
      "/api/v1/admin/submissions/approve-batch",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submission_ids: [sub1.data.submission.id] }),
      },
      creator.cookie,
    );
    expect(forbidden.status).toBe(403);

    // 空列表返回 400
    const bad = await jsonRequest<{ error: string }>(
      app,
      env,
      "/api/v1/admin/submissions/approve-batch",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submission_ids: [] }),
      },
      admin.cookie,
    );
    expect(bad.status).toBe(400);

    // 批量通过 sub1 + sub2 + 一个不存在的 ID；sub3 未包含在请求中应保持 pending
    const reads = vi.spyOn(CommunityRepository.prototype, "listPublishedSongs");
    const writes = vi.spyOn(env.SONGS_CACHE, "put");
    const batch = await jsonRequest<AdminBatchApproveResponse>(
      app,
      env,
      "/api/v1/admin/submissions/approve-batch",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submission_ids: [
            sub1.data.submission.id,
            sub2.data.submission.id,
            sub1.data.submission.id,
            "sub_missing",
          ],
        }),
      },
      admin.cookie,
    );
    expect(batch.status).toBe(200);
    expect(batch.data.approved_ids).toEqual([sub1.data.submission.id, sub2.data.submission.id]);
    expect(batch.data.skipped_ids).toEqual(["sub_missing"]);

    const published = await jsonRequest<PublicSongsResponse>(app, env, "/api/v2/songs");
    expect(reads).toHaveBeenCalledTimes(1);
    reads.mockRestore();
    expect(writes).toHaveBeenCalledTimes(3);
    expect(published.data.songs.map((song) => song.title).sort()).toEqual([
      "批量曲目一",
      "批量曲目二",
    ]);

    const remainingPending = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      "/api/v1/admin/submissions?status=pending",
      {},
      admin.cookie,
    );
    expect(remainingPending.data.submissions).toHaveLength(1);
    expect(remainingPending.data.submissions[0].id).toBe(sub3.data.submission.id);
  });
});
