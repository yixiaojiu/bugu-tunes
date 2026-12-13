"use client";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { StarIcon } from "@/components/decorations";
import { LanguageSelect } from "@/components/language-select";
import { AccountBar } from "@/features/community/account-bar";
import { DEFAULT_INSTRUMENT } from "@/features/guide/guides";
export function HomeHeader() {
  const { t } = useTranslation();
  return (
    <header className="pt-2 pb-5 text-center">
      <title>{t("site.title")}</title>
      <nav
        aria-label={t("site.nav")}
        className="mb-6 flex flex-wrap items-center justify-between gap-1.5 text-xs sm:text-sm font-black"
      >
        <Link
          href="/my"
          prefetch={false}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-2 sm:px-4 ring-1 ring-white transition hover:bg-white"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-[#ef6992]">
            <path d="M12 21C9 18.7 2 14 2 8.4a5.6 5.6 0 0 1 10-3.3 5.6 5.6 0 0 1 10 3.3C22 14 15 18.7 12 21Z" />
          </svg>
          {t("site.my")}
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <LanguageSelect />
          <AccountBar />
        </div>
      </nav>
      <div className="mx-auto mb-3 flex w-fit items-center gap-2">
        <StarIcon className="size-7 -rotate-12 sm:size-9" filled />
        <h1 className="text-3xl font-black tracking-wide min-[375px]:text-4xl sm:text-5xl">
          {t("site.name")}
        </h1>
        <StarIcon className="size-6 rotate-12 sm:size-7" filled />
      </div>

      <p className="text-balance text-sm font-bold text-ink/70 sm:text-base">{t("site.tagline")}</p>
      <nav
        aria-label={t("site.tools")}
        className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-xs min-[390px]:text-sm font-black whitespace-nowrap"
      >
        <Link
          href="/create"
          className="inline-flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-2 sm:px-4 text-white transition hover:brightness-125"
        >
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 17l4-1L17 6l-3-3L4 13Zm8-11 3 3" />
          </svg>
          {t("site.create")}
        </Link>
        <Link
          href="/import"
          className="rounded-full bg-white/70 px-2.5 py-2 sm:px-4 ring-1 ring-white hover:bg-white"
        >
          {t("site.import")}
        </Link>
        <Link
          href={`/guide?instrument=${DEFAULT_INSTRUMENT}`}
          className="rounded-full bg-white/70 px-2.5 py-2 sm:px-4 ring-1 ring-white hover:bg-white"
        >
          {t("site.guide")}
        </Link>
      </nav>
    </header>
  );
}
