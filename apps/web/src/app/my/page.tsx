"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AccountBar } from "@/features/community/account-bar";
import { isCommunityApiEnabled } from "@/features/community/api";
import { MySubmissions } from "@/features/community/community-song-section";
import { ImportedSongList } from "@/features/import/imported-song-list";
import { useFavorites } from "@/features/library/favorite-button";
import { SongCard } from "@/features/sheet/song-card";

const tabs = [
  { id: null, label: "我的收藏", href: "/my" },
  { id: "local", label: "本机谱面", href: "/my?tab=local" },
  { id: "submissions", label: "我的投稿", href: "/my?tab=submissions" },
];

function Favorites() {
  const songs = useFavorites();
  return (
    <section className="mt-6">
      <h2 className="text-xl font-black">我的收藏 · {songs.length} 首</h2>
      <p className="mt-1 mb-4 text-sm font-semibold text-ink/65">
        收藏保存在当前浏览器，所有账号共享。清除浏览器数据后，收藏也会被删除。
      </p>
      {songs.length === 0 ? (
        <div className="rounded-3xl bg-white/60 p-8 text-center">
          <p className="font-bold text-ink/70">点一下曲目旁的爱心，喜欢的谱面就会出现在这里。</p>
          <Link
            className="mt-4 inline-block rounded-full bg-ink px-5 py-2 font-black text-white"
            href="/"
          >
            去曲库找歌 →
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {songs.map((song, index) => (
            <SongCard key={song.id} song={song} index={index} />
          ))}
        </div>
      )}
    </section>
  );
}

function MyLibrary() {
  const tab = useSearchParams().get("tab");
  const apiEnabled = isCommunityApiEnabled();

  return (
    <>
      <nav
        aria-label="我的曲谱"
        className="inline-flex rounded-full bg-white/55 p-1 text-sm font-black ring-1 ring-white"
      >
        {tabs.map(
          ({ id, label, href }) =>
            (id !== "submissions" || apiEnabled) && (
              <Link
                key={href}
                href={href}
                prefetch={false}
                replace
                scroll={false}
                aria-current={tab === id ? "page" : undefined}
                className="rounded-full px-3 py-2 text-ink/75 transition hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:text-white sm:px-5"
              >
                {label}
              </Link>
            ),
        )}
      </nav>
      {tab === null && <Favorites />}
      {tab === "local" && <ImportedSongList />}
      {tab === "submissions" && apiEnabled && <MySubmissions />}
    </>
  );
}

export default function MyPage() {
  return (
    <main className="mx-auto max-w-5xl px-4">
      <header className="my-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="rounded-full bg-white/70 px-4 py-2 text-sm font-black text-ink/75 hover:bg-white"
        >
          ← 曲库
        </Link>
        <AccountBar />
      </header>
      <h1 className="mt-8 mb-5 text-3xl font-black">我的曲谱</h1>
      <Suspense>
        <MyLibrary />
      </Suspense>
    </main>
  );
}
