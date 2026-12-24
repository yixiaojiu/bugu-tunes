import type { AdminAnalyticsResponse, AuthResponse } from "@bugu-tunes/shared";
import { describe, expect, it } from "vitest";
import { beijingDate } from "./analytics";
import { createMemoryCache, jsonRequest, setup } from "./test-helpers/api-test-utils";

interface CapturedPoint {
  blobs?: Array<string | ArrayBuffer | null>;
  doubles?: number[];
  indexes?: Array<string | ArrayBuffer | null>;
}

function createFakeAnalytics() {
  const points: CapturedPoint[] = [];
  const binding: AnalyticsEngineDataset = {
    writeDataPoint(event?: AnalyticsEngineDataPoint) {
      if (event) {
        points.push(event);
      }
    },
  };
  return { binding, points };
}

describe("analytics piggyback & admin query", () => {
  it("记录 /api/v1/songs 与 /api/v2/songs 的安卓与 Web 访客，且在缓存命中和 304 时依然生效", async () => {
    const fake = createFakeAnalytics();
    const { app, env } = setup(
      { ANALYTICS: fake.binding, ANALYTICS_SALT: "test-salt" },
      undefined,
      createMemoryCache(),
    );

    const legacyAndroid = await app.request(
      "/api/v1/songs",
      {
        headers: {
          "User-Agent": "Dart/3.14 (dart:io)",
          "CF-Connecting-IP": "203.0.113.10",
        },
      },
      env,
    );
    expect(legacyAndroid.status).toBe(200);

    const newAndroid = await app.request(
      "/api/v2/songs",
      {
        headers: {
          "User-Agent": "Dart/3.14 (dart:io)",
          "CF-Connecting-IP": "203.0.113.10",
          "X-Client-Version": "0.2.1",
        },
      },
      env,
    );
    expect(newAndroid.status).toBe(200);
    const etag = newAndroid.headers.get("etag");
    expect(etag).toBeTruthy();

    // 命中边缘缓存 + 304 Not Modified 时依然会记录
    const cached304 = await app.request(
      "/api/v2/songs",
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X)",
          "CF-Connecting-IP": "198.51.100.7",
          "If-None-Match": etag ?? "",
        },
      },
      env,
    );
    expect(cached304.status).toBe(304);

    expect(fake.points).toHaveLength(3);
    expect(fake.points[0].blobs?.slice(0, 3)).toEqual(["android", "v1", "2026-12-12"]);
    expect(fake.points[0].blobs?.[4]).toBe("0.1.x");
    expect(fake.points[1].blobs?.slice(0, 3)).toEqual(["android", "v2", "2026-12-12"]);
    expect(fake.points[1].blobs?.[4]).toBe("0.2.1");
    // 同一台设备（同 IP + UA + 同北京时间自然日）生成的匿名访客哈希一致，且不包含原始 IP
    expect(fake.points[0].blobs?.[3]).toBe(fake.points[1].blobs?.[3]);
    expect(String(fake.points[0].blobs?.[3])).not.toContain("203.0.113.10");

    expect(fake.points[2].blobs?.slice(0, 3)).toEqual(["web", "v2", "2026-12-12"]);
    expect(fake.points[2].blobs?.[4]).toBe("web");
    expect(fake.points[2].blobs?.[3]).not.toBe(fake.points[0].blobs?.[3]);

    // Windows 客户端拉取新的内置曲库接口 /api/v2/builtin-songs（带平台与版本头 + 边缘缓存 + 304）
    const winBuiltin = await app.request(
      "/api/v2/builtin-songs",
      {
        headers: {
          "User-Agent": "Dart/3.14 (dart:io)",
          "X-Client-Platform": "windows",
          "X-Client-Version": "0.2.0",
          "CF-Connecting-IP": "198.51.100.88",
        },
      },
      env,
    );
    expect(winBuiltin.status).toBe(200);
    expect(winBuiltin.headers.get("x-cache")).toBe("MISS");
    const winPayload = (await winBuiltin.json()) as {
      songs: Array<{ id: string }>;
      generated_at: string;
    };
    expect(winPayload.songs.length).toBeGreaterThan(20);
    const builtinEtag = winBuiltin.headers.get("etag");
    expect(builtinEtag).toBeTruthy();

    const winBuiltin304 = await app.request(
      "/api/v2/builtin-songs",
      {
        headers: {
          "User-Agent": "Dart/3.14 (dart:io)",
          "X-Client-Platform": "windows",
          "X-Client-Version": "0.2.0",
          "CF-Connecting-IP": "198.51.100.88",
          "If-None-Match": builtinEtag ?? "",
        },
      },
      env,
    );
    expect(winBuiltin304.status).toBe(304);
    expect(winBuiltin304.headers.get("x-cache")).toBe("HIT");

    expect(fake.points).toHaveLength(5);
    expect(fake.points[3].blobs?.slice(0, 3)).toEqual(["windows", "builtin-v2", "2026-12-12"]);
    expect(fake.points[3].blobs?.[4]).toBe("0.2.0");
    expect(fake.points[4].blobs?.slice(0, 3)).toEqual(["windows", "builtin-v2", "2026-12-12"]);
    expect(fake.points[4].blobs?.[3]).toBe(fake.points[3].blobs?.[3]);
  });

  it("按北京时间（UTC+8）切分自然日", () => {
    expect(beijingDate("2026-12-18T15:59:59.000Z")).toBe("2026-12-18");
    expect(beijingDate("2026-12-18T16:00:00.000Z")).toBe("2026-12-19");
  });

  it("管理员统计接口校验权限、未配置兜底、空数据集兜底以及 SQL 聚合结果", async () => {
    const sqlQueries: string[] = [];
    let emptyDatasetMode = false;
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      expect(url).toContain("/accounts/acc-123/analytics_engine/sql");
      const sql = String(init?.body ?? "");
      sqlQueries.push(sql);

      if (emptyDatasetMode) {
        return new Response("Unknown table bugu_tunes_metrics", { status: 400 });
      }
      if (sql.includes("blob5 AS client_version")) {
        return Response.json({
          data: [
            {
              day: "2026-12-19",
              platform: "android",
              client_version: "0.2.x",
              requests: "180",
              uv: "95",
            },
            {
              day: "2026-12-19",
              platform: "android",
              client_version: "0.1.x",
              requests: "40",
              uv: "20",
            },
            {
              day: "2026-12-19",
              platform: "windows",
              client_version: "0.2.0",
              requests: "64",
              uv: "32",
            },
          ],
        });
      }
      return Response.json({
        data: [
          { day: "2026-12-19", platform: "android", requests: "220", uv: "110" },
          { day: "2026-12-19", platform: "windows", requests: "64", uv: "32" },
          { day: "2026-12-19", platform: "web", requests: "500", uv: "310" },
          { day: "2026-12-18", platform: "android", requests: "160", uv: "88" },
        ],
      });
    };

    const { app, env } = setup(
      { CF_ACCOUNT_ID: "acc-123", CF_ANALYTICS_TOKEN: "tok-read" },
      fakeFetch,
    );

    // 未登录拒绝
    const unauth = await jsonRequest<{ error: string }>(app, env, "/api/v1/admin/analytics");
    expect(unauth.status).toBe(401);

    // 普通用户拒绝
    const normalReg = await jsonRequest<AuthResponse>(app, env, "/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "player1", password: "password123" }),
    });
    const forbidden = await jsonRequest<{ error: string }>(
      app,
      env,
      "/api/v1/admin/analytics",
      {},
      normalReg.cookie,
    );
    expect(forbidden.status).toBe(403);

    // 提升为管理员
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?")
      .bind(normalReg.data.user.id)
      .run();

    // 正常聚合返回
    const ok = await jsonRequest<AdminAnalyticsResponse>(
      app,
      env,
      "/api/v1/admin/analytics?days=7",
      {},
      normalReg.cookie,
    );
    expect(ok.status).toBe(200);
    expect(ok.data.configured).toBe(true);
    expect(ok.data.days).toBe(7);
    expect(ok.data.daily).toEqual([
      {
        day: "2026-12-19",
        android_uv: 110,
        android_requests: 220,
        windows_uv: 32,
        windows_requests: 64,
        web_uv: 310,
        web_requests: 500,
        android_versions: [
          { client_version: "0.2.x", uv: 95, requests: 180 },
          { client_version: "0.1.x", uv: 20, requests: 40 },
        ],
        windows_versions: [{ client_version: "0.2.0", uv: 32, requests: 64 }],
      },
      {
        day: "2026-12-18",
        android_uv: 88,
        android_requests: 160,
        windows_uv: 0,
        windows_requests: 0,
        web_uv: 0,
        web_requests: 0,
        android_versions: [],
        windows_versions: [],
      },
    ]);
    expect(sqlQueries.length).toBe(2);
    for (const sql of sqlQueries) {
      expect(sql).toContain("SUM(_sample_interval) AS requests");
      expect(sql).toContain("COUNT(DISTINCT blob4) AS uv");
      // 同一客户端会拉取内置和投稿曲库，不能按曲库拆分 UV 或对字符串求 MAX。
      expect(sql).not.toContain("blob2");
    }
    expect(sqlQueries).toContainEqual(expect.stringMatching(/GROUP BY day, platform\s+ORDER BY/));
    expect(sqlQueries).toContainEqual(
      expect.stringContaining("GROUP BY day, platform, client_version"),
    );

    // 首次写入前数据集不存在时，优雅返回空列表而非报错
    emptyDatasetMode = true;
    const emptyRes = await jsonRequest<AdminAnalyticsResponse>(
      app,
      env,
      "/api/v1/admin/analytics",
      {},
      normalReg.cookie,
    );
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.data).toEqual({
      configured: true,
      days: 14,
      dataset: "bugu_tunes_metrics",
      daily: [],
    });

    // 未配置凭据时返回 configured: false
    const unconfiguredEnv = { ...env, CF_ACCOUNT_ID: undefined, CF_ANALYTICS_TOKEN: undefined };
    const unconfigured = await jsonRequest<AdminAnalyticsResponse>(
      app,
      unconfiguredEnv,
      "/api/v1/admin/analytics",
      {},
      normalReg.cookie,
    );
    expect(unconfigured.status).toBe(200);
    expect(unconfigured.data.configured).toBe(false);
    expect(unconfigured.data.daily).toEqual([]);
  });
});
