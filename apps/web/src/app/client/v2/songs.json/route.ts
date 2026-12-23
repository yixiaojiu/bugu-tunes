import { legacySong } from "@bugu-tunes/shared";
import { songList } from "@/songs/song-list";

export const dynamic = "force-static";

/** 新版客户端曲库清单：仅含旧客户端支持的乐器（竖笛、吉他等）。 */
export function GET() {
  return Response.json({
    songs: songList.filter((song) => song.instrument !== "music_tiles").map(legacySong),
  });
}
