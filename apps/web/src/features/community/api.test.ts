import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveApiConfig } from "./api";

describe("resolveApiConfig", () => {
  it("空值时关闭 API", () => {
    expect(resolveApiConfig(undefined)).toEqual({ enabled: false, baseUrl: "" });
    expect(resolveApiConfig("   ")).toEqual({ enabled: false, baseUrl: "" });
  });

  it("传入 / 时启用同域相对路径模式", () => {
    expect(resolveApiConfig("/")).toEqual({ enabled: true, baseUrl: "" });
  });

  it("传入完整地址时去掉末尾斜杠", () => {
    expect(resolveApiConfig("http://localhost:8787/")).toEqual({
      enabled: true,
      baseUrl: "http://localhost:8787",
    });
    expect(resolveApiConfig("https://api.bugu-tunes.yixiaojiu.top///")).toEqual({
      enabled: true,
      baseUrl: "https://api.bugu-tunes.yixiaojiu.top",
    });
  });
});

describe("社区 API", () => {
  const key = "bugu-tunes:auth-hint";
  const user = { id: "u1", username: "创作者", role: "user", created_at: "2026-12-12T00:00:00Z" };

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "/");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-12T00:00:00Z"));
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", { cookie: "" });
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (name: string) => storage.get(name) ?? null,
      setItem: (name: string, value: string) => storage.set(name, value),
      removeItem: (name: string) => storage.delete(name),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("标记已读或已处理后刷新作者缓存，管理员可筛选反馈", async () => {
    const { fetchMySongs, updateSongReport, adminListReports } = await import("./api");
    const fetch = vi.fn(async () => Response.json({ items: [], reports: [] }));
    vi.stubGlobal("fetch", fetch);
    await fetchMySongs("owner");
    await updateSongReport(7, "read");
    await fetchMySongs("owner");
    await updateSongReport(7, "resolved");
    await fetchMySongs("owner");
    await adminListReports("id/1");
    await adminListReports("");
    expect(fetch.mock.calls).toMatchObject([
      ["/api/v3/my/songs", {}],
      ["/api/v1/my/song-reports/7", { method: "PATCH", body: '{"status":"read"}' }],
      ["/api/v3/my/songs", {}],
      ["/api/v1/my/song-reports/7", { method: "PATCH", body: '{"status":"resolved"}' }],
      ["/api/v3/my/songs", {}],
      ["/api/v1/admin/song-reports?song_id=id%2F1", {}],
      ["/api/v1/admin/song-reports", {}],
    ]);
  });

  it("反馈、曲谱 ID 定位和退回修改直接使用当前会话，无额外账号请求", async () => {
    const { reportSong, adminListSubmissions, adminRequestChanges } = await import("./api");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ sent: true }))
      .mockResolvedValueOnce(Response.json({ submissions: [] }))
      .mockResolvedValueOnce(Response.json({ unpublished: true }));
    vi.stubGlobal("fetch", fetch);
    const report = { song_id: "abc", reason: "rhythm" as const, description: "第 4 小节" };
    await reportSong(report);
    await adminListSubmissions("all", "abc");
    const changes = { updated_at: "2026-12-12T00:00:00Z", review_note: "请修改节奏" };
    await adminRequestChanges("abc", changes);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "/api/v1/song-reports",
      "/api/v1/admin/submissions?status=all&song_id=abc",
      "/api/v1/admin/songs/abc/request-changes",
    ]);
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: "POST",
      credentials: "include",
      body: JSON.stringify(report),
    });
    expect(fetch.mock.calls[2][1]).toMatchObject({
      method: "POST",
      credentials: "include",
      body: JSON.stringify(changes),
    });
  });

  it("语言切换仅改变已有账号请求的请求头，曲库缓存继续复用", async () => {
    const { i18n } = await import("@/i18n");
    const { fetchCommunitySongs, fetchMySongs } = await import("./api");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { songs: [], generated_at: "2026-12-12T00:00:00.000Z" },
          { headers: { Expires: "Sat, 12 Dec 2026 00:15:00 GMT" } },
        ),
      )
      .mockResolvedValueOnce(Response.json({ items: [] }));
    vi.stubGlobal("fetch", fetch);
    await fetchCommunitySongs();
    await i18n.changeLanguage("ja");
    await fetchMySongs(user.id);
    await i18n.changeLanguage("en");
    await fetchMySongs(user.id);
    await fetchCommunitySongs();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/v3/my/songs", {
      credentials: "include",
      headers: { "Accept-Language": "ja" },
    });
  });

  it("公开曲库合并请求，沿用服务端 60 秒有效期，过期由浏览器校验 ETag", async () => {
    const { fetchCommunitySongs, findCommunitySongById } = await import("./api");
    vi.setSystemTime(new Date("2026-12-12T00:14:00Z"));
    const song = { id: "abc", title: "初稿" };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { songs: [song] },
          {
            headers: { Expires: "Sat, 12 Dec 2026 00:15:00 GMT" },
          },
        ),
      )
      .mockResolvedValueOnce(
        Response.json(
          { songs: [song] },
          {
            headers: { Expires: "Sat, 12 Dec 2026 00:16:00 GMT" },
          },
        ),
      )
      .mockResolvedValueOnce(
        Response.json({ songs: [] }, { headers: { Expires: "Sat, 12 Dec 2026 00:17:00 GMT" } }),
      );
    vi.stubGlobal("fetch", fetch);
    const [songs, found] = await Promise.all([fetchCommunitySongs(), findCommunitySongById("abc")]);
    expect(songs).toEqual([song]);
    expect(found).toEqual(song);
    vi.advanceTimersByTime(59999);
    expect(await fetchCommunitySongs()).toEqual([song]);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(await fetchCommunitySongs()).toEqual([song]);
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/v3/songs", { cache: "default" });
    vi.advanceTimersByTime(59999);
    expect(await fetchCommunitySongs()).toEqual([song]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await fetchCommunitySongs({ force: true })).toEqual([]);
    expect(fetch).toHaveBeenNthCalledWith(3, "/api/v3/songs", { cache: "reload" });
  });

  it("刷新投稿后，原标签页能直接打开新上架的谱面，修订只展示已过审版本", async () => {
    const { fetchCommunitySongs, fetchMySongs, findCommunitySongById } = await import("./api");
    const song = { id: "abc", title: "初版", updated_at: "2026-12-12T00:01:00.000Z" };
    const revision = { ...song, title: "修订", updated_at: "2026-12-12T00:02:00.000Z" };
    const pending = { status: "pending", payload: { title: "待审稿" } };
    const item = { song_id: song.id, song: null, deleted: false, latest_submission: pending };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { songs: [], generated_at: "2026-12-12T00:00:00.000Z" },
          { headers: { Expires: "Sat, 12 Dec 2026 00:15:00 GMT" } },
        ),
      )
      .mockResolvedValueOnce(Response.json({ items: [item] }))
      .mockResolvedValueOnce(Response.json({ items: [{ ...item, song }] }))
      .mockResolvedValueOnce(Response.json({ items: [{ ...item, song: revision }] }))
      .mockResolvedValueOnce(Response.json({ items: [{ ...item, deleted: true }] }));
    vi.stubGlobal("fetch", fetch);
    await fetchCommunitySongs();
    await fetchMySongs(user.id);
    expect(await findCommunitySongById(song.id)).toBeNull();
    await fetchMySongs(user.id, { force: true });
    expect(await findCommunitySongById(song.id)).toEqual(song);
    await fetchMySongs(user.id, { force: true });
    expect(await fetchCommunitySongs()).toEqual([revision]);
    await fetchMySongs(user.id, { force: true });
    expect(await findCommunitySongById(song.id)).toBeNull();
    expect(fetch.mock.calls.filter(([url]) => url === "/api/v3/songs")).toHaveLength(1);
  });

  it("作者刷新后立即隐藏退回的谱面，过期的退回记录不影响后续重新上架", async () => {
    const { fetchCommunitySongs, fetchMySongs } = await import("./api");
    const feed = (updated_at: string) =>
      Response.json(
        { songs: [{ id: "abc", updated_at }], generated_at: updated_at },
        { headers: { Expires: "Sat, 12 Dec 2026 00:15:00 GMT" } },
      );
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(feed("2026-12-12T00:01:00Z"))
      .mockResolvedValueOnce(
        Response.json({
          items: [
            {
              song_id: "abc",
              song: null,
              deleted: false,
              latest_submission: {
                status: "rejected",
                action: "update",
                reviewed_at: "2026-12-12T00:02:00Z",
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(feed("2026-12-12T00:03:00Z"));
    vi.stubGlobal("fetch", fetch);
    await fetchCommunitySongs();
    await fetchMySongs(user.id);
    expect(await fetchCommunitySongs()).toEqual([]);
    expect(await fetchCommunitySongs({ force: true })).toHaveLength(1);
  });

  it("先打开我的投稿，再读到浏览器旧曲库时补上新歌，不恢复已从新曲库下架的歌", async () => {
    const { fetchCommunitySongs, fetchMySongs, findCommunitySongById } = await import("./api");
    const song = { id: "abc", title: "新歌", updated_at: "2026-12-12T00:01:00.000Z" };
    const headers = { Expires: "Sat, 12 Dec 2026 00:15:00 GMT" };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: [{ song_id: song.id, song, deleted: false }] }))
      .mockResolvedValueOnce(
        Response.json({ songs: [], generated_at: "2026-12-12T00:00:00.000Z" }, { headers }),
      )
      .mockResolvedValueOnce(
        Response.json({ songs: [], generated_at: "2026-12-12T00:02:00.000Z" }, { headers }),
      );
    vi.stubGlobal("fetch", fetch);
    await fetchMySongs(user.id);
    expect(await findCommunitySongById(song.id)).toEqual(song);
    expect(await fetchCommunitySongs({ force: true })).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("手动刷新后，晚到的旧投稿响应不能把已下架的歌补回曲库", async () => {
    const { fetchCommunitySongs, fetchMySongs } = await import("./api");
    const song = { id: "abc", updated_at: "2026-12-12T00:01:00.000Z" };
    let complete!: (response: Response) => void;
    const old = new Promise<Response>((resolve) => {
      complete = resolve;
    });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { songs: [], generated_at: "2026-12-12T00:00:00.000Z" },
          { headers: { Expires: "Sat, 12 Dec 2026 00:15:00 GMT" } },
        ),
      )
      .mockReturnValueOnce(old)
      .mockResolvedValueOnce(
        Response.json({ items: [{ song_id: song.id, song: null, deleted: true }] }),
      );
    vi.stubGlobal("fetch", fetch);
    await fetchCommunitySongs();
    const first = fetchMySongs(user.id);
    await fetchMySongs(user.id, { force: true });
    complete(Response.json({ items: [{ song_id: song.id, song, deleted: false }] }));
    await first;
    expect(await fetchCommunitySongs()).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("下架前已发出的请求晚到时不能写回旧曲库", async () => {
    const { fetchCommunitySongs, takedownMySong } = await import("./api");
    let complete!: (response: Response) => void;
    const old = new Promise<Response>((resolve) => {
      complete = resolve;
    });
    const fetch = vi
      .fn()
      .mockReturnValueOnce(old)
      .mockResolvedValueOnce(Response.json({ deleted: true, unpublished: true }))
      .mockResolvedValueOnce(
        Response.json({ songs: [] }, { headers: { Expires: "Sat, 12 Dec 2026 00:45:00 GMT" } }),
      );
    vi.stubGlobal("fetch", fetch);
    const stale = fetchCommunitySongs();
    await takedownMySong("abc");
    expect(await fetchCommunitySongs()).toEqual([]);
    expect(fetch).toHaveBeenNthCalledWith(3, "/api/v3/songs", { cache: "reload" });
    complete(
      Response.json(
        { songs: [{ id: "abc" }] },
        { headers: { Expires: "Sat, 12 Dec 2026 00:45:00 GMT" } },
      ),
    );
    await stale;
    expect(await fetchCommunitySongs()).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("请求失败不视为空曲库，允许重试", async () => {
    const { fetchCommunitySongs } = await import("./api");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(
          Response.json({ songs: [] }, { headers: { Expires: "Sat, 12 Dec 2026 00:45:00 GMT" } }),
        ),
    );
    await expect(fetchCommunitySongs()).rejects.toThrow("503");
    expect(await fetchCommunitySongs()).toEqual([]);
  });

  it("个人投稿按用户隔离，5 分钟内合并请求，手动刷新和失败重试不读取旧结果", async () => {
    const { fetchMySongs } = await import("./api");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: ["初稿"] }))
      .mockResolvedValueOnce(Response.json({ items: ["修订"] }))
      .mockResolvedValueOnce(Response.json({ items: ["已过审"] }))
      .mockResolvedValueOnce(Response.json({ error: "加载失败" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ items: [] }));
    vi.stubGlobal("fetch", fetch);
    await Promise.all([fetchMySongs(user.id), fetchMySongs(user.id)]);
    vi.advanceTimersByTime(299999);
    expect(await fetchMySongs(user.id)).toEqual(["初稿"]);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(await fetchMySongs(user.id)).toEqual(["修订"]);
    expect(await fetchMySongs(user.id, { force: true })).toEqual(["已过审"]);
    await expect(fetchMySongs("u2")).rejects.toThrow("加载失败");
    expect(await fetchMySongs("u2")).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it("投稿、改稿、撤回只刷新个人缓存，删除投稿不重新拉取列表", async () => {
    const {
      deleteMySongRecord,
      registerAccount,
      fetchCommunitySongs,
      fetchMySongs,
      submitNewSong,
      submitSongRevision,
      takedownMySong,
    } = await import("./api");
    const draft = { song_id: "abc", song: null, deleted: false, latest_submission: { id: "v1" } };
    const revision = { ...draft, latest_submission: { id: "v2" } };
    const withdrawn = { ...draft, latest_submission: { id: "v2", status: "rejected" } };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ user }))
      .mockResolvedValueOnce(
        Response.json({ songs: [] }, { headers: { Expires: "Sat, 12 Dec 2026 00:15:00 GMT" } }),
      )
      .mockResolvedValueOnce(Response.json({ submission: { id: "v1" } }))
      .mockResolvedValueOnce(Response.json({ items: [draft] }))
      .mockResolvedValueOnce(Response.json({ submission: { id: "v2" } }))
      .mockResolvedValueOnce(Response.json({ items: [revision] }))
      .mockResolvedValueOnce(Response.json({ unpublished: false }))
      .mockResolvedValueOnce(Response.json({ items: [withdrawn] }))
      .mockResolvedValueOnce(Response.json({ error: "删除失败" }, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ deleted: true }));
    vi.stubGlobal("fetch", fetch);
    await registerAccount({
      username: user.username,
      password: "test-password",
      email: "a@example.com",
    });
    expect(await fetchMySongs(user.id)).toEqual([]);
    await fetchCommunitySongs();
    await submitNewSong({ song: { title: "初稿" } });
    expect(await fetchMySongs(user.id)).toEqual([draft]);
    await submitSongRevision("abc", { song: { title: "修订" } });
    expect(await fetchMySongs(user.id)).toEqual([revision]);
    expect(await takedownMySong("abc")).toEqual({ unpublished: false });
    expect(await fetchMySongs(user.id)).toEqual([withdrawn]);
    await expect(deleteMySongRecord("abc")).rejects.toThrow("删除失败");
    expect(await fetchMySongs(user.id)).toEqual([withdrawn]);
    await deleteMySongRecord("abc");
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/v3/my/songs/abc/record",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(await fetchMySongs(user.id)).toEqual([]);
    expect(await fetchCommunitySongs()).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(10);
  });

  it("单改蓝图码立即生效，清理个人投稿和公开曲库的旧缓存", async () => {
    const { fetchCommunitySongs, fetchMySongs, submitSongRevision } = await import("./api");
    const headers = { Expires: "Sat, 12 Dec 2026 00:15:00 GMT" };
    const old = { id: "abc", instrument: "music_tiles", blueprint_codes: ["A"] };
    const song = { ...old, blueprint_codes: ["B"] };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ songs: [old] }, { headers }))
      .mockResolvedValueOnce(Response.json({ items: [{ song_id: "abc", song: old }] }))
      .mockResolvedValueOnce(Response.json({ song }))
      .mockResolvedValueOnce(Response.json({ songs: [song] }, { headers }))
      .mockResolvedValueOnce(Response.json({ items: [{ song_id: "abc", song }] }));
    vi.stubGlobal("fetch", fetch);
    await fetchCommunitySongs();
    await fetchMySongs(user.id);
    expect(await submitSongRevision("abc", { song })).toEqual({ song });
    expect(await fetchCommunitySongs()).toEqual([song]);
    expect(fetch).toHaveBeenNthCalledWith(4, "/api/v3/songs", { cache: "reload" });
    expect(await fetchMySongs(user.id)).toEqual([{ song_id: "abc", song }]);
  });

  it("驳回不失效公开曲库，通过后首次读取绕过缓存，自己的审核状态也会更新", async () => {
    const { fetchCommunitySongs, fetchMySongs, adminReviewSubmission } = await import("./api");
    const headers = { Expires: "Sat, 12 Dec 2026 00:15:00 GMT" };
    const song = { id: "abc", title: "曲目" };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ songs: [] }, { headers }))
      .mockResolvedValueOnce(
        Response.json({ items: [{ song_id: "abc", song: null, deleted: false }] }),
      )
      .mockResolvedValueOnce(Response.json({ submission: { owner_user_id: "u2" }, song: null }))
      .mockResolvedValueOnce(Response.json({ submission: { owner_user_id: user.id }, song }))
      .mockResolvedValueOnce(Response.json({ songs: [song] }, { headers }))
      .mockResolvedValueOnce(Response.json({ items: [{ song_id: "abc", song }] }));
    vi.stubGlobal("fetch", fetch);
    await fetchCommunitySongs();
    await fetchMySongs(user.id);
    await adminReviewSubmission("sub1", { decision: "reject" });
    expect(await fetchCommunitySongs()).toEqual([]);
    await fetchMySongs(user.id);
    expect(fetch).toHaveBeenCalledTimes(3);
    await adminReviewSubmission("sub2", { decision: "approve" });
    expect(await fetchCommunitySongs()).toEqual([song]);
    expect(fetch).toHaveBeenNthCalledWith(5, "/api/v3/songs", { cache: "reload" });
    expect(await fetchMySongs(user.id)).toEqual([{ song_id: "abc", song }]);
    await fetchCommunitySongs();
    expect(fetch).toHaveBeenCalledTimes(6);
  });

  it("退出后同一账号重新登录，不复用之前的投稿", async () => {
    const { fetchMySongs, logoutAccount, loginAccount } = await import("./api");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: ["旧稿"] }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json({ user }))
      .mockResolvedValueOnce(Response.json({ items: ["新稿"] }));
    vi.stubGlobal("fetch", fetch);
    await fetchMySongs(user.id);
    await logoutAccount();
    await loginAccount({ username: user.username, password: "test-password" });
    expect(await fetchMySongs(user.id)).toEqual(["新稿"]);
  });

  it.each(["/", "http://localhost:8787"])(
    "登录后刷新、新标签页和站内跳转从本地恢复账号，不请求身份（%s）",
    async (baseUrl) => {
      vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", baseUrl);
      const { fetchCurrentUser, loginAccount, logoutAccount } = await import("./api");
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(Response.json({ user }))
        .mockResolvedValueOnce(Response.json({ ok: true }));
      vi.stubGlobal("fetch", fetch);
      const listener = vi.fn();
      window.addEventListener("bugu-tunes:auth-changed", listener);
      expect(await fetchCurrentUser()).toBeNull();
      expect(await fetchCurrentUser("server")).toBeNull();
      expect(fetch).not.toHaveBeenCalled();

      await loginAccount({ username: user.username, password: "test-password" });
      if (baseUrl === "/") document.cookie = "bugu_logged_in=1";
      expect(JSON.parse(localStorage.getItem(key)!)).toEqual(user);
      expect(listener).toHaveBeenCalledWith(expect.objectContaining({ detail: user }));
      expect(await fetchCurrentUser()).toEqual(user);
      vi.advanceTimersByTime(24 * 60 * 60 * 1000);
      vi.resetModules();
      const tab = await import("./api");
      expect(await tab.fetchCurrentUser()).toEqual(user);
      expect(fetch).toHaveBeenCalledTimes(1);
      await logoutAccount();
      expect(localStorage.getItem(key)).toBeNull();
      expect(await tab.fetchCurrentUser()).toBeNull();
      expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ detail: null }));
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );

  it("注册只保存响应里的账号信息，同域登录标记过期后清除本地账号", async () => {
    const { registerAccount, fetchCurrentUser } = await import("./api");
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ user }));
    vi.stubGlobal("fetch", fetch);
    await registerAccount({
      username: user.username,
      password: "test-password",
      email: "test@example.com",
    });
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual(user);
    expect(await fetchCurrentUser()).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("进入审核台时合并身份请求，授权、撤权和会话失效均同步到本地", async () => {
    const { fetchCurrentUser } = await import("./api");
    document.cookie = "bugu_logged_in=1";
    localStorage.setItem(key, JSON.stringify(user));
    const admin = { ...user, role: "admin" };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ user: admin }))
      .mockResolvedValueOnce(Response.json({ user }))
      .mockResolvedValueOnce(Response.json({ user: null }));
    vi.stubGlobal("fetch", fetch);
    expect(await Promise.all([fetchCurrentUser("server"), fetchCurrentUser("server")])).toEqual([
      admin,
      admin,
    ]);
    expect(fetch).toHaveBeenCalledWith("/api/v1/auth/me", {
      credentials: "include",
      headers: { "Accept-Language": "zh-CN" },
    });
    expect(await fetchCurrentUser()).toEqual(admin);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await fetchCurrentUser("server")).toEqual(user);
    expect(await fetchCurrentUser()).toEqual(user);
    expect(await fetchCurrentUser("server")).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("登录失败不清除现有账号，受保护接口返回 401 时清除并通知界面", async () => {
    const { loginAccount, fetchMySongs } = await import("./api");
    localStorage.setItem(key, JSON.stringify(user));
    const listener = vi.fn();
    window.addEventListener("bugu-tunes:auth-changed", listener);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ error: "密码错误" }, { status: 401 }))
        .mockResolvedValueOnce(Response.json({ error: "请先登录账号" }, { status: 401 })),
    );
    await expect(loginAccount({ username: user.username, password: "wrong" })).rejects.toThrow(
      "密码错误",
    );
    expect(localStorage.getItem(key)).toBe(JSON.stringify(user));
    expect(listener).not.toHaveBeenCalled();
    await expect(fetchMySongs(user.id)).rejects.toThrow("请先登录账号");
    expect(localStorage.getItem(key)).toBeNull();
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ detail: null }));
  });

  it("其他标签页切换账号后，旧身份响应和旧 401 都不能覆盖新账号", async () => {
    const { fetchCurrentUser, fetchMySongs } = await import("./api");
    document.cookie = "bugu_logged_in=1";
    localStorage.setItem(key, JSON.stringify(user));
    const nextUser = { ...user, id: "u2", username: "新账号" };
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ user }))
        .mockResolvedValueOnce(Response.json({ error: "请先登录账号" }, { status: 401 })),
    );
    const first = fetchCurrentUser("server");
    const mine = fetchMySongs(user.id);
    localStorage.setItem(key, JSON.stringify(nextUser));
    await first;
    await expect(mine).rejects.toThrow("请先登录账号");
    expect(await fetchCurrentUser()).toEqual(nextUser);
  });
});
