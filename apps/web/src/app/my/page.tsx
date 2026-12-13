"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useTranslation } from "react-i18next";
import { AccountBar } from "@/features/community/account-bar";
import { isCommunityApiEnabled } from "@/features/community/api";
import { MySubmissions } from "@/features/community/community-song-section";
import { ImportedSongList } from "@/features/import/imported-song-list";
import { useFavorites } from "@/features/library/favorite-button";
import { SongCard } from "@/features/sheet/song-card";

function Favorites() {
  const { t } = useTranslation();
  const songs = useFavorites();
  return (
    <section className="mt-6">
      <h2 className="text-xl font-black">
        {t("my.favorites")} · {t("library.count", { count: songs.length })}
      </h2>
      <p className="mt-1 mb-4 text-sm font-semibold text-ink/65">{t("my.saved")}</p>
      {songs.length === 0 ? (
        <div className="rounded-3xl bg-white/60 px-5 py-6 text-center">
          <Image
            src="/yuno/heart.webp"
            alt=""
            width={112}
            height={112}
            unoptimized
            className="mx-auto mb-3"
          />
          <p className="font-bold text-ink/70">{t("my.empty")}</p>
          <Link
            className="mt-4 inline-block rounded-full bg-ink px-5 py-2 font-black text-white"
            href="/"
          >
            {t("my.browse")}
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
  const { t } = useTranslation();
  const tabs = [
    { id: null, label: t("my.favorites"), href: "/my" },
    { id: "local", label: t("my.local"), href: "/my?tab=local" },
    { id: "submissions", label: t("my.submissions"), href: "/my?tab=submissions" },
  ];
  const tab = useSearchParams().get("tab");
  const apiEnabled = isCommunityApiEnabled();

  return (
    <>
      <nav
        aria-label={t("site.my")}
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
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-5xl px-4">
      <title>{`${t("site.my")} · ${t("site.name")}`}</title>
      <header className="my-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="rounded-full bg-white/70 px-4 py-2 text-sm font-black text-ink/75 hover:bg-white"
        >
          {t("site.back")}
        </Link>
        <AccountBar />
      </header>
      <h1 className="mt-8 mb-5 text-3xl font-black">{t("site.my")}</h1>
      <Suspense>
        <MyLibrary />
      </Suspense>
    </main>
  );
}
