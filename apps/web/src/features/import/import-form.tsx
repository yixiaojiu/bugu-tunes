"use client";

import {
  DEFAULT_INSTRUMENT,
  errorMessage,
  INSTRUMENTS,
  type InstrumentId,
} from "@bugu-tunes/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isCommunityApiEnabled } from "@/features/community/api";
import { GUITAR_PROMPTS, IMPORT_PROMPTS, TILE_PROMPTS } from "@/features/import/import-prompt";
import { importSong } from "@/features/import/imported-songs";
import type { Language } from "@/i18n";

const BACK_LINK_CLASS =
  "inline-flex items-center gap-1 rounded-full bg-white/60 px-3 py-1.5 text-sm font-bold text-ink/70 ring-1 ring-white transition hover:bg-white";
const PRIMARY_BUTTON =
  "rounded-full bg-peach px-6 py-2.5 font-black text-white shadow-[0_4px_0_#e07f4a] transition active:translate-y-0.5 active:shadow-[0_2px_0_#e07f4a]";
const SECONDARY_BUTTON =
  "rounded-full bg-white px-5 py-2.5 font-black text-ink shadow-[0_4px_0_#f0d9c8] transition active:translate-y-0.5 active:shadow-[0_2px_0_#f0d9c8]";
const STEP_CARD = "mb-5 rounded-[2rem] bg-white/65 p-4 ring-1 ring-white sm:p-6";
const STEP_BADGE =
  "grid size-6 shrink-0 place-items-center rounded-full bg-peach text-xs font-black text-white";
const PROMPTS = { recorder: IMPORT_PROMPTS, guitar: GUITAR_PROMPTS, music_tiles: TILE_PROMPTS };

/** 导入页：复制提示词给其他 AI 生成谱面 JSON，粘贴回来校验后存到本机并跳到谱面页。 */
export function ImportForm() {
  const { t, i18n } = useTranslation();
  const [instrument, setInstrument] = useState<InstrumentId>(DEFAULT_INSTRUMENT);
  const prompt = PROMPTS[instrument][i18n.language as Language];
  const router = useRouter();
  const [json, setJson] = useState("");
  const [error, setError] = useState<Error | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState<string | null>(null);
  const copied = copiedPrompt === prompt;

  async function copyPrompt() {
    await navigator.clipboard.writeText(prompt);
    setCopiedPrompt(prompt);
  }

  function submit() {
    try {
      const song = importSong(json);
      router.push(`/song?id=${song.id}`);
    } catch (importError) {
      setError(importError as Error);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4">
      <title>{`${t("import.title")} · ${t("site.name")}`}</title>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link href="/" className={BACK_LINK_CLASS}>
          {t("site.back")}
        </Link>
        <Link href="/create" className={BACK_LINK_CLASS}>
          {t("import.write")}
        </Link>
      </div>
      <header className="mb-5">
        <h1 className="text-3xl font-black sm:text-4xl">{t("import.title")}</h1>
        <p className="mt-1 font-semibold text-ink/55">{t("import.intro")}</p>
      </header>

      <section className={STEP_CARD}>
        <div className="mb-3 flex items-center gap-2">
          <span className={STEP_BADGE}>1</span>
          <h2 className="font-black">{t("import.send")}</h2>
        </div>
        <fieldset
          aria-label={t("editor.instrument")}
          className="mb-4 flex min-w-0 gap-1.5 sm:gap-2"
        >
          {INSTRUMENTS.map((id) => (
            <button
              type="button"
              key={id}
              aria-pressed={id === instrument}
              className="min-h-11 flex-auto rounded-full bg-white px-1 text-sm font-black whitespace-nowrap text-ink shadow-[0_4px_0_#f0d9c8] transition active:translate-y-0.5 aria-pressed:bg-peach aria-pressed:text-white aria-pressed:shadow-[0_4px_0_#e07f4a] sm:flex-none sm:px-5 sm:text-base"
              onClick={() => setInstrument(id)}
            >
              {t(`${id}.name`)}
            </button>
          ))}
        </fieldset>
        <p className="mb-3 text-sm font-semibold text-ink/60">{t("import.promptHint")}</p>
        <pre
          key={instrument}
          className="mb-3 max-h-64 overflow-auto rounded-2xl bg-cream/80 p-3 text-xs leading-relaxed whitespace-pre-wrap text-ink/75"
        >
          {prompt}
        </pre>
        <button onClick={copyPrompt} className={copied ? SECONDARY_BUTTON : PRIMARY_BUTTON}>
          {copied ? t("import.copied") : t("import.copy")}
        </button>
      </section>

      <section className={STEP_CARD}>
        <div className="mb-3 flex items-center gap-2">
          <span className={STEP_BADGE}>2</span>
          <h2 className="font-black">{t("import.paste")}</h2>
        </div>
        <p className="mb-3 text-sm font-semibold text-ink/60">{t("import.hint")}</p>
        <textarea
          value={json}
          onChange={(event) => {
            setJson(event.target.value);
            setError(null);
          }}
          placeholder={'{\n  "title": "…",\n  "sheet": "…"\n}'}
          spellCheck={false}
          className="mb-3 h-56 w-full rounded-2xl bg-white p-3 font-mono text-sm ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
        />
        {error !== null && (
          <p className="mb-3 rounded-2xl bg-[#ffe7ef] px-3 py-2 text-sm font-bold text-[#c0446b]">
            {errorMessage(error, i18n.language as Language)}
          </p>
        )}
        <button
          onClick={submit}
          disabled={json.trim() === ""}
          className={`${PRIMARY_BUTTON} disabled:opacity-50`}
        >
          {t("import.preview")}
        </button>
      </section>

      {isCommunityApiEnabled() && (
        <section className={STEP_CARD}>
          <div className="mb-3 flex items-center gap-2">
            <span className={STEP_BADGE}>3</span>
            <h2 className="font-black">{t("import.share")}</h2>
          </div>
          <p className="text-sm font-semibold text-ink/65">{t("import.submit")}</p>
        </section>
      )}
    </main>
  );
}
