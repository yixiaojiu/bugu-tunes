"use client";

import type { CommunitySong } from "@bugu-tunes/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { StarIcon } from "@/components/decorations";
import { fetchCommunitySong, isCommunityApiEnabled } from "@/features/community/api";
import { findOwnerCredential } from "@/features/community/owner-store";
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
 * 谱面页主体：按 ?id= 依次查找内置曲库 -> 本机导入 -> 玩家社区曲库，在浏览器里解析渲染。
 */
export function SongDetail() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const apiEnabled = isCommunityApiEnabled();

  const builtinSong = songList.find((item) => item.id === id);
  /** 读取本机导入的谱面之前为 null。 */
  const [importedSongs, setImportedSongs] = useState<Song[] | null>(null);
  const [communitySong, setCommunitySong] = useState<CommunitySong | null>(null);
  const [communityChecked, setCommunityChecked] = useState(
    builtinSong !== undefined || !apiEnabled || id === null,
  );
  const [canEditCommunity, setCanEditCommunity] = useState(false);

  const importedSong = importedSongs?.find((item) => item.id === id);
  const song: Song | undefined = builtinSong ?? importedSong ?? communitySong ?? undefined;

  useEffect(() => {
    const local = loadImportedSongs();
    setImportedSongs(local);

    if (id === null || builtinSong !== undefined || local.some((item) => item.id === id)) {
      setCommunitySong(null);
      setCommunityChecked(true);
      setCanEditCommunity(false);
      return;
    }

    if (!apiEnabled) {
      setCommunitySong(null);
      setCommunityChecked(true);
      setCanEditCommunity(false);
      return;
    }

    let cancelled = false;
    setCommunityChecked(false);
    setCanEditCommunity(findOwnerCredential(id) !== undefined);

    void fetchCommunitySong(id)
      .then((found) => {
        if (!cancelled) {
          setCommunitySong(found);
          setCommunityChecked(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCommunitySong(null);
          setCommunityChecked(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [apiEnabled, builtinSong, id]);

  useEffect(() => {
    if (song !== undefined) {
      document.title = `${song.title} 竖笛按键谱 · 布谷琴谱`;
    }
  }, [song]);

  // 本机导入或社区曲库还没查完前先不渲染，避免闪一下「谱面不存在」。
  if (song === undefined && (importedSongs === null || !communityChecked)) {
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
  const isCommunitySong =
    builtinSong === undefined && importedSong === undefined && communitySong !== null;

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
          {importedSong !== undefined && (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              <Link
                href={`/create?id=${importedSong.id}`}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-ink/75 ring-1 ring-[#e8d2c3] transition hover:bg-cream"
              >
                ✎ 编辑
              </Link>
              {apiEnabled ? (
                <Link
                  href={`/create?id=${importedSong.id}`}
                  prefetch={false}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-[#d46f38] ring-1 ring-peach/60 transition hover:bg-peach hover:text-white"
                >
                  投稿到公共曲库 →
                </Link>
              ) : (
                <a
                  href={buildSubmitSongIssueUrl(importedSong)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-[#d46f38] ring-1 ring-peach/60 transition hover:bg-peach hover:text-white"
                >
                  投稿到曲库 ↗
                </a>
              )}
              <DeleteImportedSongButton song={importedSong} onDeleted={() => router.replace("/")} />
            </div>
          )}
          {isCommunitySong && canEditCommunity && (
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href={`/create?communityId=${song.id}`}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-[#d46f38] ring-1 ring-peach/60 transition hover:bg-peach hover:text-white"
              >
                ✎ 修订我的谱面
              </Link>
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
          {isCommunitySong && (
            <span className="rounded-full bg-[#dff5e8] px-2.5 py-0.5 text-[#1f7a4c]">玩家投稿</span>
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
