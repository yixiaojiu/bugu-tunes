import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PublishedSong } from "@/features/sheet/notation";
import { copyTextToClipboard } from "@/features/sheet/sheet-export";
import { GITHUB_REPO_URL, SITE_URL } from "@/lib/site";

import type { Chapter } from "./usage-nav";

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

const CARD = "rounded-3xl bg-white/85 ring-1 ring-ink/10";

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

const LINK = "inline-block mt-5 font-extrabold text-[#95421f] hover:underline underline-offset-4";
const APPLY = GITHUB_REPO_URL + "/issues/new?template=integration.yml";

export function UsageContent({
  chapter,
  title,
  example,
}: {
  chapter: Chapter;
  title: string;
  example: PublishedSong;
}) {
  const { t } = useTranslation();
  const heading = (
    <h1 id="chapter-title" className="mb-4 text-2xl leading-tight font-black text-ink sm:text-3xl">
      {title}
    </h1>
  );
  switch (chapter) {
    case "integrations":
      return (
        <>
          <div className="relative isolate -mx-5 -mt-5 overflow-hidden rounded-t-3xl bg-linear-to-r from-cream via-[#fff2eb] to-[#f9e5f4] px-5 py-6 sm:-mx-8 sm:-mt-8 sm:p-8">
            <img
              src="/yuno/write.webp"
              alt=""
              width={144}
              height={144}
              className="absolute right-2 bottom-0 -z-10 w-20 sm:right-5 sm:w-32 lg:w-40"
            />
            <div className="sm:pr-36 lg:pr-40">
              {heading}
              <p className="max-sm:pr-10">{t("usage.startIntro")}</p>
              <a
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-black text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-ink/90"
                href={APPLY}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("usage.applyApp")} <span aria-hidden>↗</span>
              </a>
            </div>
          </div>
          <ol className="mt-3 divide-y divide-ink/10">
            {(["platforms", "protocol", "song"] as const).map((id, index) => (
              <li key={id}>
                <a href={`#${id}`} className="group flex items-center gap-3 py-4 sm:gap-4">
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-peach/25 text-sm font-black text-[#97421c]"
                  >
                    {index + 1}
                  </span>
                  <div className="grow">
                    <h2 className="font-black text-ink group-hover:underline">
                      {t(`usage.step_${id}`)}
                    </h2>
                    <p className="mt-0.5 text-sm leading-5 text-ink/75">{t(`usage.hint_${id}`)}</p>
                  </div>
                  <span
                    aria-hidden
                    className="text-lg text-ink/55 transition group-hover:translate-x-1"
                  >
                    →
                  </span>
                </a>
              </li>
            ))}
          </ol>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-lilac/15 px-4 py-3 text-sm">
            <p className="grow">{t("usage.readOnly")}</p>
            <a href="#catalogs" className="font-black text-ink hover:underline">
              {t("usage.catalogs")} →
            </a>
          </div>
          <a href="#rules" className={LINK}>
            {t("usage.rules")} →
          </a>
        </>
      );
    case "protocol":
      return (
        <>
          {heading}
          <p>{t("usage.openIntro")}</p>
          <CodeExample
            label={t("usage.openExample")}
            text={`https://example.com/import?from=bugu-tunes&song_id=${example.id}`}
          />
          <p className="mt-5">{t("usage.nativeUrl")}</p>
          <CodeExample
            label={t("usage.nativeExample")}
            text={`bugu-my-player://import?from=bugu-tunes&song_id=${example.id}`}
          />
          <a className={LINK} href="#song">
            {t("usage.song")} →
          </a>
        </>
      );
    case "platforms":
      return (
        <>
          {heading}
          <p>{t("usage.openRegister")}</p>
          <p className="mt-4">{t("usage.openNative")}</p>
          <dl className={`${CARD} my-5 divide-y divide-ink/10 px-4`}>
            {[
              ["Windows", `${t("usage.target_windows")} · ${t("usage.target_web")}`],
              ["Android", `${t("usage.target_android")} · ${t("usage.target_web")}`],
              [t("usage.otherSystems"), t("usage.target_web")],
            ].map(([os, choices]) => (
              <div key={os} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <dt className="font-black">{os}</dt>
                <dd>{choices}</dd>
              </div>
            ))}
          </dl>
          <a
            href={APPLY}
            target="_blank"
            rel="noopener noreferrer"
            className="font-black text-[#95421f] hover:underline"
          >
            {t("usage.applyApp")} ↗
          </a>
        </>
      );
    case "song":
      return (
        <>
          {heading}
          <p className="mb-4 rounded-xl bg-cream px-4 py-3 text-sm font-bold text-ink">
            <code>GET /api/v3/songs/{"{id}"}</code>
          </p>
          <p>{t("usage.singleSong")}</p>
          <CodeExample
            label={t("usage.openRequest")}
            text={`const id = new URL(location.href).searchParams.get("song_id");
if (!/^[a-z0-9]{8}$/.test(id)) throw new Error("Invalid song_id");
const response = await fetch("${SITE_URL}/api/v3/songs/" + id);
if (!response.ok) throw new Error("HTTP " + response.status);
const song = await response.json();`}
          />
          <p className="mt-3 text-sm text-ink/75">{t("usage.openCache")}</p>

          <a href="#fields" className={LINK}>
            {t("usage.fields")} →
          </a>
        </>
      );
    case "rules":
      return (
        <>
          {heading}
          <p>{t("usage.intro")}</p>
          <p className="mt-4">{t("usage.changes")}</p>
          <p className="mt-4">{t("usage.rights")}</p>
          <a href="#credit" className={LINK}>
            {t("usage.credit")} →
          </a>
        </>
      );
    case "credit":
      return (
        <>
          {heading}
          <ul className="mt-3 list-disc space-y-1.5 pl-5 marker:text-[#d16d36]">
            <li>{t("usage.attribution")}</li>
            <li>{t("usage.profile")}</li>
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
        </>
      );
    case "catalogs":
      return (
        <>
          {heading}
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
          <a className={LINK} href="#sync">
            {t("usage.sync")} →
          </a>
        </>
      );
    case "fields":
      return (
        <>
          {heading}
          <p>{t("usage.response")}</p>
          <details className="mt-4">
            <summary className="cursor-pointer font-bold text-[#994825]">{t("usage.json")}</summary>
            <CodeExample
              label={t("usage.json")}
              text={JSON.stringify({ songs: [example] }, null, 2)}
            />
          </details>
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
        </>
      );
    case "notation":
      return (
        <>
          {heading}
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
            <h2 className="font-black">{t("usage.timing")}</h2>
            <code className="mt-1 block font-bold">1 [23] 0 (15) |</code>
            <p className="mt-1 text-sm">{t("usage.timeline")}</p>
          </div>
        </>
      );
    case "sync":
      return (
        <>
          {heading}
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
        </>
      );
  }
}
