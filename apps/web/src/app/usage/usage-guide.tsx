"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PublishedSong } from "@/features/sheet/notation";
import { copyTextToClipboard } from "@/features/sheet/sheet-export";
import { GITHUB_REPO_URL, SITE_URL } from "@/lib/site";

const BUILTIN = "/client/v3/songs.json";
const COMMUNITY = "/api/v3/songs";
const SYNC = `import { writeFile, rename } from "node:fs/promises";

const site = "${SITE_URL}";
const byId = new Map();

for (const path of ["${BUILTIN}", "${COMMUNITY}"]) {
  const response = await fetch(site + path);
  if (!response.ok) throw new Error(path + " " + response.status);
  const { songs } = await response.json();
  for (const song of songs) byId.set(song.id, song);
}

const catalog = { songs: [...byId.values()] };
await writeFile("songs.json.tmp", JSON.stringify(catalog));
await rename("songs.json.tmp", "songs.json");`;

const HEADING = "mb-3 text-xl font-black text-ink sm:text-2xl";
const CARD = "rounded-3xl bg-white/80 ring-1 ring-white";

function CodeExample({ label, text }: { label: string; text: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  return (
    <figure className="mt-4 overflow-hidden rounded-2xl bg-ink text-cream">
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/15 px-4 py-2 text-sm font-bold">
        {label}
        <button
          type="button"
          aria-live="polite"
          onClick={async () => {
            await copyTextToClipboard(text);
            setCopied(true);
          }}
          onBlur={() => setCopied(false)}
          className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-black hover:bg-white/25"
        >
          {copied ? t("mine.copied") : t("mine.copy")}
        </button>
      </figcaption>
      <pre
        dir="ltr"
        className="max-h-80 overflow-auto p-4 text-[13px] leading-6 wrap-anywhere whitespace-pre-wrap"
      >
        <code>{text}</code>
      </pre>
    </figure>
  );
}

export function UsageGuide({ example }: { example: PublishedSong }) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-3xl px-4 pt-7 pb-4 text-sm leading-6 font-semibold text-ink/85 sm:pt-10 sm:text-base sm:leading-7">
      <title>{`${t("usage.title")} · ${t("site.name")}`}</title>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="rounded-full bg-white/65 px-4 py-1.5 text-sm font-bold hover:bg-white"
        >
          {t("site.back")}
        </Link>
        <a href="#developers" className="text-sm font-extrabold hover:underline">
          {t("usage.developers")} ↓
        </a>
      </div>
      <h1 className="mt-7 text-3xl font-black text-ink">{t("usage.title")}</h1>
      <p className="mt-2">{t("usage.intro")}</p>

      <section className={`${CARD} mt-5 p-5 sm:p-7`}>
        <h2 className="text-xl font-black text-ink">{t("usage.credit")}</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 marker:text-[#d16d36]">
          <li>{t("usage.attribution")}</li>
          <li>{t("usage.profile")}</li>
          <li>{t("usage.changes")}</li>
        </ul>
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
        <p className="text-sm text-ink/75">{t("usage.rights")}</p>
      </section>

      <section id="developers" className="mt-10 scroll-mt-5">
        <h2 className={HEADING}>{t("usage.developers")}</h2>
        <nav
          aria-label={t("usage.developers")}
          className="grid grid-cols-2 gap-2 text-center sm:flex"
        >
          {(["catalogs", "fields", "notation", "sync"] as const).map((id) => (
            <a
              key={id}
              href={`#${id}`}
              className="rounded-full bg-white/70 px-2 py-2 text-sm font-extrabold hover:bg-white sm:px-4"
            >
              {t(`usage.${id}`)}
            </a>
          ))}
        </nav>

        <section id="catalogs" className="mt-7 scroll-mt-5">
          <h3 className={HEADING}>{t("usage.catalogs")}</h3>
          <p>{t("usage.fetch")}</p>
          <div className={`${CARD} my-4 divide-y divide-ink/10 px-5`}>
            {[
              [BUILTIN, t("usage.builtin"), t("usage.builtinNote")],
              [COMMUNITY, t("usage.community"), t("usage.communityNote")],
            ].map(([path, label, note]) => (
              <a
                key={path}
                href={SITE_URL + path}
                target="_blank"
                rel="noopener noreferrer"
                className="block py-4 hover:text-[#9f4724]"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-4">
                  <span className="font-black">{label}</span>
                  <code className="text-sm font-bold wrap-anywhere text-[#994825]">
                    GET {path} ↗
                  </code>
                </div>
                <p className="mt-1 text-sm">{note}</p>
              </a>
            ))}
          </div>
          <p>{t("usage.schedule")}</p>
          <p className="mt-2 text-sm text-ink/75">{t("usage.version")}</p>
        </section>

        <section id="fields" className="mt-9 scroll-mt-5">
          <h3 className={HEADING}>{t("usage.fields")}</h3>
          <p>{t("usage.response")}</p>
          <CodeExample
            label={t("usage.json")}
            text={JSON.stringify({ songs: [example] }, null, 2)}
          />
          <p className="mt-4 text-sm">{t("usage.originalLink")}</p>
          <code className="block text-sm font-bold wrap-anywhere">
            {SITE_URL}/song?id={"{id}"}
          </code>
          <dl className={`${CARD} mt-4 divide-y divide-ink/10 px-4 text-sm sm:px-5`}>
            {[
              ["id", "string", true, t("usage.id")],
              ["title", "string", true, t("usage.songTitle")],
              ["bpm", "integer", true, t("usage.bpm")],
              ["sheet", "string", true, t("usage.sheet")],
              ["published_at · updated_at", "string", true, t("usage.dates")],
              ["instrument", "string", false, t("usage.instrument")],
              ["author · author_url", "string", false, t("usage.author")],
              ["subtitle · notes", "string", false, t("usage.details")],
              ["tags", "string[]", false, t("usage.tags")],
              ["difficulty", "integer", false, t("usage.difficulty")],
              ["blueprint_codes", "string[]", false, t("usage.blueprints")],
              ["ensemble", "object[]", false, t("usage.ensemble")],
              ["source", "string", false, t("usage.source")],
              ["owner_user_id · owner_username", "string", false, t("usage.owner")],
            ].map(([field, type, required, description]) => (
              <div
                key={String(field)}
                className="grid items-center gap-x-5 gap-y-1 py-3 sm:grid-cols-[15rem_1fr]"
              >
                <dt className="flex flex-wrap items-center gap-x-2 text-xs text-ink/70">
                  <code className="text-[13px] font-bold text-ink sm:w-full">{field}</code>
                  <span className="font-mono">{type}</span>
                  <span className={required ? "font-extrabold text-[#226b5c]" : ""}>
                    {required ? t("usage.required") : t("usage.optional")}
                  </span>
                </dt>
                <dd>{description}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="notation" className="mt-9 scroll-mt-5">
          <h3 className={HEADING}>{t("usage.notation")}</h3>
          <p>{t("usage.beats")}</p>
          <p className="mt-2">{t("usage.symbols")}</p>
          <div className={`${CARD} my-4 overflow-hidden`}>
            <table className="w-full table-fixed text-center text-xs leading-5 sm:text-sm">
              <thead className="bg-cream text-ink">
                <tr>
                  <th scope="col" className="w-1/5 py-3">
                    {t("usage.symbol")}
                  </th>
                  <th scope="col">{t("recorder.name")}</th>
                  <th scope="col">{t("guitar.name")}</th>
                  <th scope="col">{t("music_tiles.name")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10">
                {[
                  ["1", "Do", "C", "Do"],
                  ["7", "Ti", "G7", "Ti"],
                  ["1'", "—", "—", t("usage.highDo")],
                  ["[15]", "Do → Sol", "C → G", "Do → Sol"],
                  ["(15)", "—", "—", "Do + Sol"],
                ].map(([symbol, recorder, guitar, tiles]) => (
                  <tr key={symbol}>
                    <th scope="row" className="py-2.5 font-mono text-sm">
                      {symbol}
                    </th>
                    <td>{recorder}</td>
                    <td>{guitar}</td>
                    <td>{tiles}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm">{t("usage.keys")}</p>
          <p className="mt-1.5 text-sm">{t("usage.tiles")}</p>
          <div className="mt-4 rounded-2xl bg-cream/90 p-4">
            <h4 className="font-black">{t("usage.timing")}</h4>
            <code className="mt-1 block font-bold">1 [23] 0 (15) |</code>
            <p className="mt-1 text-sm">{t("usage.timeline")}</p>
          </div>
        </section>

        <section id="sync" className="mt-9 scroll-mt-5">
          <h3 className={HEADING}>{t("usage.sync")}</h3>
          <p>{t("usage.run")}</p>
          <CodeExample label="sync.mjs · Node.js" text={SYNC} />
          <p className="mt-4">{t("usage.cache")}</p>
          <p className="mt-2">{t("usage.removal")}</p>
          <a
            className="mt-4 inline-block font-extrabold text-[#88411f] underline underline-offset-4"
            href={`${GITHUB_REPO_URL}/blob/main/packages/shared/src/notation.ts`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("usage.parser")} ↗
          </a>
        </section>
      </section>
    </main>
  );
}
