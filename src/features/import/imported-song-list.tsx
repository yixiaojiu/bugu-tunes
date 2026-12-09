"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DeleteImportedSongButton } from "@/features/import/delete-imported-song-button";
import { loadImportedSongs } from "@/features/import/imported-songs";
import type { Song } from "@/features/sheet/notation";
import { SongCard } from "@/features/sheet/song-card";

/** 首页「我的谱面」分区：展示本机新建和导入的谱面，本机没有时不显示。 */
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
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-xl font-black">我的谱面</h2>
        <Link
          href="/create"
          prefetch={false}
          className="text-sm font-bold text-ink/55 transition hover:text-ink"
        >
          + 写一首新谱 →
        </Link>
      </div>
      <p className="mb-3 text-sm font-semibold text-ink/55">
        包含你新建和导入的谱面，只保存在这台设备的浏览器里，清除浏览器数据后会丢失
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {songs.map((song, index) => (
          <SongCard
            key={song.id}
            song={song}
            index={index}
            action={
              <div className="mt-3 flex items-center gap-2">
                <Link
                  href={`/create?id=${song.id}`}
                  prefetch={false}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-ink/75 ring-1 ring-[#e8d2c3] transition hover:bg-cream"
                >
                  ✎ 编辑
                </Link>
                <DeleteImportedSongButton song={song} onDeleted={setSongs} />
              </div>
            }
          />
        ))}
      </div>
    </section>
  );
}
