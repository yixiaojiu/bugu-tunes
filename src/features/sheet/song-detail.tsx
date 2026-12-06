"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { StarIcon } from "@/components/decorations";
import { parseSheet } from "@/features/sheet/notation";
import { SongPlayer } from "@/features/sheet/song-player";
import { songList } from "@/songs/song-list";

const BACK_LINK_CLASS =
  "inline-flex items-center gap-1 rounded-full bg-white/60 px-3 py-1.5 text-sm font-bold text-ink/70 ring-1 ring-white transition hover:bg-white";

/**
 * 谱面页主体：按 ?id= 找到谱面并在浏览器里解析渲染。
 * 整站是静态导出，谱面不在构建时生成页面，以后接入玩家上传时只需换掉取数据的来源。
 */
export function SongDetail() {
  const id = useSearchParams().get("id");
  const song = songList.find((item) => item.id === id);

  useEffect(() => {
    if (song !== undefined) {
      document.title = `${song.title} 按键谱 · 布谷琴谱`;
    }
  }, [song]);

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
      <Link href="/" className={`mb-3 ${BACK_LINK_CLASS}`}>
        ← 曲库
      </Link>
      <header className="mb-5">
        <h1 className="text-3xl font-black sm:text-4xl">{song.title}</h1>
        <p className="mt-1 font-semibold text-ink/55">{song.subtitle}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-bold">
          <span className="flex">
            {[1, 2, 3].map((star) => (
              <StarIcon key={star} className="size-5" filled={star <= song.difficulty} />
            ))}
          </span>
          {song.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-white/70 px-2.5 py-0.5 text-ink/70">
              {tag}
            </span>
          ))}
          <span className="text-ink/50">
            {song.bpm} BPM · {sheet.bars.length} 小节 · {sheet.notes.length} 个音 · 整理：
            {song.author}
          </span>
        </div>
      </header>
      {/* 以 id 作 key：在页面内切换到另一份谱面时，播放状态整体重置。 */}
      <SongPlayer key={song.id} song={song} sheet={sheet} />
    </main>
  );
}
