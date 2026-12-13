import type {
  AdminReviewResponse,
  AdminSubmissionsResponse,
  AuthMeResponse,
  AuthResponse,
  CreatorSongsResponse,
  PublicSongsResponse,
  SubmitSongResponse,
} from '@bugu-tunes/shared';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import type { EdgeCache } from './cache';
import type { Env } from './env';
import { CommunityRepository } from './repository';
import { createTestD1Database } from './test-helpers/sqlite-d1';

const SAMPLE_SONG = {
  title: '测试曲目',
  subtitle: '玩家原创',
  author: '测试玩家',
  author_url: 'https://github.com/example',
  notes: '测试改编说明',
  tags: ['原创', '入门'],
  difficulty: 2,
  bpm: 110,
  sheet: '1 2 3 4 | 5 6 7 - |',
};

function setup(overrides: Partial<Env> = {}, fetchImpl?: typeof fetch, cache?: EdgeCache | null) {
  let tick = 0;
  const app = createApp({
    fetchImpl,
    cache,
    now: () => {
      tick += 1;
      return new Date(Date.UTC(2026, 11, 12, 0, 0, tick)).toISOString();
    },
  });
  const env: Env = {
    DB: createTestD1Database(),
    CORS_ORIGINS: 'https://bugu-tunes.yixiaojiu.top,http://localhost:3721',
    ...overrides,
  };
  return { app, env };
}

function extractCookieHeader(headers: Headers): string {
  const setCookie = headers.get('set-cookie');
  if (!setCookie) {
    return '';
  }
  return setCookie.split(';')[0];
}

async function jsonRequest<T>(
  app: ReturnType<typeof createApp>,
  env: Env,
  path: string,
  init: RequestInit = {},
  cookie = '',
): Promise<{ status: number; data: T; headers: Headers; cookie: string }> {
  const headers = new Headers(init.headers);
  if (cookie !== '') {
    headers.set('Cookie', cookie);
  }
  const response = await app.request(path, { ...init, headers }, env);
  const data = (await response.json()) as T;
  const nextCookie = extractCookieHeader(response.headers);
  return { status: response.status, data, headers: response.headers, cookie: nextCookie || cookie };
}

