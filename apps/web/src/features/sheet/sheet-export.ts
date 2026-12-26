import type { SongPayload } from "@bugu-tunes/shared";
import {
  normalizeSheetToDigits,
  type KeyLabel,
  NOTE_KEYS,
  type NoteKey,
  type Song,
} from "@/features/sheet/notation";

export const KEY_LABEL_STORAGE_KEY = "bugu-tunes:key-label";
const KEY_LABEL_CHANGED_EVENT = "bugu-tunes:key-label-changed";

const KEY_TO_DEGREE: Record<NoteKey, string> = Object.fromEntries(
  NOTE_KEYS.map((item) => [item.key, String(item.degree)]),
) as Record<NoteKey, string>;

const DEGREE_TO_KEY: Record<string, NoteKey> = Object.fromEntries(
  NOTE_KEYS.map((item) => [String(item.degree), item.key]),
) as Record<string, NoteKey>;

export function detectDefaultKeyLabel(): KeyLabel {
  const saved = localStorage.getItem(KEY_LABEL_STORAGE_KEY);
  if (saved === "keyboard" || saved === "number") {
    return saved;
  }
  const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
  return isTouchDevice ? "number" : "keyboard";
}

export function persistKeyLabel(next: KeyLabel): void {
  localStorage.setItem(KEY_LABEL_STORAGE_KEY, next);
  window.dispatchEvent(new CustomEvent<KeyLabel>(KEY_LABEL_CHANGED_EVENT, { detail: next }));
}

export function subscribeKeyLabel(onChange: (next: KeyLabel) => void): () => void {
  const handleCustom = (event: Event) => {
    onChange((event as CustomEvent<KeyLabel>).detail);
  };
  const handleStorage = (event: StorageEvent) => {
    if (event.key === KEY_LABEL_STORAGE_KEY) {
      onChange(detectDefaultKeyLabel());
    }
  };
  window.addEventListener(KEY_LABEL_CHANGED_EVENT, handleCustom);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(KEY_LABEL_CHANGED_EVENT, handleCustom);
    window.removeEventListener("storage", handleStorage);
  };
}

/**
 * 将原始谱面文本按当前标注方式（ASD 或 123）转换，保留原有小节线、延音、休止、括号与换行。
 */
export function formatSheetForKeyLabel(sheet: string, keyLabel: KeyLabel): string {
  const normalized = sheet.trim();
  if (keyLabel === "number") {
    return normalized.replace(/[A-Za-z]/g, (char) => {
      const upper = char.toUpperCase() as NoteKey;
      return KEY_TO_DEGREE[upper] ?? char;
    });
  }
  return normalized.replace(/[A-Za-z1-7]/g, (char) => {
    if (char in DEGREE_TO_KEY) {
      return DEGREE_TO_KEY[char];
    }
    const upper = char.toUpperCase() as NoteKey;
    return upper in KEY_TO_DEGREE ? upper : char;
  });
}

/** 单谱文件只携带作品本身。站内 ID 和合奏关联由曲库接口提供。 */
export function buildSongExportJson(song: Song | SongPayload): string {
  const payload: Record<string, unknown> = {
    title: song.title,
    bpm: song.bpm,
    sheet: normalizeSheetToDigits(song.sheet),
    blueprint_codes: song.blueprint_codes,
  };
  if (song.instrument !== undefined) payload.instrument = song.instrument;
  if (song.subtitle !== undefined) payload.subtitle = song.subtitle;
  if (song.author !== undefined) payload.author = song.author;
  if (song.author_url !== undefined) payload.author_url = song.author_url;
  if (song.notes !== undefined) payload.notes = song.notes;
  if (song.tags !== undefined && song.tags.length > 0) payload.tags = song.tags;
  if (song.difficulty !== undefined) payload.difficulty = song.difficulty;
  return JSON.stringify(payload, null, 2);
}

/** 清理曲名为安全文件名并附带指定扩展名（不含点，例如 "json" / "png"）。 */
export function sanitizeExportFilename(title: string, extension: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${cleaned || "bugu-tunes"}.${extension}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}
