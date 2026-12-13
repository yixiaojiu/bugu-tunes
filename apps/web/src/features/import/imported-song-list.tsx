"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteImportedSongButton } from "@/features/import/delete-imported-song-button";
import { loadImportedSongs } from "@/features/import/imported-songs";
import type { Song } from "@/features/sheet/notation";
import { SongCard } from "@/features/sheet/song-card";

export function ImportedSongList() {
  const { t } = useTranslation();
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
        <h2 className="text-xl font-black">
          {t("my.local")} · {t("library.count", { count: songs.length })}
        </h2>
        <div className="flex items-center gap-3">
          <Link href="/import" className="text-sm font-bold text-ink/65">
            {t("import.title")}
          </Link>
          <Link href="/create" className="text-sm font-bold text-ink/55 transition hover:text-ink">
            {t("local.create")}
          </Link>
        </div>
      </div>
      <p className="mb-3 text-sm font-semibold text-ink/55">{t("local.description")}</p>
      {songs.length === 0 && (
        <p className="rounded-3xl bg-white/60 p-8 text-center font-bold text-ink/70">
          {t("local.empty")}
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
                  {t("sheet.edit")}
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
