import { songList } from "@/songs/song-list";

export const dynamic = "force-static";

export function GET() {
  return Response.json({ songs: songList });
}
