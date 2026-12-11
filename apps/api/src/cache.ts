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

export function buildSongsListCacheKey(origin: string): string {
  return `${origin}/api/v1/songs`;
}

export function buildSongDetailCacheKey(origin: string, songId: string): string {
  return `${origin}/api/v1/songs/${encodeURIComponent(songId)}`;
}