describe('bugu-tunes community API (账号登录版)', () => {
  it('多个用户均能跳过邮箱注册，邮箱存为 NULL，仍可用用户名登录', async () => {
    const { app, env } = setup();
    const prepare = vi.spyOn(env.DB, 'prepare');
    for (const account of [{ username: '没填邮箱' }, { username: '空白邮箱', email: '  ' }]) {
      const registration = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...account, password: 'password123' }),
      });
      expect(registration.status).toBe(201);
      expect(registration.data.user.username).toBe(account.username);
    }
    expect(prepare).not.toHaveBeenCalledWith(expect.stringMatching(/WHERE email =/));
    prepare.mockRestore();
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE email IS NULL').first('n')).toBe(2);

    const login = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: '没填邮箱', password: 'password123' }),
    });
    expect(login.status).toBe(200);
    expect(login.data.user.username).toBe('没填邮箱');
  });

  it('完整闭环：创作者注册投稿 -> 管理员登录过审 -> 权限隔离 -> 修订再审 -> 登出重登并即时下架', async () => {
    const { app, env } = setup();

    // 1. 未登录访问 /auth/me 返回 null，访问 /my/songs 返回 401
    const guestMe = await jsonRequest<AuthMeResponse>(app, env, '/api/v1/auth/me');
    expect(guestMe.status).toBe(200);
    expect(guestMe.data.user).toBeNull();

    const guestMy = await jsonRequest<{ error: string }>(app, env, '/api/v1/my/songs');
    expect(guestMy.status).toBe(401);

    // 2. 创作者注册并自动拿到 HttpOnly 会话 Cookie
    const regCreator = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '小布谷', password: 'password123', email: 'a@qq.com' }),
    });
    expect(regCreator.status).toBe(201);
    expect(regCreator.data.user.role).toBe('user');
    expect(regCreator.headers.get('set-cookie')).toContain('HttpOnly');
    const creatorCookie = regCreator.cookie;

    // 重复用户名或重复邮箱注册均被拒绝
    const dupReg = await jsonRequest<{ error: string }>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '小布谷', password: 'password123', email: 'other@qq.com' }),
    });
    expect(dupReg.status).toBe(409);

    const dupEmail = await jsonRequest<{ error: string }>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '新玩家', password: 'password123', email: 'A@QQ.com' }),
    });
    expect(dupEmail.status).toBe(409);

    const invalidEmail = await jsonRequest<{ error: string }>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '新玩家', password: 'password123', email: 'bad-address' }),
    });
    expect(invalidEmail.status).toBe(400);
    expect(invalidEmail.data.error).toBe('邮箱格式不正确');

    // 普通创作者无权访问管理员审核接口
    const forbiddenAdmin = await jsonRequest<{ error: string }>(
      app,
      env,
      '/api/v1/admin/submissions',
      {},
      creatorCookie,
    );
    expect(forbiddenAdmin.status).toBe(403);

    // 3. 创作者投稿（数字自动归一化为大写按键）
    const created = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      '/api/v1/my/songs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ song: SAMPLE_SONG }),
      },
      creatorCookie,
    );
    expect(created.status).toBe(201);
    expect(created.data.submission.status).toBe('pending');
    expect(created.data.submission.payload.sheet).toBe('A S D F | J K L - |');
    const songId = created.data.submission.song_id;

    // 未过审前公开曲库为空，但创作者「我的投稿」可见
    const publicBefore = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(publicBefore.data.songs).toHaveLength(0);
    const myPending = await jsonRequest<CreatorSongsResponse>(app, env, '/api/v1/my/songs', {}, creatorCookie);
    expect(myPending.data.items).toHaveLength(1);
    expect(myPending.data.items[0].latest_submission?.status).toBe('pending');

    // 4. 公开注册一律为普通用户，站长在 D1 授权后，现有会话立即生效。
    const regAdmin = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Yixiaojiu',
        password: 'admin-password',
        email: 'admin@qq.com',
      }),
    });
    expect(regAdmin.status).toBe(201);
    expect(regAdmin.data.user.role).toBe('user');
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(regAdmin.data.user.id).run();
    const adminCookie = regAdmin.cookie;

    const adminQueue = await jsonRequest<AdminSubmissionsResponse>(
      app,
      env,
      '/api/v1/admin/submissions?status=pending',
      {},
      adminCookie,
    );
    expect(adminQueue.status).toBe(200);
    expect(adminQueue.data.submissions).toHaveLength(1);
    expect(adminQueue.data.submissions[0].owner_username).toBe('小布谷');

    const approved = await jsonRequest<AdminReviewResponse>(
      app,
      env,
      `/api/v1/admin/submissions/${created.data.submission.id}/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approve', review_note: '好听' }),
      },
      adminCookie,
    );
    expect(approved.status).toBe(200);
    expect(approved.data.song?.owner_username).toBe('小布谷');

    // 公开全量曲库可见，不再提供单曲详情接口（404）
    const publicAfter = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(publicAfter.data.songs).toHaveLength(1);
    expect(publicAfter.data.songs[0].id).toBe(songId);
    const noDetailRoute = await app.request(`/api/v1/songs/${songId}`, {}, env);
    expect(noDetailRoute.status).toBe(404);

    // 5. 其他创作者无法编辑或下架别人的谱面（403）
    const regOther = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: '路人甲',
        password: 'password123',
        email: 'other2@qq.com',
      }),
    });
    const otherEdit = await jsonRequest<{ error: string }>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: '恶意篡改' } }),
      },
      regOther.cookie,
    );
    expect(otherEdit.status).toBe(403);

    const otherDel = await jsonRequest<{ error: string }>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      { method: 'DELETE' },
      regOther.cookie,
    );
    expect(otherDel.status).toBe(403);

    // 6. 原作者提交修订（旧版保活，重复修改原地覆盖 pending 草稿）-> 管理员过审覆盖
    const rev1 = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: '测试曲目 v2', bpm: 120 } }),
      },
      creatorCookie,
    );
    const rev2 = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: '测试曲目 v2.1', bpm: 128 } }),
      },
      creatorCookie,
    );
    expect(rev2.data.submission.id).not.toBe(rev1.data.submission.id);
    for (const decision of ['approve', 'reject']) {
      const stale = await jsonRequest(
        app,
        env,
        `/api/v1/admin/submissions/${rev1.data.submission.id}/review`,
        { method: 'POST', body: JSON.stringify({ decision }) },
        adminCookie,
      );
      expect(stale.status).toBe(409);
    }
    const queue = await jsonRequest<AdminSubmissionsResponse>(app, env, '/api/v1/admin/submissions', {}, adminCookie);
    expect(queue.data.submissions).toHaveLength(1);
    expect(queue.data.submissions[0].current_song).toEqual(publicAfter.data.songs[0]);
    expect(queue.data.submissions[0].payload.title).toBe('测试曲目 v2.1');

    const stillV1 = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(stillV1.data.songs[0].title).toBe('测试曲目');

    await jsonRequest(
      app,
      env,
      `/api/v1/admin/submissions/${rev2.data.submission.id}/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approve' }),
      },
      adminCookie,
    );
    const nowV2 = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(nowV2.data.songs[0].title).toBe('测试曲目 v2.1');

    const revision = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      {
        method: 'PUT',
        body: JSON.stringify({ song: SAMPLE_SONG }),
      },
      creatorCookie,
    );

    // 7. 创作者登出后旧 Cookie 失效，重新登录后即时下架
    await jsonRequest(app, env, '/api/v1/auth/logout', { method: 'POST' }, creatorCookie);
    const afterLogout = await jsonRequest<AuthMeResponse>(app, env, '/api/v1/auth/me', {}, creatorCookie);
    expect(afterLogout.data.user).toBeNull();

    // 支持用邮箱直接重新登录
    const relogin = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'A@qq.com', password: 'password123' }),
    });
    expect(relogin.status).toBe(200);

    const takedown = await jsonRequest<{ deleted: boolean; unpublished: boolean }>(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      { method: 'DELETE' },
      relogin.cookie,
    );
    expect(takedown.status).toBe(200);
    expect(takedown.data.deleted).toBe(true);
    expect(takedown.data.unpublished).toBe(true);

    const emptyAgain = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(emptyAgain.data.songs).toHaveLength(0);
    const afterTakedown = await jsonRequest(
      app,
      env,
      `/api/v1/admin/submissions/${revision.data.submission.id}/review`,
      { method: 'POST', body: JSON.stringify({ decision: 'approve' }) },
      adminCookie,
    );
    expect(afterTakedown.status).toBe(409);
    const editDeleted = await jsonRequest(
      app,
      env,
      `/api/v1/my/songs/${songId}`,
      { method: 'PUT', body: JSON.stringify({ song: SAMPLE_SONG }) },
      relogin.cookie,
    );
    expect(editDeleted.status).toBe(409);
    await env.DB.prepare("UPDATE users SET role = 'user' WHERE id = ?").bind(regAdmin.data.user.id).run();
    expect((await jsonRequest(app, env, '/api/v1/admin/submissions', {}, adminCookie)).status).toBe(403);
  });

  it('公开曲库命中边缘缓存时不查询 D1，审核通过与下架后主动失效缓存', async () => {
    const store = new Map<string, Response>();
    const memoryCache: EdgeCache = {
      async match(key) {
        const found = store.get(typeof key === 'string' ? key : key.url);
        return found ? found.clone() : undefined;
      },
      async put(key, response) {
        store.set(typeof key === 'string' ? key : key.url, response.clone());
      },
      async delete(key) {
        return store.delete(typeof key === 'string' ? key : key.url);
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

    const first = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(first.headers.get('x-cache')).toBe('MISS');
    expect(first.headers.get('cache-control')).toBe('public, must-revalidate');
    const expires = first.headers.get('expires')!;
    expect(Date.parse(expires) - Date.parse(first.data.generated_at)).toBe(15 * 60 * 1000);
    const firstEtag = first.headers.get('etag');
    expect(firstEtag).toBeTruthy();
    const callsAfterFirst = prepareCalls;
    expect(callsAfterFirst).toBeGreaterThan(0);

    const second = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(second.headers.get('x-cache')).toBe('HIT');
    expect(second.headers.get('expires')).toBe(expires);
    expect(prepareCalls).toBe(callsAfterFirst);

    // 带 If-None-Match 命中 ETag 直接返回 304（0 字节、0 次 D1 查询）
    const notModified = await app.request('/api/v1/songs', { headers: { 'If-None-Match': firstEtag! } }, env);
    expect(notModified.status).toBe(304);
    expect(notModified.headers.get('x-cache')).toBe('HIT');
    expect(notModified.headers.get('expires')).toBe(expires);
    expect(await notModified.text()).toBe('');
    expect(prepareCalls).toBe(callsAfterFirst);

    const admin = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'yixiaojiu',
        password: 'password123',
        email: 'admin2@qq.com',
      }),
    });
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(admin.data.user.id).run();
    const draft = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      '/api/v1/my/songs',
      { method: 'POST', body: JSON.stringify({ song: SAMPLE_SONG }) },
      admin.cookie,
    );
    const withdrawn = await jsonRequest<{ unpublished: boolean }>(
      app,
      env,
      `/api/v1/my/songs/${draft.data.submission.song_id}`,
      { method: 'DELETE' },
      admin.cookie,
    );
    expect(withdrawn.data.unpublished).toBe(false);
    const afterWithdraw = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(afterWithdraw.headers.get('x-cache')).toBe('HIT');
    expect(afterWithdraw.headers.get('expires')).toBe(expires);
    const created = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      '/api/v1/my/songs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ song: SAMPLE_SONG }),
      },
      admin.cookie,
    );
    await jsonRequest(
      app,
      env,
      `/api/v1/admin/submissions/${created.data.submission.id}/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approve' }),
      },
      admin.cookie,
    );

    const afterApprove = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(afterApprove.headers.get('x-cache')).toBe('MISS');
    expect(afterApprove.headers.get('etag')).not.toBe(firstEtag);
    expect(afterApprove.data.songs).toHaveLength(1);

    await jsonRequest(
      app,
      env,
      `/api/v1/admin/songs/${created.data.submission.song_id}`,
      { method: 'DELETE' },
      admin.cookie,
    );
    const afterAdminDelete = await jsonRequest<PublicSongsResponse>(app, env, '/api/v1/songs');
    expect(afterAdminDelete.headers.get('x-cache')).toBe('MISS');
    expect(afterAdminDelete.data.songs).toHaveLength(0);
  });

  it('密码错误、非法用户名与 Turnstile 拦截生效', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ success: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    const { app, env } = setup({ TURNSTILE_SECRET_KEY: 'secret' }, mockFetch);
    const blocked = await jsonRequest<{ error: string }>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: '测试人',
        password: 'password123',
        email: 'test1@qq.com',
      }),
    });
    expect(blocked.status).toBe(400);
    expect(blocked.data.error).toContain('人机验证');

    const { app: app2, env: env2 } = setup();
    await jsonRequest(app2, env2, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: '测试人',
        password: 'password123',
        email: 'test2@qq.com',
      }),
    });
    const wrongPass = await jsonRequest<{ error: string }>(app2, env2, '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '测试人', password: 'wrong-password' }),
    });
    expect(wrongPass.status).toBe(401);

    // 连续 5 次输错密码触发 429 锁定
    for (let attempt = 2; attempt <= 4; attempt += 1) {
      const retry = await jsonRequest<{ error: string }>(app2, env2, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: '测试人', password: 'wrong-password' }),
      });
      expect(retry.status).toBe(401);
    }
    const fifthFail = await jsonRequest<{ error: string }>(app2, env2, '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '测试人', password: 'wrong-password' }),
    });
    expect(fifthFail.status).toBe(429);
    expect(fifthFail.data.error).toContain('15 分钟');

    // 锁定期间即使输入正确密码也拒绝
    const lockedGoodPass = await jsonRequest<{ error: string }>(app2, env2, '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '测试人', password: 'password123' }),
    });
    expect(lockedGoodPass.status).toBe(429);
  });

  it('仅新入队时发飞书卡片，改稿不重复通知，驳回重投和过审后修订会再次通知', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ code: 0, access_token: 'test-token', expires_in: 7200 }))
      .mockImplementation(async () => Response.json({ code: 0 }));
    const { app, env } = setup({
      FEISHU_APP_ID: 'cli_test',
      FEISHU_APP_SECRET: 'test-secret',
      FEISHU_CHAT_ID: 'oc_test',
    }, fetchImpl);
    const { cookie } = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username: '提醒测试', password: 'password123' }),
    });
    const path = '/api/v1/my/songs';
    const body = JSON.stringify({ song: SAMPLE_SONG });
    await jsonRequest(app, env, '/api/v1/songs');
    await jsonRequest(app, env, path, { method: 'POST', body: '{}' }, cookie);
    expect(fetchImpl).not.toHaveBeenCalled();

    const created = await jsonRequest<SubmitSongResponse>(app, env, path, {
      method: 'POST',
      headers: { Origin: 'http://localhost:3721' },
      body,
    }, cookie);
    expect(created.status).toBe(201);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [tokenRequest, messageRequest] = fetchImpl.mock.calls;
    expect(tokenRequest[0]).toBe('https://accounts.feishu.cn/oauth/v3/token');
    expect(Object.fromEntries(tokenRequest[1]?.body as URLSearchParams)).toEqual({
      client_id: 'cli_test',
      client_secret: 'test-secret',
      grant_type: 'client_credentials',
      scope: 'im:message:send_as_bot',
    });
    expect(messageRequest[0]).toBe('https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id');
    expect(messageRequest[1]?.headers).toMatchObject({ Authorization: 'Bearer test-token' });
    const message = JSON.parse(messageRequest[1]?.body as string);
    expect(message).toMatchObject({
      receive_id: 'oc_test',
      msg_type: 'interactive',
      uuid: created.data.submission.id,
    });
    const card = JSON.parse(message.content);
    expect(card.header.title.content).toContain('新投稿');
    expect(card.body.elements[0].text.tag).toBe('plain_text');
    expect(card.body.elements[0].text.content).toContain(SAMPLE_SONG.title);
    expect(card.body.elements[0].text.content).toContain('进阶');
    expect(card.body.elements[1].behaviors[0].default_url).toBe('http://localhost:3721/admin');
    expect(message.content).not.toContain('提醒测试');
    expect(message.content).not.toContain(created.data.submission.payload.sheet);
    expect(message.content).not.toContain('test-secret');

    const repo = new CommunityRepository(env.DB);
    const edit = () => jsonRequest<SubmitSongResponse>(
      app, env, `${path}/${created.data.submission.song_id}`, { method: 'PUT', body }, cookie,
    );
    const edited = await edit();
    expect(edited.data.submission.id).not.toBe(created.data.submission.id);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await repo.reviewSubmission({
      submissionId: edited.data.submission.id, decision: 'reject', reviewNote: null, now: new Date().toISOString(),
    });
    const resubmitted = await edit();
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(JSON.parse(fetchImpl.mock.calls[2][1]?.body as string).uuid).toBe(resubmitted.data.submission.id);
    await repo.reviewSubmission({
      submissionId: resubmitted.data.submission.id, decision: 'approve', reviewNote: null, now: new Date().toISOString(),
    });
    const revisions = await Promise.all([edit(), edit()]);
    expect(revisions.map(r => r.status)).toEqual([200, 200]);
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    expect(fetchImpl.mock.calls[3][1]?.body).toContain('修订待审核');

    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 7_200_000);
    try {
      fetchImpl.mockResolvedValueOnce(Response.json({ code: 0, access_token: 'renewed', expires_in: 7200 }));
      const origin = 'https://bugu-tunes.yixiaojiu.top';
      await jsonRequest(app, env, origin + path, { method: 'POST', body }, cookie);
      expect(fetchImpl).toHaveBeenCalledTimes(6);
      expect(fetchImpl.mock.calls[4][0]).toBe(tokenRequest[0]);
      const refreshed = fetchImpl.mock.calls[5][1];
      expect(refreshed?.headers).toMatchObject({ Authorization: 'Bearer renewed' });
      expect(refreshed?.body).toContain(origin + '/admin');
    } finally {
      clock.mockRestore();
    }
  });

  it('不配置飞书时没有外部请求，令牌或消息失败也不会影响投稿', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ code: 20063 }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ code: 0, access_token: 'fake-token', expires_in: 7200 }))
      .mockResolvedValueOnce(Response.json({ code: 230002 }))
      .mockRejectedValueOnce(new Error('模拟网络错误'));
    const { app, env } = setup({}, fetchImpl);
    const { cookie } = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username: '失败测试', password: 'password123' }),
    });
    const waitUntil = vi.fn<(task: Promise<unknown>) => void>();
    const submit = () => app.request('/api/v1/my/songs', {
      method: 'POST',
      headers: { Cookie: cookie },
      body: JSON.stringify({ song: SAMPLE_SONG }),
    }, env, { waitUntil, passThroughOnException: vi.fn(), props: {} });
    expect((await submit()).status).toBe(201);
    expect(waitUntil).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
    env.FEISHU_APP_ID = 'cli_failure';
    env.FEISHU_APP_SECRET = 'fake-secret';
    env.FEISHU_CHAT_ID = 'oc_failure';
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      for (let i = 0; i < 3; i++) {
        expect((await submit()).status).toBe(201);
        await waitUntil.mock.calls[i][0];
      }
      expect(waitUntil).toHaveBeenCalledTimes(3);
      expect(fetchImpl).toHaveBeenCalledTimes(4);
      expect(log).toHaveBeenCalledTimes(3);
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/fake-secret|fake-token/);
      expect(await new CommunityRepository(env.DB).listSubmissionsForAdmin('pending')).toHaveLength(4);
    } finally {
      log.mockRestore();
    }
  });

  it('普通账号最多同时保留 10 条待审核投稿，原地修改草稿不重复计数', async () => {
    const { app, env } = setup();
    const user = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: '高产玩家',
        password: 'password123',
        email: 'prolific@qq.com',
      }),
    });

    let firstSongId = '';
    for (let i = 1; i <= 10; i += 1) {
      const res = await jsonRequest<SubmitSongResponse>(
        app,
        env,
        '/api/v1/my/songs',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ song: { ...SAMPLE_SONG, title: `曲目 ${i}` } }),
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
      '/api/v1/my/songs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: '曲目 11' } }),
      },
      user.cookie,
    );
    expect(eleventh.status).toBe(429);
    expect(eleventh.data.error).toContain('10 条');

    // 原地编辑已有的 pending 草稿依然允许
    const editExisting = await jsonRequest<SubmitSongResponse>(
      app,
      env,
      `/api/v1/my/songs/${firstSongId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ song: { ...SAMPLE_SONG, title: '曲目 1（修改版）' } }),
      },
      user.cookie,
    );
    expect(editExisting.status).toBe(200);
  });

  it('未配置跨域或填写星号时拒绝其他来源，允许同域和明确配置的来源', async () => {
    const { app, env } = setup();
    const path = 'https://music.example/api/v1/auth/logout';
    const origin = 'https://editor.example';
    for (const config of [undefined, '*', 'https://music.example']) {
      const response = await app.request(
        path,
        { method: 'POST', headers: { Origin: origin } },
        { ...env, CORS_ORIGINS: config },
      );
      expect(response.status).toBe(403);
      expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false);
    }
    const allowed = await app.request(
      path,
      { method: 'OPTIONS', headers: { Origin: origin } },
      { ...env, CORS_ORIGINS: 'https://other.example, https://editor.example' },
    );
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(
      (await app.request(path, { method: 'POST', headers: { Origin: 'https://music.example' } }, env)).status,
    ).toBe(200);
  });

  it('并发新建不会超过限额，同一首歌的并发修订只保留一条待审记录', async () => {
    const { app, env } = setup();
    const { cookie } = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: '并发玩家',
        email: 'many@example.com',
        password: 'password123',
      }),
    });
    const body = JSON.stringify({ song: SAMPLE_SONG });
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        jsonRequest<SubmitSongResponse>(app, env, '/api/v1/my/songs', { method: 'POST', body }, cookie),
      ),
    );
    expect(results.filter(r => r.status === 201)).toHaveLength(10);
    expect(results.filter(r => r.status === 429)).toHaveLength(2);
    const first = results.find(r => r.status === 201)!.data.submission;
    const edits = await Promise.all(
      [1, 2].map(() =>
        jsonRequest<SubmitSongResponse>(app, env, `/api/v1/my/songs/${first.song_id}`, { method: 'PUT', body }, cookie),
      ),
    );
    expect(edits[0].data.submission.id).not.toBe(edits[1].data.submission.id);
    const repo = new CommunityRepository(env.DB);
    const queue = await repo.listSubmissionsForAdmin('pending');
    expect(queue).toHaveLength(10);
    expect(queue.filter(s => s.song_id === first.song_id)).toHaveLength(1);
  });

  it('并发密码错误累计锁定，过期后从 1 重新计数，成功登录清零', async () => {
    const { app, env } = setup();
    const {
      data: { user },
    } = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: '锁定测试',
        email: 'lock@example.com',
        password: 'password123',
      }),
    });
    const repo = new CommunityRepository(env.DB);
    const failure = {
      userId: user.id,
      now: '2026-12-12T01:00:00.000Z',
      lockUntil: '2026-12-12T01:15:00.000Z',
      maxFailures: 5,
    };
    const locked = await Promise.all(Array.from({ length: 6 }, () => repo.recordFailedLogin(failure)));
    expect(locked.filter(Boolean)).toHaveLength(2);
    expect(await repo.resetLoginFailures(user.id, failure.now)).toBeNull();
    expect(
      await repo.recordFailedLogin({
        ...failure,
        now: failure.lockUntil,
        lockUntil: '2026-12-12T01:30:00.000Z',
      }),
    ).toBe(false);
    expect((await repo.findUserByUsername(user.username))?.failed_login_count).toBe(1);
    expect(await repo.resetLoginFailures(user.id, failure.lockUntil)).toEqual(user);
    expect((await repo.findUserByUsername(user.username))?.failed_login_count).toBe(0);
  });

  it('审核 100 条列表含鉴权只查询两次，失败的发布和下架整批回滚', async () => {
    const { app, env } = setup();
    const {
      cookie,
      data: { user },
    } = await jsonRequest<AuthResponse>(app, env, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: '审核员',
        email: 'batch@example.com',
        password: 'password123',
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
    const prepare = vi.spyOn(env.DB, 'prepare');
    const queue = await jsonRequest<AdminSubmissionsResponse>(app, env, '/api/v1/admin/submissions', {}, cookie);
    expect(queue.data.submissions).toHaveLength(100);
    expect(prepare).toHaveBeenCalledTimes(2);
    const all = await jsonRequest<AdminSubmissionsResponse>(app, env, '/api/v1/admin/submissions?status=all', {}, cookie);
    expect(all.data.submissions[0].id).toBe('sub_100');
    expect(all.data.submissions.at(-1)?.id).toBe('sub_1');
    expect(prepare).toHaveBeenCalledTimes(4);
    prepare.mockRestore();

    const repo = new CommunityRepository(env.DB);
    const review = {
      submissionId: 'sub_1',
      decision: 'approve' as const,
      reviewNote: null,
      now: '2026-12-12T01:00:00.000Z',
    };
    await env.DB.prepare(
      `CREATE TRIGGER fail_review BEFORE UPDATE OF status ON song_submissions
      BEGIN SELECT RAISE(ABORT, '模拟写入失败'); END`,
    ).run();
    await expect(repo.reviewSubmission(review)).rejects.toThrow('模拟写入失败');
    expect(await repo.findPublishedSong('song_1')).toBeNull();
    await env.DB.prepare('DROP TRIGGER fail_review').run();
    const results = await Promise.all([repo.reviewSubmission(review), repo.reviewSubmission(review)]);
    expect(results.filter(r => r.ok)).toHaveLength(1);
    const draft = await repo.submitSong({
      songId: 'song_1',
      ownerUserId: user.id,
      payload: { title: '新稿', bpm: 90, sheet: 'A S |' },
      now: review.now,
      maxPending: null,
    });
    expect(draft.ok).toBe(true);
    await env.DB.prepare(
      `CREATE TRIGGER fail_delete BEFORE UPDATE OF status ON song_submissions
      BEGIN SELECT RAISE(ABORT, '模拟下架失败'); END`,
    ).run();
    await expect(repo.takedownByAdmin('song_1', review.now)).rejects.toThrow('模拟下架失败');
    expect(await repo.findPublishedSong('song_1')).not.toBeNull();
    await env.DB.prepare('DROP TRIGGER fail_delete').run();
    expect(await repo.takedownByAdmin('song_1', review.now)).toBe(true);
    expect((await repo.listSubmissionsForAdmin('rejected'))[0].current_song).toBeNull();
    expect(await repo.takedownByAdmin('song_2', review.now)).toBe(false);
    expect(await repo.listSubmissionsForAdmin('pending')).toHaveLength(99);
  });
});

it('每次请求独立选择校验和鉴权报错语言', async () => {
  const { app, env } = setup();
  const failures = await Promise.all(
    ['en', 'ja-JP', 'zh-CN'].map(language =>
      jsonRequest<{ error: string }>(app, env, '/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Accept-Language': language },
        body: JSON.stringify({ username: 'sample', password: '123456', email: 'bad-address' }),
      }),
    ),
  );
  expect(failures.map(r => r.data.error)).toEqual([
    'Invalid email address.',
    'メールアドレスの形式が正しくありません。',
    '邮箱格式不正确',
  ]);

  const guest = await jsonRequest<{ error: string }>(app, env, '/api/v1/my/songs', {
    headers: { 'Accept-Language': 'ja' },
  });
  expect(guest.status).toBe(401);
  expect(guest.data.error).toBe('ログインしてください。');
});
