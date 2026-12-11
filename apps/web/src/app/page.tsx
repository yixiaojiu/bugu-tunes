import Link from "next/link";
import { StarIcon } from "@/components/decorations";
import { AccountBar } from "@/features/community/account-bar";
import { CommunitySongSection } from "@/features/community/community-song-section";
import { DEFAULT_INSTRUMENT } from "@/features/guide/guides";
import { GITHUB_REPO_URL } from "@/features/import/contribute";
import { ImportedSongList } from "@/features/import/imported-song-list";
import { InstallButton } from "@/features/install/install-button";
import { NOTE_KEYS } from "@/features/sheet/notation";
import { SongCard } from "@/features/sheet/song-card";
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

const STEPS = [
  { title: "试听", text: "先听一遍旋律，键位会跟着亮起来" },
  { title: "跟弹", text: "按对了才往下走，不着急，先记住顺序" },
  { title: "节奏", text: "跟着节拍弹，练熟了就去游戏里演奏" },
];

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-4">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: 静态受控 JSON-LD 结构化数据，不含外部用户输入
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />
      <section className="relative pt-4 pb-8 text-center">
        <div className="mb-3 flex items-center justify-between gap-2">
          <AccountBar />
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="在 GitHub 上查看项目源码"
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/60 p-2 text-sm font-bold text-ink/70 ring-1 ring-white transition hover:bg-white sm:px-3 sm:py-1.5"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
              <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.53.1.72-.23.72-.51 0-.25-.01-.92-.01-1.8-2.92.63-3.54-1.41-3.54-1.41-.48-1.21-1.17-1.54-1.17-1.54-.95-.65.07-.64.07-.64 1.06.07 1.61 1.08 1.61 1.08.94 1.61 2.46 1.14 3.06.87.09-.68.37-1.14.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.03 10.03 0 0 1 5.26 0c2-1.36 2.88-1.08 2.88-1.08.57 1.45.21 2.51.1 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.71.97.71 1.95 0 1.41-.01 2.55-.01 2.89 0 .28.19.61.73.51A10.51 10.51 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5Z" />
            </svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>
        </div>
        <div className="mx-auto mb-3 flex w-fit items-center gap-2">
          <StarIcon className="size-9 -rotate-12" filled />
          <h1 className="text-4xl font-black tracking-wide sm:text-5xl">布谷琴谱</h1>
          <StarIcon className="size-7 rotate-12" filled />
        </div>
        <p className="font-bold text-ink/60">星布谷地竖笛按键谱 · 没学过乐器也能弹出一首歌</p>
        <InstallButton />

        <div className="mx-auto mt-6 max-w-2xl rounded-[2rem] bg-white/65 p-4 ring-1 ring-white sm:p-6">
          <div className="flex justify-center gap-1.5 sm:gap-3">
            {NOTE_KEYS.map(({ key, degree, solfege }) => (
              <div key={key} className="flex flex-col items-center gap-1">
                <div className="flex size-10 flex-col items-center justify-center rounded-full bg-white shadow-[0_3px_0_#f0d9c8] sm:size-14">
                  <span className="text-lg leading-none font-black sm:text-2xl">{degree}</span>
                  <span className="text-[9px] font-bold text-ink/50 sm:text-[11px]">{solfege}</span>
                </div>
                <span className="rounded bg-ink px-1 text-[10px] font-black text-white">{key}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm font-semibold text-ink/60">
            游戏里的竖笛只有 7 个音，谱子上的字母就是要按的键
            <span className="mx-1.5 text-ink/30">·</span>
            <Link
              href={`/guide?instrument=${DEFAULT_INSTRUMENT}`}
              className="font-bold text-[#d46f38] underline decoration-peach/50 underline-offset-2 transition hover:decoration-peach"
            >
              弹奏小技巧 →
            </Link>
          </p>
          <div className="mt-4 grid gap-2 text-left sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <div key={step.title} className="flex gap-2 rounded-2xl bg-cream/80 p-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-peach text-xs font-black text-white">
                  {index + 1}
                </span>
                <div>
                  <div className="font-black">{step.title}</div>
                  <div className="text-xs font-semibold text-ink/55">{step.text}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl bg-[#ffe7ef] p-3 sm:flex-row sm:justify-between sm:pl-4 sm:text-left">
            <div>
              <div className="font-black">想弹的歌曲库里没有？</div>
              <div className="text-xs font-semibold text-ink/55">
                自己动手写一首竖笛按键谱，或让 AI 帮你把任意歌改编后导入试听练习
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap justify-center gap-2">
              <Link
                href="/create"
                className="rounded-full bg-peach px-4 py-2 text-sm font-black text-white shadow-[0_4px_0_#e07f4a] transition hover:brightness-105"
              >
                自己写谱 →
              </Link>
              <Link
                href="/import"
                className="rounded-full bg-white px-4 py-2 text-sm font-black text-ink shadow-[0_4px_0_#f0d9c8] transition hover:bg-cream"
              >
                AI 导入
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-xl font-black">竖笛曲库</h2>
          <Link
            href="/import#contribute"
            className="text-sm font-bold text-ink/55 transition hover:text-ink"
          >
            想投稿谱面？→
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {songList.map((song, index) => (
            <SongCard key={song.id} song={song} index={index} prefetch={index === 0} />
          ))}
          <Link
            href="/create"
            className="flex min-h-40 flex-col items-center justify-center gap-1 rounded-[1.75rem] border-2 border-dashed border-peach/50 bg-white/40 p-4 text-center transition hover:-translate-y-1 hover:bg-white/70"
          >
            <span className="grid size-10 place-items-center rounded-full bg-peach text-xl font-black text-white">
              ✎
            </span>
            <span className="mt-1 text-lg font-black">自己写谱</span>
            <span className="text-sm font-semibold text-ink/55">
              边听音边写竖笛按键谱，随时试听保存
            </span>
          </Link>
          <Link
            href="/import"
            className="flex min-h-40 flex-col items-center justify-center gap-1 rounded-[1.75rem] border-2 border-dashed border-peach/50 bg-white/40 p-4 text-center transition hover:-translate-y-1 hover:bg-white/70"
          >
            <span className="grid size-10 place-items-center rounded-full bg-peach text-2xl font-black text-white">
              +
            </span>
            <span className="mt-1 text-lg font-black">导入谱面</span>
            <span className="text-sm font-semibold text-ink/55">
              用 AI 把任意歌改编成竖笛按键谱
            </span>
          </Link>
        </div>
      </section>
      <CommunitySongSection builtinSongIds={songList.map((song) => song.id)} />
      <ImportedSongList />
    </main>
  );
}
