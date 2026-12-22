"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";
import type { Song } from "@/features/sheet/notation";
import { SITE_URL } from "@/lib/site";

const BUILTIN = "/client/v2/songs.json";
const COMMUNITY = "/api/v2/songs";
const EXAMPLE = `const site = "${SITE_URL}";
for (const path of ["${BUILTIN}", "${COMMUNITY}"]) {
  const response = await fetch(site + path);
  if (!response.ok) throw new Error(String(response.status));
  const { songs } = await response.json();
  for (const { id, title, author, author_url } of songs) {
    const url = site + "/song?id=" + encodeURIComponent(id);
    console.log({ title, author, author_url, url });
  }
}`;

export function UsageGuide({
  example,
}: {
  example: Pick<Song, "id" | "title" | "author" | "author_url">;
}) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-3xl px-4 pt-7 pb-4 text-sm leading-6 font-semibold text-ink/85 sm:pt-10 sm:text-base sm:leading-7">
      <title>{`${t("usage.title")} · ${t("site.name")}`}</title>
      <Link
        href="/"
        className="inline-flex rounded-full bg-white/65 px-4 py-1.5 text-sm font-bold hover:bg-white"
      >
        {t("site.back")}
      </Link>
      <h1 className="mt-7 text-3xl font-black text-ink">{t("usage.title")}</h1>
      <p className="mt-2">{t("usage.intro")}</p>

      <section className="mt-5 rounded-[2rem] bg-white/75 p-5 ring-1 ring-white sm:p-7">
        <h2 className="text-xl font-black text-ink">{t("usage.credit")}</h2>
        <p className="mt-2">{t("usage.attribution")}</p>
        <div className="my-4 rounded-2xl bg-cream px-4 py-3">
          <p className="text-xs font-extrabold text-ink/65">{t("usage.example")}</p>
          <p className="mt-1 font-black text-ink">{example.title}</p>
          <p className="flex flex-wrap gap-x-4 text-sm">
            <a className="underline underline-offset-4" href={example.author_url}>
              {t("usage.arranger", { name: example.author })}
            </a>
            <Link
              className="font-extrabold text-[#9f4724] underline underline-offset-4"
              href={`/song?id=${example.id}`}
            >
              {t("usage.original", { site: t("site.name") })} ↗
            </Link>
          </p>
        </div>
        <p>{t("usage.changes")}</p>
        <p className="mt-2 text-sm text-ink/70">{t("usage.rights")}</p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-black text-ink">{t("usage.developers")}</h2>
        <p className="mt-2">{t("usage.sync")}</p>
        <div className="mt-4 divide-y divide-ink/10 rounded-3xl bg-white/75 px-5 ring-1 ring-white">
          {[
            [BUILTIN, t("usage.builtin")],
            [COMMUNITY, t("usage.community")],
          ].map(([path, label]) => (
            <a
              key={path}
              href={SITE_URL + path}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-wrap items-center justify-between gap-x-4 py-3 hover:text-[#9f4724]"
            >
              <span className="font-black">{label}</span>
              <code className="text-sm wrap-anywhere">GET {path} ↗</code>
            </a>
          ))}
        </div>
        <p className="mt-4">{t("usage.cache")}</p>
        <h3 className="mt-5 font-black">{t("usage.code")}</h3>
        <pre
          dir="ltr"
          className="mt-2 overflow-auto rounded-2xl bg-ink p-4 text-[13px] leading-6 text-cream"
        >
          <code>{EXAMPLE}</code>
        </pre>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-black text-ink">{t("usage.format")}</h2>
        <p className="mt-2">{t("usage.response")}</p>
        <dl className="mt-4 divide-y divide-ink/10 rounded-3xl bg-white/75 px-5 ring-1 ring-white">
          {[
            ["id · title", t("usage.identity")],
            ["author · author_url", t("usage.author")],
            ["instrument", t("usage.instrument")],
            ["bpm · sheet", t("usage.beats")],
            ["A S D F J K L", t("usage.keys")],
            ["0   -   [AS]   |", t("usage.symbols")],
          ].map(([label, text]) => (
            <div key={label} className="grid gap-x-3 py-3 text-sm sm:grid-cols-[11rem_1fr]">
              <dt className="font-mono font-bold whitespace-pre">{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm">{t("usage.optional")}</p>
      </section>
    </main>
  );
}
