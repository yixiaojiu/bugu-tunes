"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DeleteImportedSongButton } from "@/features/import/delete-imported-song-button";
import { loadImportedSongs } from "@/features/import/imported-songs";
import type { Song } from "@/features/sheet/notation";
import { SongCard } from "@/features/sheet/song-card";

export function ImportedSongList() {
  const [songs, setSongs] = useState<Song[] | null>(null);

  useEffect(() => {
    setSongs(loadImportedSongs());
  }, []);

  if (songs === null) {
    return null;
  }

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-black">本机谱面 · {songs.length} 首</h2>
        <div className="flex items-center gap-3">
          <Link href="/import" className="text-sm font-bold text-ink/65">
            导入谱面
          </Link>
          <Link href="/create" className="text-sm font-bold text-ink/55 transition hover:text-ink">
            + 自己写谱
          </Link>
        </div>
      </div>
      <p className="mb-3 text-sm font-semibold text-ink/55">
        包含你新建和导入的谱面，只保存在这台设备的浏览器里，清除浏览器数据后会丢失
      </p>
      {songs.length === 0 && (
        <p className="rounded-3xl bg-white/60 p-8 text-center font-bold text-ink/70">
          还没有本机谱面。试试写一首，或导入已有的谱面。
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {songs.map((song, index) => (
          <SongCard
            key={song.id}
            song={song}
            index={index}
            action={
              <div className="flex items-center gap-2">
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
