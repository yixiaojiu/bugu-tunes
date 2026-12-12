import Link from "next/link";
import { StarIcon } from "@/components/decorations";
import { AccountBar } from "@/features/community/account-bar";
import { DEFAULT_INSTRUMENT } from "@/features/guide/guides";
import { GITHUB_REPO_URL } from "@/features/import/contribute";
import { InstallButton } from "@/features/install/install-button";
import { songSummary } from "@/features/library/saved-songs";
import { SongLibrary } from "@/features/library/song-library";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { songList } from "@/songs/song-list";

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: SITE_NAME,
      url: SITE_URL,
      inLanguage: "zh-CN",
      description: SITE_DESCRIPTION,
    },
    {
      "@type": "WebApplication",
      name: SITE_NAME,
      url: SITE_URL,
      applicationCategory: "MusicApplication",
      operatingSystem: "Any",
      inLanguage: "zh-CN",
      isAccessibleForFree: true,
      description: SITE_DESCRIPTION,
      about: {
        "@type": "VideoGame",
        name: "星布谷地",
      },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "CNY",
      },
    },
  ],
};

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-4">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: 静态受控 JSON-LD 结构化数据，不含外部用户输入
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />
      <header className="pt-2 pb-5 text-center">
        <nav
          aria-label="主导航"
          className="mb-6 flex flex-wrap items-center justify-between gap-2 text-sm font-black"
        >
          <Link
            href="/my"
            prefetch={false}
            className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 ring-1 ring-white transition hover:bg-white"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-[#ef6992]">
              <path d="M12 21C9 18.7 2 14 2 8.4a5.6 5.6 0 0 1 10-3.3 5.6 5.6 0 0 1 10 3.3C22 14 15 18.7 12 21Z" />
            </svg>
            我的曲谱
          </Link>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <AccountBar />
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="在 GitHub 上查看项目源码"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/60 p-2 text-sm font-bold text-ink/70 ring-1 ring-white transition hover:bg-white sm:px-3 sm:py-1.5"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
                <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.53.1.72-.23.72-.51 0-.25-.01-.92-.01-1.8-2.92.63-3.54-1.41-3.54-1.41-.48-1.21-1.17-1.54-1.17-1.54-.95-.65.07-.64.07-.64 1.06.07 1.61 1.08 1.61 1.08.94 1.61 2.46 1.14 3.06.87.09-.68.37-1.14.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.03 10.03 0 0 1 5.26 0c2-1.36 2.88-1.08 2.88-1.08.57 1.45.21 2.51.1 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.71.97.71 1.95 0 1.41-.01 2.55-.01 2.89 0 .28.19.61.73.51A10.51 10.51 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5Z" />
              </svg>
              <span className="hidden sm:inline">GitHub</span>
            </a>
          </div>
        </nav>
        <div className="mx-auto mb-3 flex w-fit items-center gap-2">
          <StarIcon className="size-9 -rotate-12" filled />
          <h1 className="text-4xl font-black tracking-wide sm:text-5xl">布谷琴谱</h1>
          <StarIcon className="size-7 rotate-12" filled />
        </div>

        <p className="text-sm font-bold text-ink/70 sm:text-base">
          星布谷地竖笛按键谱 · 试听、跟弹、练节奏
        </p>
        <nav
          aria-label="创作与指南"
          className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm font-black whitespace-nowrap"
        >
          <Link
            href="/create"
            className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-2 sm:px-4 text-white transition hover:brightness-125"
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
            自己写谱
          </Link>
          <Link
            href="/import"
            className="rounded-full bg-white/70 px-3 py-2 sm:px-4 ring-1 ring-white hover:bg-white"
          >
            AI 导入
          </Link>
          <Link
            href={`/guide?instrument=${DEFAULT_INSTRUMENT}`}
            className="rounded-full bg-white/70 px-3 py-2 sm:px-4 ring-1 ring-white hover:bg-white"
          >
            弹奏指南
          </Link>
        </nav>
      </header>
      <SongLibrary builtins={songList.map(songSummary)} />
      <div className="mt-6 text-center">
        <InstallButton />
      </div>
    </main>
  );
}
