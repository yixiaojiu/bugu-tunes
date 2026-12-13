"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { StarIcon } from "@/components/decorations";

type AndroidRelease = {
  versionCode: number;
  versionName: string;
  publishedAt: string;
  notes: string;
  size: number;
  sha256: string;
  sources: { name: string; url: string; password?: string }[];
};

function AndroidLinks({ release }: { release: AndroidRelease }) {
  const { t } = useTranslation();
  return (
    <div className="mt-4 text-sm font-bold">
      <h4 className="mb-2 font-black">{t("download.get")}</h4>
      <ul className="grid gap-2">
        {release.sources.map(({ url, name, password }) => (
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

export function DownloadPage({ android }: { android: AndroidRelease | null }) {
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
          {android && <AndroidLinks release={android} />}
        </div>
        <div className="flex items-center gap-3 border-t border-ink/10 py-5">
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="size-11 shrink-0 rounded-2xl bg-sky/20 p-2.5 text-[#3967ac]"
            fill="currentColor"
          >
            <path d="M2 2h9v9H2zm11 0h9v9h-9zM2 13h9v9H2zm11 0h9v9h-9z" />
          </svg>
          <h3 className="text-lg font-black">Windows</h3>
          <span className="ml-auto text-xs font-bold text-ink/65 sm:text-sm">
            {t("download.planned")}
          </span>
        </div>
      </section>

      <p className="mx-2 mt-4 text-center text-sm font-bold text-balance text-[#914236]">
        {t("download.risk")}
      </p>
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
