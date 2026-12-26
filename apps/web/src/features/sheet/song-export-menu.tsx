"use client";

import { buildMidiFile, sanitizeMidiFilename } from "@bugu-tunes/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type KeyLabel,
  type ParsedSheet,
  resolveInstrument,
  type Song,
} from "@/features/sheet/notation";
import { renderSheetToPngBlob } from "@/features/sheet/render-sheet-image";
import {
  buildSongExportJson,
  copyTextToClipboard,
  detectDefaultKeyLabel,
  formatSheetForKeyLabel,
  sanitizeExportFilename,
  subscribeKeyLabel,
  triggerBlobDownload,
} from "@/features/sheet/sheet-export";

type FeedbackKind = "copied" | "exported" | null;

const MENU_ITEM_CLASS =
  "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs font-bold text-ink/85 transition hover:bg-cream hover:text-ink disabled:opacity-45";

/**
 * 歌曲详情页统一导出/复制菜单：
 * 收口纯文本按键谱、MIDI、高清谱面长图（PNG）与 JSON 导出，
 * 仅占曲名旁一个轻量胶囊位，保持 C 端界面简洁。
 */
export function SongExportMenu({
  song,
  sheet,
  sourceUrl,
}: {
  song: Song;
  sheet: ParsedSheet;
  sourceUrl?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [savedLabel, setKeyLabel] = useState<KeyLabel>("keyboard");
  const [feedback, setFeedback] = useState<FeedbackKind>(null);
  const [renderingImage, setRenderingImage] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setKeyLabel(detectDefaultKeyLabel());
    return subscribeKeyLabel(setKeyLabel);
  }, []);

  useEffect(() => {
    if (feedback === null) return;
    const timer = window.setTimeout(() => setFeedback(null), 1800);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const instrument = resolveInstrument(song.instrument);
  const keyLabel = instrument === "music_tiles" ? "number" : savedLabel;
  const creditText = song.author ? t("usage.arranger", { name: song.author }) : undefined;
  const keyModeBadge = keyLabel === "number" ? "123" : "ASD";
  const hasNotes = sheet.notes.length > 0;

  async function handleCopyText() {
    const text = formatSheetForKeyLabel(song.sheet, keyLabel);
    await copyTextToClipboard(text);
    setOpen(false);
    setFeedback("copied");
  }

  function handleExportMidi() {
    const bytes = buildMidiFile(sheet, {
      bpm: song.bpm,
      title: song.title,
      instrument,
      text: [creditText, song.author_url, sourceUrl].filter(Boolean).join("\n"),
    });
    triggerBlobDownload(
      new Blob([Uint8Array.from(bytes)], { type: "audio/midi" }),
      sanitizeMidiFilename(song.title),
    );
    setOpen(false);
    setFeedback("exported");
  }

  async function handleExportImage() {
    if (renderingImage) return;
    setRenderingImage(true);
    try {
      const metaParts = [
        `${song.bpm} BPM`,
        t("sheet.barCount", { count: sheet.bars.length }),
        t("sheet.noteCount", { count: sheet.notes.length }),
      ];
      if (creditText) {
        metaParts.push(creditText);
      }
      const blob = await renderSheetToPngBlob(song, sheet, keyLabel, {
        metaLine: metaParts.join(" · "),
        keyModeTag: keyModeBadge,
        notesPrefix: t("sheet.notes"),
        footerBrand: t("site.name"),
        sourceUrl,
      });
      triggerBlobDownload(blob, sanitizeExportFilename(song.title, "png"));
      setOpen(false);
      setFeedback("exported");
    } finally {
      setRenderingImage(false);
    }
  }

  async function handleCopyJson() {
    await copyTextToClipboard(buildSongExportJson(song));
    setOpen(false);
    setFeedback("copied");
  }

  function handleDownloadJson() {
    const json = buildSongExportJson(song);
    triggerBlobDownload(
      new Blob([json], { type: "application/json;charset=utf-8" }),
      sanitizeExportFilename(song.title, "json"),
    );
    setOpen(false);
    setFeedback("exported");
  }

  const triggerText =
    feedback === "copied"
      ? t("sheet.copied")
      : feedback === "exported"
        ? t("sheet.exported")
        : t("sheet.export");

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("sheet.exportMenu")}
        title={t("sheet.exportMenu")}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white/80 px-3 text-xs font-black transition hover:bg-white active:scale-95 ${
          feedback !== null ? "text-[#1f7a4c]" : "text-ink/65 hover:text-ink"
        }`}
      >
        {feedback !== null ? (
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m4.5 10.5 3.5 3.5 7.5-8" />
          </svg>
        ) : (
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
            <path d="M10 3.5v8.5" />
            <path d="m6.5 9 3.5 3.5L13.5 9" />
            <path d="M4 15.5h12" />
          </svg>
        )}
        <span>{triggerText}</span>
      </button>

      {open && (
        <>
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-30 bg-ink/15 backdrop-blur-[1px] sm:hidden"
          />
          <div
            role="menu"
            aria-label={t("sheet.exportMenu")}
            className="fixed inset-x-4 bottom-4 z-40 rounded-3xl bg-white/95 p-2 shadow-[0_14px_36px_rgba(98,79,104,0.2)] ring-1 ring-[#f0d9c8] backdrop-blur-md sm:absolute sm:inset-x-auto sm:top-full sm:bottom-auto sm:left-0 sm:mt-2 sm:w-56 sm:rounded-2xl sm:p-1.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleCopyText()}
              className={MENU_ITEM_CLASS}
            >
              <span>{t("sheet.copyNotation")}</span>
              <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-black text-ink/60">
                {keyModeBadge}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!hasNotes}
              onClick={handleExportMidi}
              className={MENU_ITEM_CLASS}
            >
              <span>{t("sheet.exportMidi")}</span>
              <span className="text-[10px] font-bold text-ink/45">.mid</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!hasNotes || renderingImage}
              onClick={() => void handleExportImage()}
              className={MENU_ITEM_CLASS}
            >
              <span>{renderingImage ? t("common.busy") : t("sheet.exportImage")}</span>
              <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-black text-ink/60">
                {keyModeBadge}
              </span>
            </button>
            <div className="my-1 h-px bg-[#f0d9c8]/70" />
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleCopyJson()}
              className={MENU_ITEM_CLASS}
            >
              <span>{t("sheet.copyJson")}</span>
              <span className="text-[10px] font-bold text-ink/45">JSON</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleDownloadJson}
              className={MENU_ITEM_CLASS}
            >
              <span>{t("sheet.downloadJson")}</span>
              <span className="text-[10px] font-bold text-ink/45">.json</span>
            </button>
            <div className="my-1 h-px bg-[#f0d9c8]/70" />
            <Link
              href="/usage#rules"
              role="menuitem"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className={MENU_ITEM_CLASS}
            >
              {t("usage.title")} <span aria-hidden>↗</span>
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
