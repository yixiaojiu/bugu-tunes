import type { CommunitySong, Song } from "@bugu-tunes/shared";

export * from "@bugu-tunes/shared/notation";

/** 公开曲谱与站内投稿使用相同的时间字段，本机谱面没有上架时间。 */
export type PublishedSong = Song & Pick<CommunitySong, "published_at" | "updated_at">;
