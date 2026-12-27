"use client";
import Image from "next/image";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { StarIcon } from "@/components/decorations";
import { LanguageSelect } from "@/components/language-select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AnnouncementIcon, AnnouncementDetail } from "@/features/announcement/announcement";
import { announcementText, useAnnouncements } from "@/features/announcement/use-announcements";
import { AccountBar } from "@/features/community/account-bar";
import { DEFAULT_INSTRUMENT } from "@/features/guide/guides";
import { GITHUB_REPO_URL } from "@/lib/site";

export function HomeHeader() {
  const { t, i18n } = useTranslation();
  const { banner, unread, markRead, open, detail, now, close } = useAnnouncements();
  return (
    <header className="pt-2 pb-5 text-center">
      <title>{t("site.title")}</title>
      <nav
        aria-label={t("site.nav")}
        className="mb-6 flex flex-wrap items-center justify-end gap-1.5 text-xs sm:text-sm font-black"
      >
        <Link
          href="/my"
          prefetch={false}
          className="mr-auto inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-2 sm:px-4 ring-1 ring-white transition hover:bg-white"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-[#ef6992]">
            <path d="M12 21C9 18.7 2 14 2 8.4a5.6 5.6 0 0 1 10-3.3 5.6 5.6 0 0 1 10 3.3C22 14 15 18.7 12 21Z" />
          </svg>
          {t("site.my")}
        </Link>
        <LanguageSelect />
        <div className="flex min-w-0 items-center gap-2 whitespace-nowrap [&>div]:min-w-0 [&>div]:flex-nowrap [&>div>button:first-child]:min-w-0">
          <AccountBar />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("site.more")}
              className="group relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-full bg-white/75 text-ink/75 ring-1 ring-white transition hover:bg-white hover:text-ink data-[state=open]:bg-white sm:h-8 sm:w-auto sm:px-3"
            >
              {unread.length > 0 && (
                <span className="absolute top-0 right-0 size-2.5 rounded-full bg-[#ef5681] ring-2 ring-white" />
              )}
              <svg aria-hidden viewBox="0 0 20 20" className="size-5 fill-current sm:hidden">
                <circle cx="4" cy="10" r="1.7" />
                <circle cx="10" cy="10" r="1.7" />
                <circle cx="16" cy="10" r="1.7" />
              </svg>
              <span className="hidden sm:inline">{t("site.more")}</span>
              <svg
                aria-hidden
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="hidden size-4 text-ink/65 transition-transform group-data-[state=open]:rotate-180 sm:block"
              >
                <path d="m4 6 4 4 4-4" />
              </svg>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem asChild>
                <Link prefetch={false} href="/announcements">
                  <AnnouncementIcon />
                  {t("announcements.title")}
                  {unread.length > 0 && (
                    <span className="ml-auto size-2 rounded-full bg-[#ef5681]">
                      <span className="sr-only">{t("announcements.unread")}</span>
                    </span>
                  )}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/support" prefetch={false}>
                  <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-[#ef6992]">
                    <path d="M12 21C9 18.7 2 14 2 8.4a5.6 5.6 0 0 1 10-3.3 5.6 5.6 0 0 1 10 3.3C22 14 15 18.7 12 21Z" />
                  </svg>
                  {t("support.title")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/friends">
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    className="size-4 text-[#916bc4]"
                  >
                    <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.8M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.8" />
                  </svg>
                  {t("friends.title")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/usage">
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    className="size-4"
                  >
                    <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" />
                  </svg>
                  {t("usage.developers")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("site.github")}
                  title={t("site.github")}
                >
                  <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
                    <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.53.1.72-.23.72-.51 0-.25-.01-.92-.01-1.8-2.92.63-3.54-1.41-3.54-1.41-.48-1.21-1.17-1.54-1.17-1.54-.95-.65.07-.64.07-.64 1.06.07 1.61 1.08 1.61 1.08.94 1.61 2.46 1.14 3.06.87.09-.68.37-1.14.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.03 10.03 0 0 1 5.26 0c2-1.36 2.88-1.08 2.88-1.08.57 1.45.21 2.51.1 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.71.97.71 1.95 0 1.41-.01 2.55-.01 2.89 0 .28.19.61.73.51A10.51 10.51 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5Z" />
                  </svg>
                  GitHub
                  <svg
                    aria-hidden
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="ml-auto size-4 text-ink/50"
                  >
                    <path d="M5 15 15 5M6 5h9v9" />
                  </svg>
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>
      <div className="mx-auto mb-3 flex w-fit items-center gap-3 sm:gap-4">
        <Image
          src="/icons/icon-192.png"
          alt=""
          width={72}
          height={72}
          unoptimized
          loading="eager"
          className="size-14 -rotate-6 rounded-[32%] border-[3px] border-white shadow-[0_4px_0_#f0d9c8] sm:size-[72px]"
        />
        <h1 className="text-[clamp(1.5rem,8.8vw,2.25rem)] font-black tracking-wide sm:text-5xl">
          {t("site.name")}
        </h1>
        <StarIcon className="size-5 rotate-12 sm:size-7" filled />
      </div>

      <p className="text-balance text-sm font-bold text-ink/70 sm:text-base">{t("site.tagline")}</p>
      <nav
        aria-label={t("site.tools")}
        className="mx-auto mt-4 grid w-fit grid-cols-2 items-center justify-items-stretch gap-2 text-xs min-[390px]:text-sm min-[480px]:flex font-black whitespace-nowrap"
      >
        <Link
          href="/create"
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-ink px-2.5 py-2 sm:px-4 text-white transition hover:brightness-125"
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
        <Link
          href="/download"
          prefetch={false}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white/70 px-2.5 py-2 sm:px-4 ring-1 ring-white hover:bg-white"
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
            <path d="M10 2v10m-4-4 4 4 4-4M3 13v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3" />
          </svg>
          {t("download.title")}
        </Link>
      </nav>
      {banner && (
        <div className="mx-auto mt-4 flex max-w-2xl items-center rounded-3xl bg-white/70 px-1 text-sm font-bold ring-1 ring-white">
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-full py-3 pr-1 pl-3 text-left hover:text-[#ac5021]"
            onClick={() => open(banner)}
          >
            <AnnouncementIcon />
            {banner.priority === "important" && (
              <span className="shrink-0 rounded-full bg-[#ffe5eb] px-2 py-0.5 text-xs text-[#b54153]">
                {t("announcements.important")}
              </span>
            )}
            <span className="truncate">{announcementText(banner, i18n.language).title}</span>
            <span aria-hidden="true" className="ml-auto text-lg leading-none">
              ›
            </span>
          </button>
          <button
            type="button"
            className="size-10 shrink-0 rounded-full text-xl text-ink/60 hover:bg-white"
            aria-label={t("announcements.dismiss")}
            onClick={() => markRead(banner)}
          >
            ×
          </button>
        </div>
      )}
      {detail && <AnnouncementDetail item={detail} now={now} close={close} />}
    </header>
  );
}
