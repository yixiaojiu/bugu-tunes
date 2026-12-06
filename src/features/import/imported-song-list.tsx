"use client";

import { useEffect, useState } from "react";
import { DeleteImportedSongButton } from "@/features/import/delete-imported-song-button";
import { loadImportedSongs } from "@/features/import/imported-songs";
import type { Song } from "@/features/sheet/notation";
import { SongCard } from "@/features/sheet/song-card";

/** 首页「我的导入」分区：本机没有导入过谱面时不显示。 */
export function ImportedSongList() {
  const [songs, setSongs] = useState<Song[]>([]);

  useEffect(() => {
    setSongs(loadImportedSongs());
  }, []);

  if (songs.length === 0) {
    return null;
  }

  return (
    <section className="mt-8">
      <h2 className="text-xl font-black">我的导入</h2>
      <p className="mb-3 text-sm font-semibold text-ink/55">
        只保存在这台设备的浏览器里，清除浏览器数据后会丢失
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {songs.map((song, index) => (
          <SongCard
            key={song.id}
            song={song}
            index={index}
            action={
              <div className="mt-3">
                <DeleteImportedSongButton song={song} onDeleted={setSongs} />
              </div>
            }
          />
        ))}
      </div>
    </section>
  );
}
