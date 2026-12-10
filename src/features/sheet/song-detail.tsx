"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { StarIcon } from "@/components/decorations";
import { DEFAULT_INSTRUMENT, LAST_SONG_URL_STORAGE_KEY } from "@/features/guide/guides";
import { buildSubmitSongIssueUrl } from "@/features/import/contribute";
import { DeleteImportedSongButton } from "@/features/import/delete-imported-song-button";
import { loadImportedSongs } from "@/features/import/imported-songs";
import { isHttpUrl, parseSheet, type Song } from "@/features/sheet/notation";
import { SongPlayer } from "@/features/sheet/song-player";
import { songList } from "@/songs/song-list";

const BACK_LINK_CLASS =
  "inline-flex items-center gap-1 rounded-full bg-white/60 px-3 py-1.5 text-sm font-bold text-ink/70 ring-1 ring-white transition hover:bg-white";

/**
 * 谱面页主体：按 ?id= 先在内置曲库里找，找不到再找本机导入的谱面，在浏览器里解析渲染。
 * 整站是静态导出，谱面不在构建时生成页面，以后接入玩家上传时只需换掉取数据的来源。
 */
export function SongDetail() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  /** 读取本机导入的谱面之前为 null。 */
  const [importedSongs, setImportedSongs] = useState<Song[] | null>(null);
  const importedSong = importedSongs?.find((item) => item.id === id);
  const song = songList.find((item) => item.id === id) ?? importedSong;

  useEffect(() => {
    setImportedSongs(loadImportedSongs());
  }, []);

  useEffect(() => {
    if (song !== undefined) {
      document.title = `${song.title} 竖笛按键谱 · 布谷琴谱`;
    }
  }, [song]);

  // 本机导入还没读出来时不知道谱面在不在，先不渲染，避免闪一下「谱面不存在」。
  if (song === undefined && importedSongs === null) {
    return null;
  }

  if (song === undefined) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-16 text-center">
        <h1 className="text-2xl font-black">谱面不存在</h1>
        <p className="mt-2 font-semibold text-ink/55">链接可能写错了，或者这份谱面已经下架。</p>
        <Link href="/" className={`mt-6 ${BACK_LINK_CLASS}`}>
          ← 回到曲库
        </Link>
      </main>
    );
  }

  const sheet = parseSheet(song.sheet);

  return (
    <main className="mx-auto max-w-5xl px-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link href="/" className={BACK_LINK_CLASS}>
          ← 曲库
        </Link>
        <Link
          href={`/guide?instrument=${song.instrument ?? DEFAULT_INSTRUMENT}`}
          onClick={() => {
            sessionStorage.setItem(LAST_SONG_URL_STORAGE_KEY, `/song?id=${song.id}`);
          }}
          className={BACK_LINK_CLASS}
        >
          弹奏小技巧 →
        </Link>
      </div>
      <header className="mb-5">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-3xl font-black sm:text-4xl">{song.title}</h1>
          {/* 谱面已经不存在了，用 replace 避免后退回到这一页。 */}
          {importedSong !== undefined && (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              <Link
                href={`/create?id=${importedSong.id}`}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-ink/75 ring-1 ring-[#e8d2c3] transition hover:bg-cream"
              >
                ✎ 编辑
              </Link>
              <a
                href={buildSubmitSongIssueUrl(importedSong)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-[#d46f38] ring-1 ring-peach/60 transition hover:bg-peach hover:text-white"
              >
                投稿到曲库 ↗
              </a>
              <DeleteImportedSongButton song={importedSong} onDeleted={() => router.replace("/")} />
            </div>
          )}
        </div>
        {song.subtitle !== undefined && (
          <p className="mt-1 font-semibold text-ink/55">{song.subtitle}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-bold">
          {song.difficulty !== undefined && (
            <span className="flex">
              {[1, 2, 3].map((star) => (
                <StarIcon key={star} className="size-5" filled={star <= song.difficulty!} />
              ))}
            </span>
          )}
          {importedSong !== undefined && (
            <span className="rounded-full bg-lilac/30 px-2.5 py-0.5 text-ink/70">
              本机谱面 · 仅存在本设备浏览器
            </span>
          )}
          {song.tags?.map((tag) => (
            <span key={tag} className="rounded-full bg-white/70 px-2.5 py-0.5 text-ink/70">
              {tag}
            </span>
          ))}
          <span className="text-ink/50">
            {song.bpm} BPM · {sheet.bars.length} 小节 · {sheet.notes.length} 个音
            {song.author !== undefined && (
              <>
                {" · 整理："}
                {song.author_url !== undefined && isHttpUrl(song.author_url) ? (
                  <a
                    href={song.author_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-ink/30 underline-offset-2 transition hover:text-ink hover:decoration-ink"
                  >
                    {song.author} ↗
                  </a>
                ) : (
                  song.author
                )}
              </>
            )}
          </span>
        </div>
        {song.notes !== undefined && (
          <p className="mt-2.5 rounded-2xl bg-white/55 px-3.5 py-2 text-xs font-semibold text-ink/65 ring-1 ring-white">
            说明：{song.notes}
          </p>
        )}
      </header>
      {/* 以 id 作 key：在页面内切换到另一份谱面时，播放状态整体重置。 */}
      <SongPlayer key={song.id} song={song} sheet={sheet} />
    </main>
  );
}
