"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { SongCard } from "@/features/sheet/song-card";
import { readRecentSongs, type SongSummary } from "./saved-songs";

export function RecentSongs({
  paired,
  onTag,
}: {
  paired: ReadonlySet<string>;
  onTag: (tag: string) => void;
}) {
  const { t } = useTranslation();
  const [songs, setSongs] = useState<SongSummary[]>([]);

  useEffect(() => {
    setSongs(readRecentSongs());
  }, []);

  if (!songs.length) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-4 text-xl font-black">{t("library.recent")}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {songs.map((song, index) => (
          <SongCard
            key={song.id}
            song={song}
            index={index}
            paired={paired.has(song.id)}
            onTag={onTag}
          />
        ))}
      </div>
    </section>
  );
}
