"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { StarIcon } from "@/components/decorations";

type ClientRelease = {
  versionCode: number;
  versionName: string;
  publishedAt: string;
  notes: string;
  size: number;
  sha256: string;
  sources: { name: string; url: string; password?: string }[];
};

function sourcePriority(name: string) {
  if (name === "夸克网盘") return -1;
  if (name === "百度网盘") return 1;
  return 0;
}

function ReleaseLinks({ release, heading }: { release: ClientRelease; heading: string }) {
  const { t } = useTranslation();
  const sources = [...release.sources].sort(
    (a, b) => sourcePriority(a.name) - sourcePriority(b.name),
  );
  return (
    <div className="mt-4 text-sm font-bold">
      <h4 className="mb-2 font-black">{heading}</h4>
      <ul className="grid gap-2">
        {sources.map(({ url, name, password }) => (
          <li
            key={url}
            className="flex items-center rounded-2xl bg-white ring-1 ring-ink/10 transition hover:ring-peach"
          >
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl px-4 py-3 font-black wrap-anywhere"
            >
              {name}
              <svg
                aria-hidden
                viewBox="0 0 16 16"
                className="size-4 shrink-0 text-ink/60"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 12 12 4M4 4h8v8" />
              </svg>
            </a>
            {password && (
              <span className="border-l border-ink/10 px-3 text-xs text-ink/75">
                {t("download.code")}{" "}
                <code className="select-all font-bold text-ink">{password}</code>
              </span>
            )}
          </li>
        ))}
      </ul>
      <details className="mt-4">
        <summary className="w-fit cursor-pointer">{t("download.notes")}</summary>
        <p className="mt-2 whitespace-pre-line font-semibold">{release.notes}</p>
        <p className="mt-3 text-xs text-ink/70">
          SHA-256 <code className="block select-all break-all">{release.sha256}</code>
        </p>
      </details>
    </div>
  );
}

