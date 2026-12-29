import { type CommunitySong, legacySong, numericSong, type Song } from "@bugu-tunes/shared";
import { sha256Hex } from "./crypto";
import type { CommunityRepository } from "./repository";

type Snapshot = { body: string; etag: string };

async function snapshot(songs: CommunitySong[], generatedAt: string): Promise<Snapshot> {
  const json = JSON.stringify(songs);
  return {
    body: `{"songs":${json},"generated_at":${JSON.stringify(generatedAt)}}`,
    etag: `"${(await sha256Hex(json)).slice(0, 16)}"`,
  };
}

// 一次查询生成所有协议版本。合奏关联只保留仍可用的谱面。
export async function buildSongsFeed(
  repo: CommunityRepository,
  builtins: readonly Song[],
  generatedAt: string,
) {
  const source = await repo.listPublishedSongs();
  const legacy = source.filter((song) => song.instrument !== "music_tiles").map(legacySong);
  const songs = source.map(numericSong);
  const available = new Set(
    [...builtins, ...songs]
      .filter((song) => song.instrument !== "music_tiles")
      .map((song) => song.id),
  );
  for (const song of songs) {
    if (!song.ensemble) continue;
    song.ensemble = song.ensemble.filter(({ song_id }) => available.has(song_id));
    if (!song.ensemble.length) delete song.ensemble;
  }

  const [v1, v2, v3] = await Promise.all([
    snapshot(
      legacy.filter((song) => song.instrument === "recorder"),
      generatedAt,
    ),
    snapshot(legacy, generatedAt),
    snapshot(songs, generatedAt),
  ]);
  return { v1, v2, v3 };
}

export function saveSongsFeed(kv: KVNamespace, feeds: Awaited<ReturnType<typeof buildSongsFeed>>) {
  // 上下架主动覆盖；限制快照寿命，避免并发写入限流后旧版本永久驻留。
  return Promise.all(
    Object.entries(feeds).map(([version, { body, etag }]) =>
      kv.put(version, body, { metadata: { etag }, expirationTtl: 3600 }),
    ),
  );
}
