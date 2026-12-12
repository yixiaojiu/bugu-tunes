import Link from "next/link";
import { StarIcon } from "@/components/decorations";
import { AccountBar } from "@/features/community/account-bar";
import { DEFAULT_INSTRUMENT } from "@/features/guide/guides";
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
          <AccountBar />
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
      <SongLibrary staticSongs={songList.map(songSummary)} />
      <div className="mt-6 text-center">
        <InstallButton />
      </div>
    </main>
  );
}
