import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setup } from "./test-helpers/api-test-utils";

beforeEach(() => {
  // Workers 支持 MD5，Node 的 Web Crypto 不支持。
  vi.spyOn(crypto.subtle, "digest").mockImplementation(async (algorithm, input) => {
    if (algorithm !== "MD5" || !(input instanceof Uint8Array)) throw new Error("签名参数错误");
    return Uint8Array.from(createHash("md5").update(input).digest()).buffer;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function fixture(payload: unknown, cached: { count: number; updatedAt: number } | null = null) {
  const kv = {
    get: vi.fn(async () => cached),
    put: vi.fn(async (_key: string, value: string) => {
      cached = JSON.parse(value);
    }),
  };
  const request = vi.fn(async () => Response.json(payload));
  const { app, env } = setup(
    {
      SUPPORT_CACHE: kv as unknown as KVNamespace,
      AFDIAN_USER_ID: "abc",
      AFDIAN_API_TOKEN: "test-token",
    },
    request,
  );
  return { read: () => app.request("/api/v1/support", {}, env), kv, request };
}

it("未启用统计时不查询爱发电，也不显示虚构人数", async () => {
  const request = vi.fn();
  const { app, env } = setup({}, request);
  const response = await app.request("/api/v1/support", {}, env);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ count: null });
  expect(request).not.toHaveBeenCalled();
});

it("签名查询第一页，仅公开并缓存累计人数，零人也命中缓存", async () => {
  const { read, kv, request } = fixture({ ec: 200, data: { total_count: 0, list: [] } });
  expect(await (await read()).json()).toEqual({ count: 0 });
  expect(await (await read()).json()).toEqual({ count: 0 });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(
    "https://afdian.com/api/open/query-sponsor",
    expect.objectContaining({
      method: "POST",
      redirect: "manual",
      body: JSON.stringify({
        user_id: "abc",
        params: '{"page":1}',
        ts: 1797033601,
        sign: "5793d291e001a6b411eb9d0f6110deab",
      }),
    }),
  );
  expect(kv.put).toHaveBeenCalledWith(
    "afdian:abc",
    JSON.stringify({ count: 0, updatedAt: 1797033601000 }),
  );
});

it("满六小时才刷新，当前访问返回原人数，后续访问拿到新人数", async () => {
  const { read, request, kv } = fixture(
    { ec: 200, data: { total_count: 7, list: [{ name: "未授权公开" }] } },
    { count: 5, updatedAt: Date.parse("2026-12-11T18:00:02Z") },
  );
  expect(await (await read()).json()).toEqual({ count: 5 });
  expect(request).not.toHaveBeenCalled();
  expect(await (await read()).json()).toEqual({ count: 5 });
  expect(await (await read()).json()).toEqual({ count: 7 });
  expect(request).toHaveBeenCalledTimes(1);
  expect(kv.put).toHaveBeenCalledWith(
    "afdian:abc",
    JSON.stringify({ count: 7, updatedAt: 1797033602000 }),
  );
});

it("上游报错时不暴露调试信息、不写入错误人数", async () => {
  const { read, kv } = fixture({ ec: 400, debug: "private" });
  const response = await read();
  expect(response.status).toBe(502);
  expect(await response.text()).toBe("");
  expect(kv.put).not.toHaveBeenCalled();
});
