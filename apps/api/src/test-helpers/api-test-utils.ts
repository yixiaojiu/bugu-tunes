import { createApp } from "../app";
import type { EdgeCache } from "../cache";
import type { Env } from "../env";
import { createTestD1Database } from "./sqlite-d1";

export const SAMPLE_SONG = {
  title: "测试曲目",
  subtitle: "玩家原创",
  author: "测试玩家",
  author_url: "https://github.com/example",
  notes: "测试改编说明",
  tags: ["原创", "入门"],
  difficulty: 2,
  bpm: 110,
  sheet: "1 2 3 4 | 5 6 7 - | 4 3 2 1 |",
};

export function setup(
  overrides: Partial<Env> = {},
  fetchImpl?: typeof fetch,
  cache?: EdgeCache | null,
) {
  let tick = 0;
  const app = createApp({
    fetchImpl,
    cache,
    now: () => {
      tick += 1;
      return new Date(Date.UTC(2026, 11, 12, 0, 0, tick)).toISOString();
    },
  });
  const feeds = new Map<string, { body: string; metadata: unknown }>();
  const env: Env = {
    SONGS_CACHE: {
      async getWithMetadata(key: string) {
        const feed = feeds.get(key);
        return feed
          ? { value: new Response(feed.body).body, metadata: feed.metadata }
          : { value: null, metadata: null };
      },
      async put(key: string, body: string, { metadata }: { metadata: unknown }) {
        feeds.set(key, { body, metadata });
      },
    } as unknown as KVNamespace,
    DB: createTestD1Database(),
    CORS_ORIGINS: "https://bugu-tunes.yixiaojiu.top,http://localhost:3721",
    ...overrides,
  };
  return { app, env };
}

export function createMemoryCache(): EdgeCache {
  const store = new Map<string, Response>();
  return {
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
}

function extractCookieHeader(headers: Headers): string {
  const setCookie = headers.get("set-cookie");
  if (!setCookie) {
    return "";
  }
  return setCookie.split(";")[0];
}

export async function jsonRequest<T>(
  app: ReturnType<typeof createApp>,
  env: Env,
  path: string,
  init: RequestInit = {},
  cookie = "",
): Promise<{ status: number; data: T; headers: Headers; cookie: string }> {
  const headers = new Headers(init.headers);
  if (cookie !== "") {
    headers.set("Cookie", cookie);
  }
  const response = await app.request(path, { ...init, headers }, env);
  const data = (await response.json()) as T;
  const nextCookie = extractCookieHeader(response.headers);
  return { status: response.status, data, headers: response.headers, cookie: nextCookie || cookie };
}
