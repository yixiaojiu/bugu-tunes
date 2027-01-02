import type { AuthResponse, SubmitSongResponse } from "@bugu-tunes/shared";
import { describe, expect, it, vi } from "vitest";
import type { ReviewProvider, ReviewScore } from "./ai-review";
import { CommunityRepository } from "./repository";
import { runReview } from "./review-worker";
import { jsonRequest, SAMPLE_SONG, setup } from "./test-helpers/api-test-utils";

function reply(rows: unknown[], finish_reason = "stop") {
  return Response.json({
    choices: [{ finish_reason, message: { content: JSON.stringify(rows) } }],
  });
}

async function fixture() {
  const model = vi.fn<(scores: ReviewScore[]) => Promise<Response>>();
  const cards = vi.fn(async (_content: string) => Response.json({ code: 0 }));
  const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
    if (url === "https://accounts.feishu.cn/oauth/v3/token") {
      return Response.json({ code: 0, access_token: "test", expires_in: 7200 });
    }
    if (url === "https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id") {
      return cards(JSON.parse(String(init?.body)).content);
    }
    const request = JSON.parse(String(init?.body));
    return model(JSON.parse(request.messages[1].content));
  });
  const { app, env } = setup(
    {
      AI_REVIEW_ENABLED: "true",
      FEISHU_APP_ID: "ai-test",
      FEISHU_APP_SECRET: "secret",
      FEISHU_CHAT_ID: "test",
    },
    fetchImpl,
  );
  const providers: ReviewProvider[] = [
    {
      baseUrl: "https://gateway.example.test/v1",
      model: "mock-review-model",
      apiKey: "mock-key",
      timeoutMs: 30000,
    },
    {
      baseUrl: "https://fallback.example.test/v1",
      model: "mock-fallback",
      apiKey: "fallback-key",
      timeoutMs: 21000,
    },
    {
      baseUrl: "https://backup.example.test/v1",
      model: "mock-backup",
      apiKey: "backup-key",
      timeoutMs: 15000,
    },
  ];
  const worker = {
    DB: env.DB,
    SONGS_CACHE: env.SONGS_CACHE,
    AI_REVIEW_PROVIDERS: JSON.stringify(providers),
    FEISHU_APP_ID: "ai-test",
    FEISHU_APP_SECRET: "secret",
    FEISHU_CHAT_ID: "test",
  };
  const repo = new CommunityRepository(env.DB);
  const { cookie } = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ username: "审核测试", password: "password123" }),
  });
  async function submit(i: number, id?: string, repeat = i) {
    const result = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      id ? `/api/v3/my/songs/${id}` : "/api/v3/my/songs",
      {
        method: id ? "PUT" : "POST",
        body: JSON.stringify({
          song: {
            ...SAMPLE_SONG,
            title: `样例${i}`,
            sheet: SAMPLE_SONG.sheet + " 1".repeat(repeat),
          },
        }),
      },
      cookie,
    );
    expect(result.status).toBe(id ? 200 : 201);
    return result.data.submission;
  }
  return {
    providers,
    worker,
    model,
    cards,
    fetchImpl,
    repo,
    submit,
    run: () => runReview(worker, fetchImpl),
  };
}

