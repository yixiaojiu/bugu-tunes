import { songList } from "@/songs/song-list";

export const dynamic = "force-static";

/** 新版客户端曲库清单：包含全部受支持乐器（竖笛、吉他等）。 */
export function GET() {
  return Response.json({ songs: songList });
}
