"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useTranslation } from "react-i18next";
import { AccountBar } from "@/features/community/account-bar";
import { isCommunityApiEnabled } from "@/features/community/api";
import { MySubmissions } from "@/features/community/community-song-section";
import { ImportedSongList } from "@/features/import/imported-song-list";
import { FavoritesManager } from "@/features/library/favorites-manager";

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
      {tab === null && <FavoritesManager />}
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
