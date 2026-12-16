import { DEFAULT_INSTRUMENT } from "@/features/sheet/notation";
import { songList } from "@/songs/song-list";

export const dynamic = "force-static";

export function GET() {
  // 旧版 Android 客户端仅解析竖笛谱；新版客户端统一请求 /client/v2/songs.json 获取全乐器曲库。
  const songs = songList.filter((song) => (song.instrument ?? DEFAULT_INSTRUMENT) === "recorder");
  return Response.json({ songs });
}
