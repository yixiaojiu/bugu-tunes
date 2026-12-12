"use client";

import { useEffect, useState } from "react";
import { SongCard } from "@/features/sheet/song-card";
import { readRecentSongs, type SongSummary } from "./saved-songs";

export function RecentSongs() {
  const [songs, setSongs] = useState<SongSummary[]>([]);

  useEffect(() => {
    setSongs(readRecentSongs());
  }, []);

  if (!songs.length) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-4 text-xl font-black">最近练习</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {songs.map((song, index) => (
          <SongCard key={song.id} song={song} index={index} />
        ))}
      </div>
    </section>
  );
}
