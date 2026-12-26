"use client";

import {
  type CreatorSongItem,
  type EnsembleLink,
  errorMessage,
  type Language,
  normalizeSheetToDigits,
  type SongPayload,
  SUBMISSION_LIMITS,
  submissionQualityErrors,
  TILE_SAMPLE,
  TILE_SYMBOLS,
  tileBpmError,
  tileBpmLimit,
  validateSubmissionSong,
} from "@bugu-tunes/shared";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { StarIcon } from "@/components/decorations";
import { Dialog } from "@/components/dialog";
import {
  fetchMySongs,
  isCommunityApiEnabled,
  PUBLIC_CACHE_MINUTES,
  submitNewSong,
  submitSongRevision,
  TURNSTILE_SITE_KEY,
  useCurrentUser,
} from "@/features/community/api";
import { AuthDialog } from "@/features/community/auth-dialog";
import { TurnstileWidget } from "@/features/community/turnstile-widget";
import {
  convertSheetDisplay,
  deleteBackward,
  insertBarLine,
  insertBracketGroup,
  insertNewLine,
  insertSheetSymbol,
  isInsideBracket,
  parseTagInput,
  type TextSelectionEdit,
} from "@/features/editor/sheet-editor-utils";
import { LinksField } from "@/features/ensemble/links-field";
import {
  findImportedSong,
  saveLocalSong,
  validateSongRecord,
} from "@/features/import/imported-songs";
import { TileFace } from "@/features/music-tiles/tile-layout";
import { TilePlayer } from "@/features/music-tiles/tile-player";
import { playTone, prepareAudio, pressKeyTone, useInstrumentSamples } from "@/features/sheet/audio";
import { SampleNotice } from "@/features/sheet/key-pad";
import {
  type BarRange,
  DEFAULT_INSTRUMENT,
  getInstrumentKeys,
  INSTRUMENTS,
  type InstrumentId,
  type KeyLabel,
  NOTE_KEYS,
  type NoteKey,
  type ParsedSheet,
  parseSheet,
  resolveInstrument,
  sliceSheetByBars,
} from "@/features/sheet/notation";
import { buildSongExportJson } from "@/features/sheet/sheet-export";
import { SheetView } from "@/features/sheet/sheet-view";
import { usePreview } from "@/features/sheet/use-preview";
import { usePageTitle } from "@/i18n/provider";

const KEY_LABEL_STORAGE_KEY = "bugu-tunes:key-label";

const BACK_LINK_CLASS =
  "inline-flex items-center gap-1 rounded-full bg-white/60 px-3 py-1.5 text-sm font-bold text-ink/70 ring-1 ring-white transition hover:bg-white";
const PRIMARY_BUTTON =
  "rounded-full bg-peach px-6 py-2.5 font-black text-white shadow-[0_4px_0_#e07f4a] transition active:translate-y-0.5 active:shadow-[0_2px_0_#e07f4a] disabled:opacity-50";
const SECONDARY_BUTTON =
  "rounded-full bg-white px-5 py-2.5 font-black text-ink shadow-[0_4px_0_#f0d9c8] transition active:translate-y-0.5 active:shadow-[0_2px_0_#f0d9c8] disabled:opacity-50";
const CARD_CLASS = "mb-5 rounded-[2rem] bg-white/65 p-4 ring-1 ring-white sm:p-6";
const INPUT_CLASS =
  "w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach";
const TOOL_BUTTON_CLASS =
  "rounded-xl bg-white px-3 py-2 text-xs font-black text-ink shadow-[0_2px_0_#f0d9c8] transition hover:bg-cream active:translate-y-0.5";

const BPM_PRESETS = [80, 100, 120, 140];
const SAMPLE_SHEET = "A A J J | K K J - |\nF F D D | S S A - |";
const GUITAR_SAMPLE_SHEET = "A - J - | K - D - |\nF - A - | F - J - |";

/**
 * 混合谱面编辑器：支持新建（/create）、编辑本机谱面（/create?id=xxx）与修订已投稿社区谱面（/create?communityId=xxx）。
 * 顶部填基础信息，中间提供发声快捷按键与文本双向录入，下方实时渲染谱面并支持选小节试听。
 */
