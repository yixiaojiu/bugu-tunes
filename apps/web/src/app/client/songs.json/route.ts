import { legacySong, DEFAULT_INSTRUMENT } from "@/features/sheet/notation";
import { songList } from "@/songs/song-list";

export const dynamic = "force-static";

export function GET() {
  // 旧版 Android 客户端仅解析竖笛谱；各代客户端分别请求支持的曲库版本。
  const songs = songList.filter((song) => (song.instrument ?? DEFAULT_INSTRUMENT) === "recorder");
  return Response.json({ songs: songs.map(legacySong) });
}
