"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LanguageSelect } from "@/components/language-select";
import type { PublishedSong } from "@/features/sheet/notation";
import { UsageContent } from "./usage-content";
import { type Chapter, groups, UsageNav } from "./usage-nav";

const chapters: Chapter[] = groups.flatMap(({ pages }) => [...pages]);

export function UsageGuide({ example }: { example: PublishedSong }) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<Chapter>("integrations");
  const drawer = useRef<HTMLDialogElement>(null);
  const article = useRef<HTMLElement>(null);

  useEffect(() => {
    function readChapter() {
      const hash = location.hash.slice(1);
      if (!hash || hash === "developers") setCurrent("integrations");
      else {
        const page = chapters.find((id) => id === hash);
        if (page) setCurrent(page);
      }
    }
    function navigate() {
      readChapter();
      article.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    readChapter();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  const title = t(`usage.${current === "integrations" ? "start" : current}`);
  return (
    <main className="mx-auto max-w-5xl px-4 pb-4 text-ink sm:px-6">
      <title>{`${title} · ${t("usage.developers")} · ${t("site.name")}`}</title>
      <header className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between gap-2 px-4 py-3 max-md:rounded-b-2xl max-md:bg-cream/85 max-md:backdrop-blur-md md:static md:mb-5">
        <Link
          href="/"
          className="rounded-full bg-white/75 px-3 py-2 text-xs font-extrabold hover:bg-white sm:px-4 sm:text-sm"
        >
          {t("site.back")}
        </Link>
        <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-2 font-black md:flex">
          <img
            src="/icons/icon-192.png"
            alt=""
            width={32}
            height={32}
            className="-rotate-6 rounded-xl ring-2 ring-white"
          />
          {t("usage.developers")}
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => drawer.current?.showModal()}
          className="inline-flex min-h-10 items-center gap-1 rounded-full bg-ink px-3 text-xs font-extrabold text-white md:hidden"
        >
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M3 5h14M3 10h14M3 15h9" />
          </svg>
          {t("usage.contents")}
        </button>
        <LanguageSelect />
      </header>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Esc 由原生 dialog 处理 */}
      <dialog
        ref={drawer}
        aria-label={t("usage.contents")}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] overscroll-contain rounded-r-3xl bg-cream text-ink backdrop:bg-ink/30 backdrop:backdrop-blur-sm"
      >
        <div className="min-h-full p-4">
          <div className="mb-5 flex items-center justify-between gap-2 pl-4 font-black">
            {t("usage.developers")}
            <button
              type="button"
              aria-label={t("common.close")}
              onClick={() => drawer.current?.close()}
              className="size-10 rounded-full bg-white text-xl"
            >
              ×
            </button>
          </div>
          <UsageNav current={current} onChoose={() => drawer.current?.close()} />
        </div>
      </dialog>
      <div className="grid items-start gap-6 md:grid-cols-[13rem_minmax(0,1fr)] lg:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="sticky top-5 hidden max-h-[calc(100dvh-2.5rem)] overflow-y-auto overscroll-contain rounded-3xl bg-white/55 px-3 py-5 ring-1 ring-white md:block">
          <UsageNav current={current} />
        </aside>
        <article
          ref={article}
          tabIndex={-1}
          aria-labelledby="chapter-title"
          className="min-w-0 rounded-3xl bg-white/80 p-5 text-sm leading-6 font-semibold wrap-anywhere text-ink/85 shadow-[0_4px_0_#4b3a5508] ring-1 ring-white outline-none sm:p-8 sm:text-base sm:leading-7"
        >
          <UsageContent key={current} chapter={current} title={title} example={example} />
        </article>
      </div>
    </main>
  );
}