describe("定时批量审核", () => {
  it("当前版 3 人满 7 天才提醒，已读仍提醒，已处理和旧版不提醒，发送成功只提醒一次", async () => {
    const { worker, repo, submit, run, cards, model } = await fixture();
    const active = await submit(1);
    const fixed = await submit(2);
    const old = await submit(3);
    const twoPlayers = await submit(4);
    const start = "2026-01-01T00:00:00.000Z";
    for (const player of ["one", "two", "three"]) {
      await worker.DB.prepare(
        "INSERT INTO users(id,username,username_lower,password_hash,created_at) VALUES(?,?,?,?,?)",
      )
        .bind(player, player, player, "test", start)
        .run();
    }
    for (const submission of [active, fixed, old, twoPlayers]) {
      await repo.reviewSubmission({
        submissionId: submission.id,
        decision: "approve",
        reviewNote: null,
        now: start,
      });
      const song = (await repo.findPublishedSong(submission.song_id))!;
      const reporters = submission === twoPlayers ? ["one", "two", "one"] : ["one", "two", "three"];
      for (const reporter of reporters) {
        await repo.addSongReport(
          { id: song.id, title: song.title, owner: song.owner_user_id, version: start },
          reporter,
          { song_id: song.id, reason: "rhythm" },
          start,
        );
      }
      const [report] = await repo.listReports({ songId: song.id });
      await repo.updateReport(
        song.owner_user_id,
        report.last_id,
        submission === fixed ? "resolved" : "read",
      );
    }
    await worker.DB.prepare("UPDATE community_songs SET updated_at = ? WHERE id = ?")
      .bind("2026-01-03", old.song_id)
      .run();
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-01-07T23:59:59Z"));
      await run();
      expect(cards).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      cards.mockResolvedValueOnce(Response.json({ code: 1 }));
      await Promise.all([run(), run()]);
      expect(cards).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(15 * 60_000);
      await run();
      vi.advanceTimersByTime(15 * 60_000);
      await run();
      expect(cards).toHaveBeenCalledTimes(2);
      expect(cards.mock.calls[1][0]).toContain(`/admin?song_id=${active.song_id}#reports`);
      expect(model).not.toHaveBeenCalled();
      expect(await repo.findPublishedSong(active.song_id)).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it("无稿不调用，三份投稿按版本匹配逆序结果，统一通知人工并刷新公开曲库", async () => {
    const { run, model, cards, fetchImpl, repo, worker, submit } = await fixture();
    await run();
    const [a, b, c] = await Promise.all([submit(1), submit(2), submit(3)]);
    expect(fetchImpl).not.toHaveBeenCalled();
    const writes = vi.spyOn(worker.SONGS_CACHE, "put");
    model.mockResolvedValueOnce(
      reply([
        { id: c.id, decision: "manual", reason: "需要了解练习用途" },
        { id: b.id, decision: "reject", reason: "请补充后半段的旋律变化" },
        { id: a.id, decision: "approve" },
      ]),
    );
    await Promise.all([run(), run()]);
    await run();
    expect(model).toHaveBeenCalledTimes(1);
    const input = model.mock.calls[0][0];
    expect(input).toHaveLength(3);
    expect(input.find((s) => s.id === a.id)).toEqual({
      id: a.id,
      instrument: "recorder",
      bpm: 110,
      sheet: a.payload.sheet,
      linked: 0,
    });
    expect(writes).toHaveBeenCalledTimes(3);
    const v3 = writes.mock.calls.find(([key]) => key === "v3")!;
    expect(JSON.parse(String(v3[1])).songs).toMatchObject([{ id: a.song_id }]);
    expect(await repo.findPublishedSong(a.song_id)).toMatchObject({ title: "样例1" });
    expect(await repo.findPublishedSong(b.song_id)).toBeNull();
    expect(await repo.listSubmissionsForAdmin("rejected")).toHaveLength(0);
    expect(await repo.listSubmissionsForAdmin("pending", b.song_id)).toMatchObject([
      { id: b.id, review_note: "已转人工复核", reviewed_at: null },
    ]);
    expect(cards).toHaveBeenCalledTimes(1);
    expect(cards.mock.calls[0][0]).toContain("请补充后半段的旋律变化");
    expect(cards.mock.calls[0][0]).toContain("需要了解练习用途");
    expect(cards.mock.calls[0][0]).not.toContain("样例1");
    const changed = await submit(4, c.song_id);
    expect(changed.review_note).toBeNull();
    model.mockResolvedValueOnce(reply([{ id: changed.id, decision: "approve" }]));
    await run();
    expect(await repo.findPublishedSong(c.song_id)).toMatchObject({ title: "样例4" });
  });

  it("AI 建议驳回修订时保留已上架版本，人工通过后才更新", async () => {
    const { run, model, cards, repo, submit } = await fixture();
    const original = await submit(1);
    model.mockResolvedValueOnce(reply([{ id: original.id, decision: "approve" }]));
    await run();

    const revision = await submit(2, original.song_id);
    model.mockResolvedValueOnce(
      reply([{ id: revision.id, decision: "reject", reason: "乐句重复" }]),
    );
    await run();
    await run();
    expect(model).toHaveBeenCalledTimes(2);
    expect(cards).toHaveBeenCalledTimes(1);
    expect(await repo.findPublishedSong(original.song_id)).toMatchObject({ title: "样例1" });
    expect(await repo.listSubmissionsForAdmin("pending")).toMatchObject([
      { id: revision.id, review_note: "已转人工复核", reviewed_at: null },
    ]);

    await repo.reviewSubmission({
      submissionId: revision.id,
      decision: "approve",
      reviewNote: null,
      now: new Date().toISOString(),
    });
    expect(await repo.findPublishedSong(original.song_id)).toMatchObject({ title: "样例2" });
  });

  it("模型返回前已被修改、撤回、人工处理的旧版本全部失效", async () => {
    const { run, model, cards, repo, submit } = await fixture();
    const a = await submit(1);
    const b = await submit(2);
    const c = await submit(3);
    model.mockImplementationOnce(async () => {
      await submit(4, a.song_id);
      await repo.takedownByOwner({
        songId: b.song_id,
        ownerUserId: b.owner_user_id,
        now: new Date().toISOString(),
      });
      await repo.reviewSubmission({
        submissionId: c.id,
        decision: "reject",
        reviewNote: "人工",
        now: new Date().toISOString(),
      });
      return reply([
        { id: a.id, decision: "approve" },
        { id: b.id, decision: "manual", reason: "不确定" },
        { id: c.id, decision: "approve" },
      ]);
    });
    await run();
    expect(cards).not.toHaveBeenCalled();
    expect(await repo.listSubmissionsForAdmin("approved")).toHaveLength(0);
    expect(await repo.listSubmissionsForAdmin("pending")).toMatchObject([
      { payload: { title: "样例4" } },
    ]);
    expect(await repo.listSubmissionsForAdmin("rejected", c.song_id)).toMatchObject([
      { review_note: "人工" },
    ]);
  });

  it("重复、遗漏、空理由及非法结果均不放行，不影响有效项", async () => {
    const { run, model, cards, repo, submit } = await fixture();
    const [a, b, c, d, e] = await Promise.all([1, 2, 3, 4, 5].map((i) => submit(i)));
    model.mockResolvedValueOnce(
      reply([
        { id: a.id, decision: "approve" },
        { id: a.id, decision: "approve" },
        { id: b.id, decision: "reject", reason: " " },
        { id: c.id, decision: "unknown" },
        { id: "other", decision: "approve" },
        { id: e.id, decision: "approve" },
      ]),
    );
    model.mockImplementation(async () => new Response(null, { status: 403 }));
    await run();
    expect(model).toHaveBeenCalledTimes(3);
    expect(model.mock.calls[1][0]).toHaveLength(4);
    expect(model.mock.calls[2]).toEqual(model.mock.calls[1]);
    expect(await repo.listSubmissionsForAdmin("pending")).toHaveLength(4);
    expect(await repo.listSubmissionsForAdmin("approved")).toMatchObject([{ id: e.id }]);
    expect(cards).toHaveBeenCalledTimes(1);
    expect(cards.mock.calls[0][0]).toContain(d.song_id);
  });

  it("主模型 503、第二个模型读取超时后，按配置顺序和各自的密钥、超时审核原批次", async () => {
    const { run, model, fetchImpl, cards, repo, submit } = await fixture();
    const a = await submit(1);
    const b = await submit(2);
    const interrupted = new Response();
    vi.spyOn(interrupted, "text").mockRejectedValueOnce(
      new DOMException("timeout", "TimeoutError"),
    );
    model
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(interrupted)
      .mockResolvedValueOnce(reply([a, b].map(({ id }) => ({ id, decision: "approve" }))));
    const timeout = vi.spyOn(AbortSignal, "timeout");
    try {
      await run();
      await run();
      expect(timeout.mock.calls).toEqual([[30000], [21000], [15000]]);
    } finally {
      timeout.mockRestore();
    }
    expect(
      fetchImpl.mock.calls.map(([url, init]) => [
        url,
        JSON.parse(String(init?.body)).model,
        new Headers(init?.headers).get("Authorization"),
        init?.redirect,
      ]),
    ).toEqual([
      [
        "https://gateway.example.test/v1/chat/completions",
        "mock-review-model",
        "Bearer mock-key",
        "manual",
      ],
      [
        "https://fallback.example.test/v1/chat/completions",
        "mock-fallback",
        "Bearer fallback-key",
        "manual",
      ],
      [
        "https://backup.example.test/v1/chat/completions",
        "mock-backup",
        "Bearer backup-key",
        "manual",
      ],
    ]);
    expect(model.mock.calls[1]).toEqual(model.mock.calls[0]);
    expect(model.mock.calls[2]).toEqual(model.mock.calls[0]);
    expect(cards).not.toHaveBeenCalled();
    expect(await repo.listSubmissionsForAdmin("approved")).toHaveLength(2);
  });

  it.each([302, 400, 401, 403, 408, 418, 429, 500, "network"])(
    "通道失败 %s 后第一备用成功就停止",
    async (failure) => {
      const { run, model, repo, submit, cards } = await fixture();
      const a = await submit(1);
      if (typeof failure === "number")
        model.mockResolvedValueOnce(new Response("Forbidden", { status: failure }));
      else model.mockRejectedValueOnce(new TypeError("network"));
      model.mockResolvedValueOnce(reply([{ id: a.id, decision: "approve" }]));
      await run();
      expect(model).toHaveBeenCalledTimes(2);
      expect(model.mock.calls[1]).toEqual(model.mock.calls[0]);
      expect(cards).not.toHaveBeenCalled();
      expect(await repo.findPublishedSong(a.song_id)).not.toBeNull();
    },
  );

  it("403 无论响应体如何都顺延，最后一个通道仍可完成审核", async () => {
    const { run, model, cards, repo, submit } = await fixture();
    const a = await submit(1);
    model
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(Response.json({ error: { code: "unknown" } }, { status: 403 }))
      .mockResolvedValueOnce(reply([{ id: a.id, decision: "approve" }]));
    await run();
    expect(model).toHaveBeenCalledTimes(3);
    expect(cards).not.toHaveBeenCalled();
    expect(await repo.findPublishedSong(a.song_id)).not.toBeNull();
  });

  it.each([
    () => new Response("bad gateway"),
    () => Response.json({ choices: [] }),
    () => Response.json({ choices: [{ finish_reason: "stop", message: { content: "invalid" } }] }),
    () => Response.json({ choices: [{ finish_reason: "stop", message: { content: "{}" } }] }),
    () => reply([], "length"),
    () => reply([]),
  ])("200 但没有有效结论时顺延（%#）", async (badReply) => {
    const { run, model, cards, repo, submit } = await fixture();
    const a = await submit(1);
    model
      .mockResolvedValueOnce(badReply())
      .mockResolvedValueOnce(reply([{ id: a.id, decision: "approve" }]));
    await run();
    expect(model).toHaveBeenCalledTimes(2);
    expect(cards).not.toHaveBeenCalled();
    expect(await repo.findPublishedSong(a.song_id)).not.toBeNull();
  });

  it("仅重试缺失的项，已通过、人工和驳回建议不再交给下个模型", async () => {
    const { run, model, cards, repo, submit } = await fixture();
    const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map((i) => submit(i)));
    model
      .mockResolvedValueOnce(
        reply([
          { id: a.id, decision: "approve" },
          { id: b.id, decision: "manual", reason: "待确认" },
          { id: c.id, decision: "reject", reason: "请检查" },
        ]),
      )
      .mockResolvedValueOnce(
        reply([
          { id: b.id, decision: "approve" },
          { id: d.id, decision: "approve" },
        ]),
      );
    await run();
    expect(model).toHaveBeenCalledTimes(2);
    expect(model.mock.calls[1][0].map((row) => row.id)).toEqual([d.id]);
    expect(await repo.listSubmissionsForAdmin("approved")).toHaveLength(2);
    expect(cards.mock.calls[0][0]).toContain("待确认");
    expect(cards.mock.calls[0][0]).toContain("请检查");
  });

  it("无效配置不领取投稿或暴露密钥，修正为单个模型后可直接审核", async () => {
    const { run, worker, providers, model, submit, fetchImpl } = await fixture();
    const a = await submit(1);
    worker.AI_REVIEW_PROVIDERS = "secret-not-json";
    await expect(run()).rejects.toThrow(/^AI_REVIEW_PROVIDERS 不是有效的 JSON$/);
    worker.AI_REVIEW_PROVIDERS = "[]";
    await expect(run()).rejects.toThrow("至少需要一个模型");
    for (const invalid of [{ apiKey: "" }, { timeoutMs: 0 }, { baseUrl: "" }, { model: "" }]) {
      worker.AI_REVIEW_PROVIDERS = JSON.stringify([providers[0], { ...providers[1], ...invalid }]);
      await expect(run()).rejects.toThrow("第 2 项配置无效");
    }
    expect(fetchImpl).not.toHaveBeenCalled();
    worker.AI_REVIEW_PROVIDERS = JSON.stringify([providers[2]]);
    model.mockResolvedValueOnce(reply([{ id: a.id, decision: "approve" }]));
    await run();
    expect(model).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe("https://backup.example.test/v1/chat/completions");
  });

  it("三个模型均不可用，飞书失败下轮只补发通知", async () => {
    const { run, model, cards, repo, submit } = await fixture();
    const a = await submit(1);
    model.mockResolvedValue(new Response(null, { status: 503 }));
    cards.mockResolvedValueOnce(Response.json({ code: 1 }));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      await expect(run()).rejects.toThrow("飞书复核通知未送达");
      vi.advanceTimersByTime(15 * 60_000);
      await run();
      vi.advanceTimersByTime(15 * 60_000);
      await run();
      expect(model).toHaveBeenCalledTimes(3);
      expect(cards).toHaveBeenCalledTimes(2);
      expect(cards.mock.calls[0][0]).toContain("HTTP 503");
      expect(await repo.listSubmissionsForAdmin("pending")).toMatchObject([
        { id: a.id, review_note: "已转人工复核" },
      ]);
    } finally {
      vi.useRealTimers();
      log.mockRestore();
    }
  });

  it("长谱不截断，按总长度拆批，所有通道截断后整批转人工", async () => {
    const { run, model, cards, repo, submit } = await fixture();
    const a = await submit(1, undefined, 5100);
    const b = await submit(2, undefined, 5200);
    model.mockImplementation(async (scores) =>
      reply(
        scores.map(({ id }) => ({ id, decision: "approve" })),
        "length",
      ),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await run();
      expect(model).toHaveBeenCalledTimes(6);
      expect(model.mock.calls.flatMap(([scores]) => scores.map((s) => s.sheet)).sort()).toEqual(
        [a.payload.sheet, b.payload.sheet].flatMap((sheet) => [sheet, sheet, sheet]).sort(),
      );
      expect(cards).toHaveBeenCalledTimes(1);
      expect(await repo.listSubmissionsForAdmin("pending")).toHaveLength(2);
    } finally {
      log.mockRestore();
    }
  });
});
