import { numericSong } from "@bugu-tunes/shared";
import { songList } from "@/songs/song-list";

export const dynamic = "force-static";

export function GET() {
  return Response.json({ songs: songList.map(numericSong) });
}
