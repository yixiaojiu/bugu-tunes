export interface EdgeCache {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
  delete(request: Request | string): Promise<boolean>;
}

/**
 * 获取 Cloudflare Workers/Pages 内置边缘缓存（caches.default）；
 * 在本地 Node 单测或非边缘环境中返回 null，由调用方安全降级。
 */
export function getDefaultEdgeCache(): EdgeCache | null {
  if (typeof caches === "undefined") {
    return null;
  }
  const storage = caches as unknown as { default?: EdgeCache };
  return storage.default ?? null;
}

export type SongsFeedVersion = "v1" | "v2" | "builtin-v2" | "v3" | "builtin-v3";

export function buildSongsListCacheKey(origin: string, version: SongsFeedVersion = "v1"): string {
  if (version === "builtin-v3") return `${origin}/api/v3/builtin-songs`;
  if (version === "builtin-v2") {
    return `${origin}/api/v2/builtin-songs`;
  }
  return `${origin}/api/${version}/songs`;
}