function StepBadge({ n }: { n: number }) {
  return (
    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-peach text-xs font-black text-white shadow-[0_2px_0_#e07f4a]">
      {n}
    </span>
  );
}

function WindowsQuickGuide() {
  const { t } = useTranslation();
  return (
    <section className="mt-6 rounded-[2rem] border-2 border-white bg-white/75 p-4 shadow-[0_5px_0_#4b3a550a] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-sky/20 text-[#3967ac]">
            <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="currentColor">
              <path d="M2 2h9v9H2zm11 0h9v9h-9zM2 13h9v9H2zm11 0h9v9h-9z" />
            </svg>
          </span>
          <h2 className="text-lg font-black">{t("download.winGuideTitle")}</h2>
        </div>
        <span className="rounded-full bg-mint/25 px-3 py-1 text-xs font-black text-[#257456]">
          {t("download.winGuideBadge")}
        </span>
      </div>

      <ol className="mt-4 grid gap-3.5 sm:grid-cols-2">
        {/* Step 1: Extract ZIP */}
        <li className="flex flex-col rounded-3xl bg-cream/90 p-3.5 ring-1 ring-[#f0d9c8]">
          <div className="flex items-center gap-2">
            <StepBadge n={1} />
            <h3 className="text-sm font-black text-ink">{t("download.winStep1Title")}</h3>
          </div>
          <div className="mt-3 flex flex-1 flex-col justify-between gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-ink/8">
            <div className="flex items-center justify-center gap-3">
              <div className="flex flex-col items-center gap-1">
                <div className="relative flex size-12 items-center justify-center rounded-2xl bg-[#f5efe9] text-ink/55 ring-1 ring-ink/10">
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    className="size-7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 6a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6Z" />
                    <path d="M12 10v6m-1-5h2m-2 2h2m-2 2h2" />
                  </svg>
                  <span className="absolute -top-1.5 -right-1.5 inline-flex size-5 items-center justify-center rounded-full bg-[#ef6b6b] text-[10px] font-black text-white shadow-xs">
                    ✕
                  </span>
                </div>
                <span className="text-[11px] font-extrabold text-[#b84646]">
                  {t("download.winStep1No")}
                </span>
              </div>

              <svg
                aria-hidden
                viewBox="0 0 20 20"
                className="mb-4 size-5 shrink-0 text-peach"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 10h11m-4-4 4 4-4 4" />
              </svg>

              <div className="flex flex-col items-center gap-1">
                <div className="relative flex size-12 items-center justify-center rounded-2xl bg-sunny/35 text-[#b57310] ring-1 ring-sunny/70">
                  <svg aria-hidden viewBox="0 0 24 24" className="size-7" fill="currentColor">
                    <path d="M3 6a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v1H3V6Zm0 5h18l-1.3 7.4A2 2 0 0 1 17.7 20H6.3a2 2 0 0 1-2-1.6L3 11Z" />
                  </svg>
                  <span className="absolute -top-1.5 -right-1.5 inline-flex size-5 items-center justify-center rounded-full bg-[#2ea877] text-[10px] font-black text-white shadow-xs">
                    ✓
                  </span>
                </div>
                <span className="text-[11px] font-extrabold text-[#257456]">
                  {t("download.winStep1Ok")}
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-[#eef6ff] px-2.5 py-1.5 text-center text-xs font-black text-[#286399]">
              {t("download.winStep1Action")}
            </div>
          </div>
        </li>

        {/* Step 2: Double-click & SmartScreen */}
        <li className="flex flex-col rounded-3xl bg-cream/90 p-3.5 ring-1 ring-[#f0d9c8]">
          <div className="flex items-center gap-2">
            <StepBadge n={2} />
            <h3 className="text-sm font-black text-ink">{t("download.winStep2Title")}</h3>
          </div>
          <div className="mt-3 flex flex-1 flex-col justify-between gap-2 rounded-2xl bg-white p-3 ring-1 ring-ink/8">
            <div className="flex items-center gap-2 rounded-xl bg-cream px-2.5 py-1.5 ring-1 ring-[#f0d9c8]">
              <Image
                src="/icons/icon-512.png"
                alt=""
                width={22}
                height={22}
                unoptimized
                className="size-5.5 shrink-0 rounded-md"
              />
              <code className="truncate text-xs font-black text-ink">bugu_tunes.exe</code>
            </div>

            <div className="rounded-xl bg-[#1366b2] p-2.5 text-white shadow-xs">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/95">
                <svg
                  aria-hidden
                  viewBox="0 0 16 16"
                  className="size-3.5 shrink-0 text-sunny"
                  fill="currentColor"
                >
                  <path d="M8 1.5 2.5 3.7v4c0 3.3 2.3 5.8 5.5 6.8 3.2-1 5.5-3.5 5.5-6.8v-4L8 1.5Z" />
                </svg>
                <span className="truncate">{t("download.winStep2SmartTitle")}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-black underline decoration-sunny decoration-2 underline-offset-2">
                  {t("download.winStep2More")}
                </span>
                <span aria-hidden className="text-xs font-black text-sunny">
                  →
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-black text-[#1366b2] shadow-xs">
                  {t("download.winStep2Run")}
                </span>
              </div>
            </div>
            <p className="text-center text-[11px] font-bold text-ink/65">
              {t("download.winStep2Hint")}
            </p>
          </div>
        </li>
      </ol>

      <div className="mt-3.5 rounded-3xl bg-cream/90 p-3.5 ring-1 ring-[#f0d9c8]">
        <div className="flex items-center gap-2">
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            className="size-4.5 shrink-0 text-[#d38d1c]"
            fill="currentColor"
          >
            <path d="M2 5a2 2 0 0 1 2-2h3.5l1.5 1.5H16a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5Z" />
          </svg>
          <h3 className="text-sm font-black text-ink">{t("download.winDirTitle")}</h3>
          <code className="ml-auto rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-ink/70 ring-1 ring-ink/8">
            BuguTunes/
          </code>
        </div>

        <ul className="mt-2.5 grid gap-1.5 rounded-2xl bg-white p-2.5 ring-1 ring-ink/8">
          <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fff7ee] px-2.5 py-1.5 ring-1 ring-[#f6dbc4]">
            <span className="flex items-center gap-2 font-mono text-xs font-black text-ink">
              <Image
                src="/icons/icon-512.png"
                alt=""
                width={20}
                height={20}
                unoptimized
                className="size-5 shrink-0 rounded-md"
              />
              bugu_tunes.exe
            </span>
            <span className="rounded-full bg-peach px-2.5 py-0.5 text-[11px] font-black text-white">
              {t("download.winDirExeTag")}
            </span>
          </li>

          <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f1fbf5] px-2.5 py-1.5 ring-1 ring-[#c9ecd8]">
            <span className="flex items-center gap-2 font-mono text-xs font-black text-[#21664b]">
              <svg
                aria-hidden
                viewBox="0 0 20 20"
                className="size-4.5 shrink-0 text-[#2ea877]"
                fill="currentColor"
              >
                <path d="M2 5a2 2 0 0 1 2-2h3.5l1.5 1.5H16a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5Z" />
              </svg>
              user_data/
            </span>
            <span className="rounded-full bg-mint/35 px-2.5 py-0.5 text-[11px] font-black text-[#21664b]">
              {t("download.winDirDataTag")}
            </span>
          </li>

          <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f8f5f2] px-2.5 py-1.5">
            <span className="flex items-center gap-2 font-mono text-xs font-bold text-ink/65">
              <svg
                aria-hidden
                viewBox="0 0 20 20"
                className="size-4.5 shrink-0 text-ink/40"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 3h6l4 4v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
                <path d="M11 3v4h4" />
              </svg>
              data/ · *.dll
            </span>
            <span className="rounded-full bg-ink/8 px-2.5 py-0.5 text-[11px] font-extrabold text-ink/65">
              {t("download.winDirDepsTag")}
            </span>
          </li>
        </ul>

        <p className="mt-2.5 flex items-center gap-1.5 px-1 text-xs font-bold text-[#9a4d1a]">
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-4 shrink-0 text-peach"
            fill="currentColor"
          >
            <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm0 3a.9.9 0 0 1 .9.9v3.2a.9.9 0 1 1-1.8 0V5.4a.9.9 0 0 1 .9-.9Zm0 7.2a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
          </svg>
          <span>{t("download.winDirTip")}</span>
        </p>
      </div>
    </section>
  );
}

export function DownloadPage({
  android,
  windows = null,
}: {
  android: ClientRelease | null;
  windows?: ClientRelease | null;
}) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-2xl px-4 pt-2">
      <title>{`${t("download.title")} · ${t("site.name")}`}</title>
      <Link
        href="/"
        prefetch={false}
        className="inline-block rounded-full bg-white/75 px-4 py-2 text-sm font-black hover:bg-white"
      >
        {t("site.back")}
      </Link>
      <header className="mb-6 text-center">
        <div className="mx-auto flex w-fit items-center gap-4">
          <StarIcon filled className="size-6 -rotate-12" />
          <Image
            src="/icons/icon-512.png"
            alt=""
            width={96}
            height={96}
            unoptimized
            loading="eager"
            className="size-20 -rotate-6 rounded-[32%] border-4 border-white shadow-[0_4px_0_#f0d9c8] sm:size-24"
          />
          <StarIcon filled className="size-5 rotate-12" />
        </div>
        <h1 className="mt-4 text-3xl font-black sm:text-4xl">{t("site.name")}</h1>
        <p className="mt-2 text-sm font-bold text-balance text-ink/75 sm:text-base">
          {t("download.tagline")}
        </p>
      </header>

      <section className="rounded-[2rem] border-2 border-white bg-white/75 px-3 shadow-[0_5px_0_#4b3a550a] min-[360px]:px-5 sm:px-7">
        <h2 className="sr-only">{t("download.title")}</h2>
        <div className="py-5">
          <div className="flex items-center gap-3">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-11 shrink-0 rounded-2xl bg-mint/25 p-2 text-[#257456]"
              fill="currentColor"
            >
              <path d="M2 18a10 10 0 0 1 20 0H2Z" />
              <path
                d="m5 4 3 5m11-5-3 5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle cx="7.5" cy="14" r="1" fill="white" />
              <circle cx="16.5" cy="14" r="1" fill="white" />
            </svg>
            <div>
              <h3 className="text-lg font-black">Android</h3>
              <p className="text-xs font-bold text-ink/70 sm:text-sm">
                {android &&
                  `v${android.versionName} · ${(android.size / 1048576).toFixed(1)} MB · `}
                ARM64 · APK
              </p>
            </div>
            {android === null ? (
              <span className="ml-auto rounded-full bg-[#ffe5cf] px-2 py-1 text-xs font-black whitespace-nowrap text-[#994618] min-[360px]:px-3 sm:text-sm">
                {t("download.soon")}
              </span>
            ) : (
              <time
                className="ml-auto text-xs font-semibold whitespace-nowrap text-ink/70"
                dateTime={android.publishedAt}
              >
                {android.publishedAt.slice(0, 10)}
              </time>
            )}
          </div>
          {android && <ReleaseLinks release={android} heading={t("download.get")} />}
        </div>
        <div className="border-t border-ink/10 py-5">
          <div className="flex items-center gap-3">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-11 shrink-0 rounded-2xl bg-sky/20 p-2.5 text-[#3967ac]"
              fill="currentColor"
            >
              <path d="M2 2h9v9H2zm11 0h9v9h-9zM2 13h9v9H2zm11 0h9v9h-9z" />
            </svg>
            <div>
              <h3 className="text-lg font-black">Windows</h3>
              <p className="text-xs font-bold text-ink/70 sm:text-sm">
                {windows &&
                  `v${windows.versionName} · ${(windows.size / 1048576).toFixed(1)} MB · `}
                x64 · ZIP
              </p>
            </div>
            {windows === null ? (
              <span className="ml-auto rounded-full bg-[#e6f3ff] px-2.5 py-1 text-xs font-black whitespace-nowrap text-[#286399] sm:text-sm">
                {t("download.soon")}
              </span>
            ) : (
              <time
                className="ml-auto text-xs font-semibold whitespace-nowrap text-ink/70"
                dateTime={windows.publishedAt}
              >
                {windows.publishedAt.slice(0, 10)}
              </time>
            )}
          </div>
          {windows && <ReleaseLinks release={windows} heading={t("download.getWindows")} />}
        </div>
      </section>

      <WindowsQuickGuide />
      <section className="mt-7 px-2">
        <h2 className="mb-1 text-lg font-black">{t("download.faq")}</h2>
        {(["offline", "play", "access", "ios"] as const).map((topic) => (
          <details key={topic} className="group border-b border-ink/10 text-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3 font-extrabold [&::-webkit-details-marker]:hidden">
              {t(`download.${topic}`)}
              <svg
                aria-hidden
                viewBox="0 0 16 16"
                className="size-4 shrink-0 group-open:rotate-180"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m3 6 5 5 5-5" />
              </svg>
            </summary>
            <p className="pb-4 leading-6 font-semibold text-ink/80">
              {t(`download.${topic}Answer`)}
            </p>
          </details>
        ))}
      </section>
    </main>
  );
}