export function SongEditor() {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const communityId = searchParams.get("communityId");
  const isCommunityEdit = communityId !== null;
  const apiEnabled = isCommunityApiEnabled();
  const router = useRouter();

  const [loadedEdit, setLoadedEdit] = useState(editId === null && communityId === null);
  const [missingReason, setMissingReason] = useState<
    | "editor.offline"
    | "editor.notOwned"
    | "editor.removed"
    | "editor.notEditable"
    | "editor.deleted"
    | Error
    | null
  >(null);
  const { user: currentUser, loaded: authLoaded, error: authError } = useCurrentUser();
  const [loginOpen, setLoginOpen] = useState(false);
  const [communityItem, setCommunityItem] = useState<CreatorSongItem | null>(null);

  const [instrument, setInstrument] = useState<InstrumentId>(DEFAULT_INSTRUMENT);
  const samplesReady = useInstrumentSamples(instrument) === "ready";
  const instrumentKeys = getInstrumentKeys(instrument);
  const KEY_LABEL_OPTIONS: { keyLabel: KeyLabel; text: string; description: string }[] = [
    { keyLabel: "keyboard", text: "ASD", description: t("player.letters") },
    { keyLabel: "number", text: "123", description: t("player.numbers") },
  ];
  const [title, setTitle] = useState("");
  const [bpmText, setBpmText] = useState("100");
  const [codes, setCodes] = useState([{ id: 0, value: "" }]);
  const [ensemble, setEnsemble] = useState<EnsembleLink[]>([]);
  const [picking, setPicking] = useState(false);
  const nextCodeId = useRef(1);
  const lastCode = useRef<HTMLInputElement>(null);
  const [difficulty, setDifficulty] = useState<1 | 2 | 3 | null>(null);
  const [subtitle, setSubtitle] = useState("");
  const [author, setAuthor] = useState("");
  const [authorUrl, setAuthorUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);

  const [sheetText, setSheetText] = useState("");
  const [keyLabel, setKeyLabel] = useState<KeyLabel>("keyboard");
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [insideBracket, setInsideBracket] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const [submitError, setSubmitError] = useState<Error | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [showVerification, setShowVerification] = useState(false);
  const [submittingCommunity, setSubmittingCommunity] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    mode: "create" | "update" | "published";
    title: string;
  } | null>(null);
  const receiptDialogRef = useRef<HTMLDialogElement>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bpmRef = useRef<HTMLInputElement>(null);
  const loadedTags = useRef<string[] | undefined>(undefined);
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  const applyLoadedSong = useCallback((song: SongPayload, resolvedKeyLabel: KeyLabel) => {
    const displaySheet = convertSheetDisplay(
      song.sheet.trim(),
      song.instrument === "music_tiles" ? "number" : resolvedKeyLabel,
    );
    setCodes((song.blueprint_codes ?? [""]).map((value) => ({ id: nextCodeId.current++, value })));
    setEnsemble(song.ensemble ?? []);
    setInstrument(resolveInstrument(song.instrument));
    setTitle(song.title);
    setBpmText(String(song.bpm));
    setDifficulty(song.difficulty ?? null);
    setSubtitle(song.subtitle ?? "");
    setAuthor(song.author ?? "");
    setAuthorUrl(song.author_url ?? "");
    setNotes(song.notes ?? "");
    loadedTags.current = song.tags;
    setTagsText(song.tags?.join("、") ?? "");
    setSheetText(displaySheet);
    selectionRef.current = {
      start: displaySheet.length,
      end: displaySheet.length,
    };
    setMoreOpen(
      Boolean(
        song.subtitle ||
          song.author ||
          song.author_url ||
          song.notes ||
          song.tags?.length ||
          song.ensemble?.length,
      ),
    );
  }, []);

  const editingUserId = isCommunityEdit ? currentUser?.id : undefined;
  useEffect(() => {
    const savedKeyLabel = localStorage.getItem(KEY_LABEL_STORAGE_KEY) as KeyLabel | null;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const resolvedKeyLabel = savedKeyLabel ?? (coarse ? "number" : "keyboard");
    setIsTouchDevice(coarse);
    setKeyLabel(resolvedKeyLabel);

    setMissingReason(null);
    if (communityId !== null) {
      if (!apiEnabled) {
        setMissingReason("editor.offline");
        setLoadedEdit(true);
        return;
      }
      if (editingUserId === undefined) return;
      if (
        communityItem?.song_id === communityId &&
        communityItem.latest_submission?.owner_user_id === editingUserId
      )
        return;
      let cancelled = false;
      setLoadedEdit(false);
      void fetchMySongs(editingUserId)
        .then((items) => {
          if (cancelled) return;
          setLoadedEdit(true);
          const found = items.find((item) => item.song_id === communityId);
          if (found === undefined) return setMissingReason("editor.notOwned");
          if (found.deleted) return setMissingReason("editor.removed");
          const latest = found.latest_submission;
          const draft =
            latest !== null && latest.status !== "approved" ? latest.payload : found.song;
          if (draft === null) return setMissingReason("editor.notEditable");
          applyLoadedSong(draft, resolvedKeyLabel);
          setCommunityItem(found);
        })
        .catch((err) => {
          if (cancelled) return;
          setMissingReason(err);
          setLoadedEdit(true);
        });
      return () => {
        cancelled = true;
      };
    }

    if (editId !== null) {
      const existing = findImportedSong(editId);
      if (existing === undefined) {
        setMissingReason("editor.deleted");
      } else {
        applyLoadedSong(existing, resolvedKeyLabel);
      }
    }
    setLoadedEdit(true);
  }, [apiEnabled, applyLoadedSong, communityId, editId, editingUserId, communityItem]);

  usePageTitle(
    (editId !== null || communityId !== null) && title.trim() !== ""
      ? t("editor.editing", { title: title.trim() })
      : t("editor.pageTitle"),
  );

  function changeKeyLabel(next: KeyLabel) {
    setKeyLabel(next);
    localStorage.setItem(KEY_LABEL_STORAGE_KEY, next);
    setSheetText((previous) => convertSheetDisplay(previous, next));
  }

  function syncSelectionFromTextarea() {
    const textarea = textareaRef.current;
    if (textarea === null) {
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    selectionRef.current = { start, end };
    setInsideBracket(isInsideBracket(textarea.value, start));
  }

  function applyEdit(edit: TextSelectionEdit) {
    setSheetText(edit.text);
    setSubmitError(null);
    setCopiedJson(false);
    selectionRef.current = { start: edit.cursor, end: edit.cursor };
    setInsideBracket(isInsideBracket(edit.text, edit.cursor));

    // 桌面端恢复光标焦点方便键盘继续微调；触屏端不主动弹起软键盘，避免遮挡快捷录入区。
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (textarea === null) {
        return;
      }
      if (!isTouchDevice) {
        textarea.focus();
      }
      textarea.setSelectionRange(edit.cursor, edit.cursor);
    });
  }

  async function playPreviewKey(key: NoteKey) {
    if (instrument === "guitar") {
      await pressKeyTone(key, "guitar");
      return;
    }
    const context = await prepareAudio();
    playTone(context, key, context.currentTime, 0.28, instrument);
  }

  function handleInsertNote(key: NoteKey) {
    playPreviewKey(key);
    const { start, end } = selectionRef.current;
    const noteKey = NOTE_KEYS.find((item) => item.key === key)!;
    const token = keyLabel === "keyboard" ? noteKey.key : String(noteKey.degree);
    applyEdit(insertSheetSymbol(sheetText, start, end, token));
  }

  function handleInsertSymbol(symbol: string) {
    const { start, end } = selectionRef.current;
    applyEdit(insertSheetSymbol(sheetText, start, end, symbol));
  }

  function handleInsertBar() {
    const { start, end } = selectionRef.current;
    applyEdit(insertBarLine(sheetText, start, end));
  }

  function handleInsertBracket() {
    const { start, end } = selectionRef.current;
    applyEdit(insertBracketGroup(sheetText, start, end));
  }

  function handleInsertNewLine() {
    const { start, end } = selectionRef.current;
    applyEdit(insertNewLine(sheetText, start, end));
  }

  function handleDeleteBackward() {
    const { start, end } = selectionRef.current;
    applyEdit(deleteBackward(sheetText, start, end));
  }

  const normalizedSheet = useMemo(() => normalizeSheetToDigits(sheetText).trim(), [sheetText]);

  const parsedPreview = useMemo<{ sheet: ParsedSheet | null; error: string | null }>(() => {
    if (normalizedSheet === "") {
      return { sheet: null, error: null };
    }
    try {
      const parsed = parseSheet(normalizedSheet, instrument);
      if (parsed.notes.length === 0) {
        return { sheet: null, error: t("editor.empty") };
      }
      return { sheet: parsed, error: null };
    } catch (parseError) {
      return { sheet: null, error: errorMessage(parseError as Error, language) };
    }
  }, [normalizedSheet, instrument, t, language]);

  const parsedBpm = Number(bpmText);
  const previewBpm = Number.isInteger(parsedBpm) && parsedBpm > 0 ? parsedBpm : 100;

  const tileLimit = useMemo(() => {
    if (instrument !== "music_tiles" || !parsedPreview.sheet) return null;
    return tileBpmLimit(parsedPreview.sheet);
  }, [instrument, parsedPreview.sheet]);
  const bpmError = instrument === "music_tiles" ? tileBpmError(parsedBpm, tileLimit) : null;
  const qualityErrors = useMemo(
    () => (parsedPreview.sheet ? submissionQualityErrors(parsedPreview.sheet, instrument) : []),
    [parsedPreview.sheet, instrument],
  );
  const needsSpacing = tileLimit !== null && tileLimit.bpm < SUBMISSION_LIMITS.bpmMin;

  function buildRecord(): Record<string, unknown> {
    const blueprintCodes = codes.map(({ value }) => value.trim()).filter(Boolean);
    // 客户端提交的单个标签可能含空格，未编辑时保留原数组。
    const tags =
      loadedTags.current && tagsText === loadedTags.current.join("、")
        ? loadedTags.current
        : parseTagInput(tagsText);
    return {
      instrument,
      title,
      bpm: parsedBpm,
      sheet: normalizedSheet,
      ...(instrument !== "music_tiles" && ensemble.length ? { ensemble } : {}),
      ...(instrument === "music_tiles" && blueprintCodes.length
        ? { blueprint_codes: blueprintCodes }
        : {}),
      subtitle: subtitle.trim() === "" ? undefined : subtitle,
      author: author.trim() === "" ? undefined : author,
      author_url: authorUrl.trim() === "" ? undefined : authorUrl,
      notes: notes.trim() === "" ? undefined : notes,
      tags: tags.length === 0 ? undefined : tags,
      difficulty: difficulty ?? undefined,
    };
  }

  function handleSave() {
    try {
      const saved = saveLocalSong(buildRecord(), editId ?? undefined);
      router.push(`/song?id=${saved.id}`);
    } catch (saveError) {
      setSubmitError(saveError as Error);
    }
  }

  async function handleCopyJson() {
    try {
      const validated = validateSongRecord(buildRecord());
      await navigator.clipboard.writeText(buildSongExportJson(validated));
      setSubmitError(null);
      setCopiedJson(true);
    } catch (validateError) {
      setSubmitError(validateError as Error);
    }
  }

  async function handleSubmitCommunity() {
    setSubmitError(null);
    if (currentUser === null) {
      setLoginOpen(true);
      return;
    }

    let validatedSong: ReturnType<typeof validateSubmissionSong>;
    try {
      const record = buildRecord();
      // 仅清空已有的关联时发送 []，普通修订不携带这个字段。
      if (
        instrument !== "music_tiles" &&
        !ensemble.length &&
        (communityItem?.song?.ensemble?.length ||
          communityItem?.latest_submission?.payload.ensemble?.length)
      )
        record.ensemble = [];
      if (record.author === undefined && !isCommunityEdit) {
        record.author = currentUser.username;
      }
      validatedSong = validateSubmissionSong(record);
    } catch (validateError) {
      setSubmitError(validateError as Error);
      return;
    }

    if (TURNSTILE_SITE_KEY !== "" && !turnstileToken) {
      setShowVerification(true);
      return;
    }

    setSubmittingCommunity(true);
    try {
      const payload = { song: validatedSong, turnstile_token: turnstileToken };
      const result =
        communityId === null
          ? await submitNewSong(payload)
          : await submitSongRevision(communityId, payload);
      setSubmittedReceipt(
        "song" in result
          ? { mode: "published", title: result.song.title }
          : {
              mode: communityId === null ? "create" : "update",
              title: result.submission.payload.title,
            },
      );
      receiptDialogRef.current?.showModal();
    } catch (error) {
      setSubmitError(error as Error);
    } finally {
      setTurnstileToken(undefined);
      setShowVerification(false);
      setSubmittingCommunity(false);
    }
  }

  if (isCommunityEdit && apiEnabled && !authLoaded) return null;
  if (isCommunityEdit && apiEnabled && currentUser === null) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-black">{t("editor.login")}</h1>
        <p className="mt-2 font-semibold text-ink/55">{authError ?? t("editor.loginHint")}</p>
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={() => setLoginOpen(true)} className={PRIMARY_BUTTON}>
            {t("editor.loginButton")}
          </button>
          <Link href="/" className={BACK_LINK_CLASS}>
            {t("site.goBack")}
          </Link>
        </div>
        {loginOpen && <AuthDialog onClose={() => setLoginOpen(false)} />}
      </main>
    );
  }

  if (!loadedEdit) return null;

  if (missingReason !== null) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-black">
          {isCommunityEdit ? t("editor.missing") : t("editor.localMissing")}
        </h1>
        <p className="mt-2 font-semibold text-ink/55">
          {missingReason instanceof Error ? missingReason.message : t(missingReason)}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/create" className={BACK_LINK_CLASS}>
            {t("editor.new")}
          </Link>
          <Link href="/" className={BACK_LINK_CLASS}>
            {t("site.goBack")}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link
          href={
            editId !== null
              ? `/song?id=${editId}`
              : communityId !== null && communityItem?.song !== null
                ? `/song?id=${communityId}`
                : "/"
          }
          className={BACK_LINK_CLASS}
        >
          {editId !== null || (communityId !== null && communityItem?.song !== null)
            ? t("site.backSong")
            : t("site.back")}
        </Link>
        <Link href="/import" className={BACK_LINK_CLASS}>
          {t("editor.ai")}
        </Link>
      </div>

      <header className="mb-5">
        <h1 className="text-3xl font-black sm:text-4xl">
          {isCommunityEdit
            ? t("editor.revision")
            : editId !== null
              ? t("editor.edit")
              : t("site.create")}
        </h1>
        <p className="mt-1 font-semibold text-ink/55">
          {isCommunityEdit
            ? t(instrument === "music_tiles" ? "music_tiles.revisionHint" : "editor.revisionHint")
            : t("editor.intro")}
        </p>
        {isCommunityEdit && communityItem?.latest_submission?.status === "rejected" && (
          <p className="mt-2 rounded-2xl bg-[#ffe7ef] px-4 py-2 text-xs font-bold text-[#c0446b]">
            {t("editor.rejected")}
            {communityItem.latest_submission.review_note
              ? `：${communityItem.latest_submission.review_note}`
              : ""}
            {t("editor.resubmit")}
          </p>
        )}
      </header>

      <section className={CARD_CLASS}>
        <h2 className="mb-3 text-base font-black">{t("editor.info")}</h2>
        <fieldset aria-label={t("editor.instrument")} className="mb-4 min-w-0">
          <div className="flex w-full rounded-full bg-cream/90 p-1 sm:w-fit ring-1 ring-[#f0d9c8]">
            {INSTRUMENTS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={instrument === id}
                onClick={() => {
                  setInstrument(id);
                  setSubmitError(null);
                  setSheetText(
                    convertSheetDisplay(sheetText, id === "music_tiles" ? "number" : keyLabel),
                  );
                }}
                className={`min-h-10 flex-1 whitespace-nowrap rounded-full px-1 text-sm sm:flex-none sm:px-6 font-black transition ${
                  instrument === id
                    ? "bg-white text-ink shadow-[0_1px_0_#f0d9c8]"
                    : "text-ink/55 hover:text-ink"
                }`}
              >
                {t(`${id}.name`)}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="song-title" className="mb-1.5 block text-xs font-black text-ink/65">
              {t("editor.title")}
            </label>
            <input
              id="song-title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setSubmitError(null);
              }}
              placeholder={t("editor.titleHint")}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="song-bpm" className="mb-1.5 block text-xs font-black text-ink/65">
              {t("editor.bpm")}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="song-bpm"
                ref={bpmRef}
                type="number"
                min={SUBMISSION_LIMITS.bpmMin}
                max={
                  tileLimit && !needsSpacing
                    ? Math.min(tileLimit.bpm, SUBMISSION_LIMITS.bpmMax)
                    : SUBMISSION_LIMITS.bpmMax
                }
                aria-invalid={bpmError !== null && !needsSpacing}
                aria-describedby={bpmError && !needsSpacing ? "song-bpm-error" : undefined}
                step={1}
                value={bpmText}
                onChange={(event) => {
                  setBpmText(event.target.value);
                  setSubmitError(null);
                }}
                className={`${INPUT_CLASS} max-w-20 shrink-0 tabular-nums aria-invalid:ring-[#c0446b] sm:max-w-24`}
              />
              <div className="grid max-w-48 flex-1 grid-cols-4 gap-1">
                {BPM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setBpmText(String(preset));
                      setSubmitError(null);
                    }}
                    className={`rounded-full py-2 text-xs font-black transition ${
                      parsedBpm === preset
                        ? "bg-peach text-ink"
                        : "bg-cream text-ink/65 hover:bg-white"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            {bpmError && !needsSpacing && (
              <p
                id="song-bpm-error"
                className="mt-2 text-xs font-bold leading-relaxed text-[#ac3056]"
                role="status"
              >
                {bpmError[language]}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-black text-ink/65">{t("editor.difficulty")}</span>
          <div className="flex items-center gap-1">
            {([1, 2, 3] as const).map((level) => (
              <button
                key={level}
                type="button"
                aria-label={t("sheet.level", { level })}
                aria-pressed={difficulty === level}
                onClick={() => setDifficulty((prev) => (prev === level ? null : level))}
                className="rounded-lg p-1 transition hover:bg-white/80"
              >
                <StarIcon className="size-6" filled={difficulty !== null && level <= difficulty} />
              </button>
            ))}
            {difficulty !== null && (
              <span className="ml-1 text-xs font-bold text-ink/50">
                {difficulty === 1
                  ? t("editor.easy")
                  : difficulty === 2
                    ? t("editor.medium")
                    : t("editor.hard")}
              </span>
            )}
          </div>
        </div>

        {instrument === "music_tiles" && (
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between gap-2 text-xs font-black">
              <label htmlFor="song-code-0" className="text-ink/65">
                {t("music_tiles.input")}
              </label>
              <button
                type="button"
                className="flex min-h-10 items-center gap-1 rounded-full px-2 text-[#a64923] hover:bg-white/70"
                onClick={() => {
                  const row = { id: nextCodeId.current++, value: "" };
                  flushSync(() => setCodes([...codes, row]));
                  lastCode.current?.focus();
                }}
              >
                <span aria-hidden="true" className="text-lg">
                  +
                </span>
                {t("music_tiles.addCode")}
              </button>
            </div>
            <div className="grid gap-2.5">
              {codes.map(({ id, value }, index) => (
                <div key={id} className="relative">
                  <input
                    id={`song-code-${index}`}
                    ref={index === codes.length - 1 ? lastCode : null}
                    aria-label={`${t("music_tiles.codes")} ${index + 1}`}
                    className={`${INPUT_CLASS} pr-12`}
                    placeholder={t("music_tiles.codeHint")}
                    value={value}
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(event) => {
                      const next = [...codes];
                      next[index] = { id, value: event.target.value };
                      setCodes(next);
                      setSubmitError(null);
                    }}
                    onPaste={(event) => {
                      const text = event.clipboardData.getData("text/plain");
                      if (!/[\r\n]/.test(text)) return;
                      event.preventDefault();
                      const pasted = text
                        .split(/[\r\n]+/)
                        .map((line) => line.trim())
                        .filter(Boolean);
                      if (!pasted.length) return;
                      const input = event.currentTarget;
                      const replace =
                        !value.trim() ||
                        (input.selectionStart === 0 && input.selectionEnd === value.length);
                      const next = [...codes];
                      next.splice(
                        replace ? index : index + 1,
                        replace ? 1 : 0,
                        ...pasted.map((code, i) => ({
                          id: replace && i === 0 ? id : nextCodeId.current++,
                          value: code,
                        })),
                      );
                      setCodes(next);
                      setSubmitError(null);
                    }}
                  />
                  {(codes.length > 1 || value) && (
                    <button
                      type="button"
                      aria-label={t("music_tiles.removeCode", { number: index + 1 })}
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-full text-ink/55 hover:text-ink"
                      onClick={() => {
                        setCodes(
                          codes.length === 1
                            ? [{ id, value: "" }]
                            : codes.filter((row) => row.id !== id),
                        );
                        setSubmitError(null);
                      }}
                    >
                      <svg
                        aria-hidden="true"
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      >
                        <path d="M3 3l10 10M13 3L3 13" />
                      </svg>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <details
          open={moreOpen}
          onToggle={(event) => setMoreOpen((event.target as HTMLDetailsElement).open)}
          className="mt-4 rounded-2xl bg-cream/70 p-3"
        >
          <summary className="cursor-pointer select-none text-xs font-black text-ink/65">
            {t(instrument === "music_tiles" ? "editor.more" : "ensemble.more")}
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="song-subtitle" className="mb-1 block text-xs font-bold text-ink/60">
                {t("editor.subtitle")}
              </label>
              <input
                id="song-subtitle"
                type="text"
                value={subtitle}
                onChange={(event) => setSubtitle(event.target.value)}
                placeholder={t("editor.subtitleHint")}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="song-tags" className="mb-1 block text-xs font-bold text-ink/60">
                {t("editor.tags")}
              </label>
              <input
                id="song-tags"
                type="text"
                value={tagsText}
                onChange={(event) => setTagsText(event.target.value)}
                placeholder={t("editor.tagsHint")}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="song-author" className="mb-1 block text-xs font-bold text-ink/60">
                {t("editor.author")}
              </label>
              <input
                id="song-author"
                type="text"
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                placeholder={t("editor.authorHint")}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="song-author-url" className="mb-1 block text-xs font-bold text-ink/60">
                {t("editor.link")}
              </label>
              <input
                id="song-author-url"
                type="url"
                value={authorUrl}
                onChange={(event) => setAuthorUrl(event.target.value)}
                placeholder={t("editor.linkHint")}
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="song-notes" className="mb-1 block text-xs font-bold text-ink/60">
                {t("editor.notes")}
              </label>
              <input
                id="song-notes"
                type="text"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder={t("editor.notesHint")}
                className={INPUT_CLASS}
              />
            </div>
            {moreOpen && instrument !== "music_tiles" && (
              <LinksField
                base={{
                  id: communityId ?? editId ?? undefined,
                  title,
                  instrument,
                  bpm: previewBpm,
                }}
                links={ensemble}
                onChange={setEnsemble}
                picking={picking}
                setPicking={setPicking}
              />
            )}
          </div>
        </details>
      </section>

      <section className={CARD_CLASS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-black">{t("editor.sheet")}</h2>
            <button
              type="button"
              aria-expanded={guideOpen}
              onClick={() => setGuideOpen((prev) => !prev)}
              className={`rounded-full px-3 py-1 text-xs font-black transition ${
                guideOpen
                  ? "bg-peach text-white"
                  : "bg-cream text-[#d46f38] ring-1 ring-peach/40 hover:bg-white"
              }`}
            >
              {guideOpen ? t("editor.hide") : t("editor.help")}
            </button>
          </div>
          {instrument !== "music_tiles" && (
            <div className="flex items-center gap-1 rounded-full bg-cream/90 p-1">
              {KEY_LABEL_OPTIONS.map((option) => (
                <button
                  key={option.keyLabel}
                  type="button"
                  title={option.description}
                  aria-label={option.description}
                  aria-pressed={keyLabel === option.keyLabel}
                  onClick={() => changeKeyLabel(option.keyLabel)}
                  className={`rounded-full px-3 py-1 text-xs font-black tracking-wider transition ${
                    keyLabel === option.keyLabel
                      ? "bg-white shadow-[0_2px_0_#f0d9c8]"
                      : "text-ink/45"
                  }`}
                >
                  {option.text}
                </button>
              ))}
            </div>
          )}
        </div>

        {guideOpen &&
          (instrument === "music_tiles" ? (
            <p className="my-2 text-sm">{t("music_tiles.notation")}</p>
          ) : (
            <NotationQuickGuide keyLabel={keyLabel} />
          ))}

        {/* 发声快捷录入键盘：点按即插记号并播放对应乐器音色 */}
        <div className="mb-3 rounded-2xl bg-cream/80 p-3">
          <SampleNotice instrument={instrument} />
          {instrument === "music_tiles" && (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {TILE_SYMBOLS.map((symbol, index) => (
                <button
                  key={symbol}
                  className="mx-auto w-full max-w-20 font-black active:translate-y-1"
                  type="button"
                  onClick={async () => {
                    handleInsertSymbol(symbol);
                    const ctx = await prepareAudio();
                    playTone(
                      ctx,
                      NOTE_KEYS[index % 7].key,
                      ctx.currentTime,
                      0.65,
                      instrument,
                      index === 7 ? 1 : 0,
                    );
                  }}
                >
                  <TileFace index={index} />
                  {index === 7 ? "1̇" : symbol}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {instrumentKeys.map(({ key, degree, mobileLabel, mobileSubLabel }) => (
              <button
                key={key}
                type="button"
                disabled={!samplesReady}
                onClick={() => handleInsertNote(key)}
                className="flex flex-col items-center justify-center rounded-2xl bg-white py-2 shadow-[0_3px_0_#f0d9c8] transition hover:bg-[#fffaf5] active:translate-y-0.5 active:shadow-[0_1px_0_#f0d9c8] disabled:opacity-50"
              >
                <span className="text-lg leading-none font-black sm:text-xl">
                  {keyLabel === "keyboard" ? key : mobileLabel}
                </span>
                <span className="mt-1 text-[10px] leading-none font-bold text-ink/50">
                  {keyLabel === "keyboard" ? `${degree} ${mobileSubLabel ?? ""}` : mobileSubLabel}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              title={t("editor.holdHint")}
              onClick={() => handleInsertSymbol("-")}
              className={TOOL_BUTTON_CLASS}
            >
              {t("editor.hold")}
            </button>
            <button
              type="button"
              title={t("editor.restHint")}
              onClick={() => handleInsertSymbol("0")}
              className={TOOL_BUTTON_CLASS}
            >
              {t("editor.rest")}
            </button>
            <button
              type="button"
              title={t("editor.barHint")}
              onClick={handleInsertBar}
              className={TOOL_BUTTON_CLASS}
            >
              {t("editor.bar")}
            </button>
            {instrument === "music_tiles" && (
              <button
                type="button"
                onClick={() => handleInsertSymbol("()")}
                className={TOOL_BUTTON_CLASS}
              >
                ( ) {t("music_tiles.pair")}
              </button>
            )}
            <button
              type="button"
              title={t("editor.groupHint")}
              onClick={handleInsertBracket}
              className={
                insideBracket
                  ? "rounded-xl bg-peach px-3 py-2 text-xs font-black text-white shadow-[0_2px_0_#e07f4a] transition active:translate-y-0.5"
                  : TOOL_BUTTON_CLASS
              }
            >
              {insideBracket ? t("editor.endGroup") : t("editor.group")}
            </button>
            <button type="button" onClick={handleInsertNewLine} className={TOOL_BUTTON_CLASS}>
              {t("editor.newline")}
            </button>
            <button type="button" onClick={handleDeleteBackward} className={TOOL_BUTTON_CLASS}>
              {t("editor.backspace")}
            </button>
            {sheetText.trim() === "" && (
              <button
                type="button"
                onClick={() => {
                  const sample =
                    instrument === "music_tiles"
                      ? TILE_SAMPLE
                      : convertSheetDisplay(
                          instrument === "guitar" ? GUITAR_SAMPLE_SHEET : SAMPLE_SHEET,
                          keyLabel,
                        );
                  applyEdit({ text: sample, cursor: sample.length });
                }}
                className="ml-auto rounded-xl bg-white/75 px-3 py-2 text-xs font-bold text-ink/60 ring-1 ring-white transition hover:bg-white hover:text-ink"
              >
                {t("editor.sample")}
              </button>
            )}
          </div>
          {insideBracket && (
            <p className="mt-2 text-xs font-bold text-[#d46f38]">{t("editor.grouping")}</p>
          )}
        </div>

        <textarea
          ref={textareaRef}
          aria-invalid={needsSpacing}
          aria-describedby={needsSpacing ? "song-spacing-error" : undefined}
          value={sheetText}
          onChange={(event) => {
            setSheetText(event.target.value);
            setSubmitError(null);
            setCopiedJson(false);
            selectionRef.current = {
              start: event.target.selectionStart,
              end: event.target.selectionEnd,
            };
            setInsideBracket(isInsideBracket(event.target.value, event.target.selectionStart));
          }}
          onSelect={syncSelectionFromTextarea}
          onClick={syncSelectionFromTextarea}
          onKeyUp={syncSelectionFromTextarea}
          placeholder={
            instrument === "music_tiles"
              ? TILE_SAMPLE
              : convertSheetDisplay(
                  instrument === "guitar" ? GUITAR_SAMPLE_SHEET : SAMPLE_SHEET,
                  keyLabel,
                )
          }
          spellCheck={false}
          aria-label={t("editor.input")}
          className="h-44 w-full rounded-2xl bg-white p-3.5 font-mono text-sm leading-relaxed text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach aria-invalid:ring-[#c0446b]"
        />

        {needsSpacing && bpmError && (
          <p
            id="song-spacing-error"
            role="status"
            className="mt-3 rounded-2xl bg-[#ffe7ef] px-3.5 py-2 text-sm font-bold text-[#ac3056]"
          >
            {bpmError[language]}
          </p>
        )}
        {parsedPreview.error !== null && (
          <p className="mt-3 rounded-2xl bg-[#ffe7ef] px-3.5 py-2 text-sm font-bold text-[#c0446b]">
            {parsedPreview.error}
          </p>
        )}
      </section>

      <section className={CARD_CLASS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black">{t("editor.preview")}</h2>
          {parsedPreview.sheet !== null && (
            <span className="text-xs font-bold text-ink/50">
              {t("sheet.barCount", { count: parsedPreview.sheet.bars.length })} ·{" "}
              {t("sheet.noteCount", { count: parsedPreview.sheet.notes.length })} ·{" "}
              {t("editor.duration", {
                seconds: ((parsedPreview.sheet.totalBeats * 60) / previewBpm).toFixed(1),
              })}
            </span>
          )}
        </div>

        {parsedPreview.sheet === null ? (
          <p className="rounded-2xl bg-cream/70 p-6 text-center text-sm font-semibold text-ink/50">
            {t("editor.enter")}
          </p>
        ) : instrument === "music_tiles" ? (
          <TilePlayer
            key={previewBpm + ":" + normalizedSheet}
            sheet={parsedPreview.sheet}
            bpm={previewBpm}
            title={title}
            author={author}
          />
        ) : (
          <EditorPreviewPlayer
            key={`${instrument}:${previewBpm}:${normalizedSheet}`}
            sheet={parsedPreview.sheet}
            instrument={instrument}
            bpm={previewBpm}
            picking={picking}
            keyLabel={keyLabel}
          />
        )}
      </section>

      {showVerification && (
        <div className="mb-3">
          <p className="text-sm font-bold text-ink/70">{t("editor.verify")}</p>
          <TurnstileWidget onTokenChange={setTurnstileToken} />
        </div>
      )}

      {submitError !== null && (
        <p className="mb-4 rounded-2xl bg-[#ffe7ef] px-4 py-2.5 text-sm font-bold text-[#c0446b]">
          {errorMessage(submitError, language)}
        </p>
      )}

      {(apiEnabled || isCommunityEdit) && (
        <p className="mb-3 text-xs leading-5 font-semibold text-ink/70">
          {t("usage.notice")}{" "}
          <Link
            href="/usage#rules"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold underline underline-offset-4 hover:text-ink"
          >
            {t("usage.title")} ↗
          </Link>
        </p>
      )}
      {bpmError && (apiEnabled || isCommunityEdit) && (
        <button
          type="button"
          className="mb-3 block rounded-2xl bg-[#ffe7ef] px-3.5 py-2.5 text-left text-sm font-bold text-[#ac3056] hover:underline"
          onClick={() => {
            if (needsSpacing) {
              const textarea = textareaRef.current!;
              const bars = [...sheetText.matchAll(/[^|]+/g)].filter(([text]) => text.trim());
              const bar = bars[tileLimit.bar - 1];
              const start = bar.index + bar[0].search(/\S/);
              textarea.setSelectionRange(start, start);
              textarea.focus();
              textarea.scrollIntoView({ block: "center" });
            } else {
              const input = bpmRef.current!;
              input.focus({ preventScroll: true });
              input.select();
              input.scrollIntoView({ block: "center" });
            }
          }}
        >
          {needsSpacing
            ? t("music_tiles.fixSpacing", { bar: tileLimit.bar })
            : t("music_tiles.fixTempo")}{" "}
          ↑
        </button>
      )}
      {(apiEnabled || isCommunityEdit) && qualityErrors.length > 0 && (
        <div
          role="status"
          className="mb-3 rounded-2xl bg-[#fff7e9] px-4 py-2.5 text-sm font-bold leading-6 text-[#925026]"
        >
          {qualityErrors.map((message) => (
            <p key={message.en}>{message[language]}</p>
          ))}
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {isCommunityEdit ? (
          <button
            type="button"
            onClick={() => void handleSubmitCommunity()}
            disabled={
              bpmError !== null ||
              qualityErrors.length > 0 ||
              !authLoaded ||
              submittingCommunity ||
              (showVerification && !turnstileToken) ||
              title.trim() === "" ||
              sheetText.trim() === ""
            }
            className={PRIMARY_BUTTON}
          >
            {submittingCommunity ? t("editor.submitting") : t("editor.saveChanges")}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleSave}
              disabled={title.trim() === "" || sheetText.trim() === ""}
              className={PRIMARY_BUTTON}
            >
              {editId !== null ? t("editor.save") : t("editor.saveNew")}
            </button>
            {apiEnabled && (
              <button
                type="button"
                onClick={() => void handleSubmitCommunity()}
                disabled={
                  bpmError !== null ||
                  qualityErrors.length > 0 ||
                  !authLoaded ||
                  submittingCommunity ||
                  (showVerification && !turnstileToken) ||
                  title.trim() === "" ||
                  sheetText.trim() === ""
                }
                className="rounded-full bg-[#2f9e66] px-6 py-2.5 font-black text-white shadow-[0_4px_0_#22794d] transition active:translate-y-0.5 active:shadow-[0_2px_0_#22794d] disabled:opacity-50"
              >
                {submittingCommunity
                  ? t("editor.sending")
                  : currentUser !== null
                    ? t("editor.submit")
                    : t("editor.signIn")}
              </button>
            )}
          </>
        )}
        <button
          type="button"
          onClick={handleCopyJson}
          disabled={title.trim() === "" || sheetText.trim() === ""}
          className={SECONDARY_BUTTON}
        >
          {copiedJson ? t("editor.copied") : t("editor.copy")}
        </button>
        {sheetText.trim() !== "" && (
          <button
            type="button"
            onClick={() => applyEdit({ text: "", cursor: 0 })}
            className="ml-auto text-xs font-bold text-ink/45 transition hover:text-ink"
          >
            {t("editor.clear")}
          </button>
        )}
      </div>

      {loginOpen && (
        <AuthDialog onClose={() => setLoginOpen(false)} description={t("editor.afterLogin")} />
      )}

      <Dialog ref={receiptDialogRef}>
        {submittedReceipt && (
          <Image
            src="/yuno/sent.webp"
            alt=""
            width={96}
            height={96}
            unoptimized
            className="mx-auto mb-3"
          />
        )}
        <h3 className="text-xl font-black">
          {submittedReceipt?.mode === "published"
            ? t("editor.updated")
            : submittedReceipt?.mode === "update"
              ? t("editor.revised")
              : t("editor.submitted")}
        </h3>
        <p className="mt-2 text-sm font-semibold text-ink/65 wrap-anywhere">
          {submittedReceipt &&
            t(
              submittedReceipt.mode === "published"
                ? instrument === "music_tiles"
                  ? "music_tiles.receipt"
                  : "ensemble.receipt"
                : "editor.receipt",
              {
                title: submittedReceipt.title,
                minutes: PUBLIC_CACHE_MINUTES,
              },
            )}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              receiptDialogRef.current?.close();
              router.push("/my?tab=submissions");
            }}
            className="rounded-full bg-peach px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_#e07f4a]"
          >
            {t("editor.view")}
          </button>
        </div>
      </Dialog>
    </main>
  );
}

/** 写谱速查说明：按当前 ASD / 123 模式动态展示例子，方便新手边看边写。 */
function NotationQuickGuide({ keyLabel }: { keyLabel: KeyLabel }) {
  const { t } = useTranslation();
  const fmt = (raw: string) => convertSheetDisplay(raw, keyLabel);
  const items = [
    {
      name: t("editor.beat"),
      code: fmt("A A J J"),
      desc: t("editor.beatHint"),
    },
    {
      name: t("editor.sustain"),
      code: t("editor.holdExample", { short: fmt("J -"), long: fmt("J - - -") }),
      desc: t("editor.sustainHint"),
    },
    {
      name: t("editor.silence"),
      code: t("editor.restExample"),
      desc: t("editor.silenceHint"),
    },
    {
      name: t("editor.split"),
      code: t("editor.example", { halves: fmt("[AS]"), dotted: fmt("D [-S]") }),
      desc: t("editor.splitHint"),
    },
    {
      name: t("editor.divider"),
      code: fmt("A A J J | K K J - |"),
      desc: t("editor.dividerHint"),
    },
  ];

  return (
    <div className="mb-3 rounded-2xl bg-white/85 p-3.5 ring-1 ring-[#f0d9c8]">
      <p className="mb-2.5 text-xs font-bold text-ink/65">
        {t("editor.rule")}
        <strong className="font-black text-ink">{t("editor.oneBeat")}</strong>
        {t("editor.try")}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.name} className="rounded-xl bg-cream/75 p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-black text-ink">{item.name}</span>
              <code className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#d46f38]">
                {item.code}
              </code>
            </div>
            <p className="mt-1 text-xs leading-relaxed font-semibold text-ink/60">{item.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 编辑器内置的实时试听预览：支持直接点小节选段试听，方便边写边校对。 */
function EditorPreviewPlayer({
  sheet,
  picking,
  instrument,
  bpm,
  keyLabel,
}: {
  sheet: ParsedSheet;
  picking: boolean;
  instrument: InstrumentId;
  bpm: number;
  keyLabel: KeyLabel;
}) {
  const [barRange, setBarRange] = useState<BarRange | null>(null);
  const [loop, setLoop] = useState(false);
  const slice = useMemo(() => sliceSheetByBars(sheet, barRange), [sheet, barRange]);
  const rangeKey = barRange === null ? "all" : `${barRange[0]}-${barRange[1]}`;

  function selectBar(barIndex: number) {
    setBarRange((previous) => {
      if (previous === null) {
        return [barIndex, barIndex];
      }
      const [start, end] = previous;
      if (start === end) {
        if (barIndex === start) {
          return null;
        }
        return barIndex < start ? [barIndex, start] : [start, barIndex];
      }
      return [barIndex, barIndex];
    });
  }

  return (
    <EditorPreviewPlayerInner
      key={rangeKey}
      picking={picking}
      sheet={sheet}
      slice={slice}
      instrument={instrument}
      bpm={bpm}
      loop={loop}
      onLoopChange={setLoop}
      barRange={barRange}
      onSelectBar={selectBar}
      onClearBarRange={() => setBarRange(null)}
      keyLabel={keyLabel}
    />
  );
}

function EditorPreviewPlayerInner({
  sheet,
  picking,
  slice,
  instrument,
  bpm,
  loop,
  onLoopChange,
  barRange,
  onSelectBar,
  onClearBarRange,
  keyLabel,
}: {
  sheet: ParsedSheet;
  picking: boolean;
  slice: ReturnType<typeof sliceSheetByBars>;
  instrument: InstrumentId;
  bpm: number;
  loop: boolean;
  onLoopChange: (loop: boolean) => void;
  barRange: BarRange | null;
  onSelectBar: (barIndex: number) => void;
  onClearBarRange: () => void;
  keyLabel: KeyLabel;
}) {
  const { t } = useTranslation();
  const preview = usePreview(slice, bpm, loop, instrument);
  useEffect(() => {
    if (picking) preview.stop();
  }, [picking, preview.stop]);
  const samplesReady = useInstrumentSamples(instrument) === "ready";
  const hasNotes = slice.notes.length > 0;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        {preview.playing ? (
          <button type="button" onClick={preview.stop} className={SECONDARY_BUTTON}>
            {t("player.stopPreview")}
          </button>
        ) : (
          <button
            type="button"
            disabled={!samplesReady || !hasNotes}
            onClick={preview.start}
            className={PRIMARY_BUTTON}
          >
            {t("editor.play")}
          </button>
        )}
        <label className={`flex items-center gap-2 ${preview.playing ? "opacity-50" : ""}`}>
          <input
            type="checkbox"
            checked={loop}
            disabled={preview.playing}
            onChange={(event) => onLoopChange(event.target.checked)}
            className="size-4 accent-peach"
          />
          <span className="text-sm font-bold">{t("editor.loop")}</span>
        </label>
        {barRange !== null && (
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="rounded-full bg-peach/15 px-3 py-1 font-black text-[#d46f38]">
              {t("editor.range")}
              {barRange[0] === barRange[1]
                ? t("player.bar", { start: barRange[0] + 1 })
                : t("player.bars", { start: barRange[0] + 1, end: barRange[1] + 1 })}
            </span>
            <button
              type="button"
              onClick={onClearBarRange}
              className="rounded-full bg-white px-2.5 py-1 font-black text-ink/70 ring-1 ring-[#f0d9c8] hover:bg-cream"
            >
              {t("player.whole")}
            </button>
          </div>
        )}
      </div>
      <SheetView
        sheet={sheet}
        instrument={instrument}
        activeNoteIndex={preview.activeNoteIndex}
        keyLabel={keyLabel}
        compact={false}
        barRange={barRange}
        onSelectBar={onSelectBar}
      />
    </div>
  );
}
