"use client";

import { type AuthUser, type CreatorSongItem, validateSubmissionSong } from "@bugu-tunes/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StarIcon } from "@/components/decorations";
import { Dialog } from "@/components/dialog";
import {
  fetchCurrentUser,
  fetchMySongs,
  isCommunityApiEnabled,
  submitNewSong,
  submitSongRevision,
  TURNSTILE_SITE_KEY,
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
  normalizeSheetToLetters,
  parseTagInput,
  type TextSelectionEdit,
} from "@/features/editor/sheet-editor-utils";
import {
  findImportedSong,
  saveLocalSong,
  validateSongRecord,
} from "@/features/import/imported-songs";
import { playTone, prepareAudio } from "@/features/sheet/audio";
import {
  type BarRange,
  type KeyLabel,
  NOTE_KEYS,
  type NoteKey,
  type ParsedSheet,
  parseSheet,
  sliceSheetByBars,
} from "@/features/sheet/notation";
import { SheetView } from "@/features/sheet/sheet-view";
import { usePreview } from "@/features/sheet/use-preview";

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

const KEY_LABEL_OPTIONS: { keyLabel: KeyLabel; text: string; description: string }[] = [
  { keyLabel: "keyboard", text: "ASD", description: "显示键盘字母（PC 版游戏）" },
  { keyLabel: "number", text: "123", description: "显示数字（手机版游戏）" },
];

/**
 * 混合谱面编辑器：支持新建（/create）、编辑本机谱面（/create?id=xxx）与修订已投稿社区谱面（/create?communityId=xxx）。
 * 顶部填基础信息，中间提供发声快捷按键与文本双向录入，下方实时渲染谱面并支持选小节试听。
 */
export function SongEditor() {
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const communityId = searchParams.get("communityId");
  const isCommunityEdit = communityId !== null;
  const apiEnabled = isCommunityApiEnabled();
  const router = useRouter();

  const [loadedEdit, setLoadedEdit] = useState(editId === null && communityId === null);
  const [missingEdit, setMissingEdit] = useState(false);
  const [missingReason, setMissingReason] = useState<string | null>(null);
  const [needLoginForEdit, setNeedLoginForEdit] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [communityItem, setCommunityItem] = useState<CreatorSongItem | null>(null);

  const [title, setTitle] = useState("");
  const [bpmText, setBpmText] = useState("100");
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

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [submittingCommunity, setSubmittingCommunity] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    mode: "create" | "update";
    title: string;
  } | null>(null);
  const receiptDialogRef = useRef<HTMLDialogElement>(null);
  const authDialogRef = useRef<HTMLDialogElement>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  const applyLoadedSong = useCallback(
    (
      song: {
        title: string;
        bpm: number;
        sheet: string;
        difficulty?: 1 | 2 | 3;
        subtitle?: string;
        author?: string;
        author_url?: string;
        notes?: string;
        tags?: string[];
      },
      resolvedKeyLabel: KeyLabel,
    ) => {
      const displaySheet = convertSheetDisplay(song.sheet.trim(), resolvedKeyLabel);
      setTitle(song.title);
      setBpmText(String(song.bpm));
      setDifficulty(song.difficulty ?? null);
      setSubtitle(song.subtitle ?? "");
      setAuthor(song.author ?? "");
      setAuthorUrl(song.author_url ?? "");
      setNotes(song.notes ?? "");
      setTagsText(song.tags?.join("、") ?? "");
      setSheetText(displaySheet);
      selectionRef.current = {
        start: displaySheet.length,
        end: displaySheet.length,
      };
      setMoreOpen(
        Boolean(song.subtitle || song.author || song.author_url || song.notes || song.tags?.length),
      );
    },
    [],
  );

  async function loadCommunityDraftForEdit(targetId: string, resolvedKeyLabel: KeyLabel) {
    setMissingEdit(false);
    setNeedLoginForEdit(false);
    const items = await fetchMySongs();
    const found = items.find((item) => item.song_id === targetId);
    if (found === undefined) {
      setMissingEdit(true);
      setMissingReason("找不到这份投稿，或它不属于当前登录账号。");
      setLoadedEdit(true);
      return;
    }
    if (found.deleted) {
      setMissingEdit(true);
      setMissingReason("这份谱面已下架，如需重新发布请新建投稿。");
      setLoadedEdit(true);
      return;
    }
    const latest = found.latest_submission;
    const draft =
      latest !== null && (latest.status === "pending" || latest.status === "rejected")
        ? latest.payload
        : (found.song ?? latest?.payload ?? null);
    if (draft === null) {
      setMissingEdit(true);
      setMissingReason("找不到可编辑的谱面内容。");
      setLoadedEdit(true);
      return;
    }
    setCommunityItem(found);
    applyLoadedSong(draft, resolvedKeyLabel);
    setLoadedEdit(true);
  }

  useEffect(() => {
    const savedKeyLabel = localStorage.getItem(KEY_LABEL_STORAGE_KEY) as KeyLabel | null;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const resolvedKeyLabel = savedKeyLabel ?? (coarse ? "number" : "keyboard");
    setIsTouchDevice(coarse);
    setKeyLabel(resolvedKeyLabel);

    let cancelled = false;
    if (apiEnabled) {
      void fetchCurrentUser()
        .then((user) => {
          if (!cancelled) {
            setCurrentUser(user);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setCurrentUser(null);
          }
        });
    }

    if (communityId !== null) {
      if (!apiEnabled) {
        setMissingEdit(true);
        setMissingReason("当前未配置社区投稿后端，暂无法编辑投稿谱面。");
        setLoadedEdit(true);
        return () => {
          cancelled = true;
        };
      }

      setMissingEdit(false);
      setNeedLoginForEdit(false);
      void fetchCurrentUser()
        .then(async (user) => {
          if (cancelled) return;
          setCurrentUser(user);
          if (user === null) {
            setNeedLoginForEdit(true);
            setLoadedEdit(true);
            return;
          }
          const items = await fetchMySongs();
          if (cancelled) return;
          const found = items.find((item) => item.song_id === communityId);
          if (found === undefined) {
            setMissingEdit(true);
            setMissingReason("找不到这份投稿，或它不属于当前登录账号。");
            setLoadedEdit(true);
            return;
          }
          if (found.deleted) {
            setMissingEdit(true);
            setMissingReason("这份谱面已下架，如需重新发布请新建投稿。");
            setLoadedEdit(true);
            return;
          }
          const latest = found.latest_submission;
          const draft =
            latest !== null && (latest.status === "pending" || latest.status === "rejected")
              ? latest.payload
              : (found.song ?? latest?.payload ?? null);
          if (draft === null) {
            setMissingEdit(true);
            setMissingReason("找不到可编辑的谱面内容。");
            setLoadedEdit(true);
            return;
          }
          setCommunityItem(found);
          applyLoadedSong(draft, resolvedKeyLabel);
          setLoadedEdit(true);
        })
        .catch((err) => {
          if (cancelled) return;
          setMissingEdit(true);
          setMissingReason((err as Error).message);
          setLoadedEdit(true);
        });

      return () => {
        cancelled = true;
      };
    }

    if (editId === null) {
      setLoadedEdit(true);
      setMissingEdit(false);
      return () => {
        cancelled = true;
      };
    }
    const existing = findImportedSong(editId);
    if (existing === undefined) {
      setMissingEdit(true);
      setMissingReason("它可能已被删除，或者保存在另一台设备的浏览器里。");
      setLoadedEdit(true);
      return () => {
        cancelled = true;
      };
    }
    applyLoadedSong(existing, resolvedKeyLabel);
    setLoadedEdit(true);
    return () => {
      cancelled = true;
    };
  }, [apiEnabled, applyLoadedSong, communityId, editId]);

  useEffect(() => {
    if ((editId !== null || communityId !== null) && title.trim() !== "") {
      document.title = `编辑「${title.trim()}」 · 布谷琴谱`;
    } else {
      document.title = "自己写谱 · 布谷琴谱";
    }
  }, [communityId, editId, title]);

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
    const context = await prepareAudio();
    playTone(context, key, context.currentTime, 0.28);
  }

  function handleInsertNote(key: NoteKey) {
    playPreviewKey(key);
    const { start, end } = selectionRef.current;
    const noteKey = NOTE_KEYS.find((item) => item.key === key)!;
    const token = keyLabel === "keyboard" ? noteKey.key : String(noteKey.degree);
    applyEdit(insertSheetSymbol(sheetText, start, end, token));
  }

  function handleInsertSymbol(symbol: "-" | "0") {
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

  const normalizedSheet = useMemo(() => normalizeSheetToLetters(sheetText).trim(), [sheetText]);

  const parsedPreview = useMemo<{ sheet: ParsedSheet | null; error: string | null }>(() => {
    if (normalizedSheet === "") {
      return { sheet: null, error: null };
    }
    try {
      const parsed = parseSheet(normalizedSheet);
      if (parsed.notes.length === 0) {
        return { sheet: null, error: "谱面里还没有音符，请至少添加一个音（A–L / 1–7）" };
      }
      return { sheet: parsed, error: null };
    } catch (parseError) {
      return { sheet: null, error: (parseError as Error).message };
    }
  }, [normalizedSheet]);

  const parsedBpm = Number.parseInt(bpmText, 10);
  const previewBpm = Number.isInteger(parsedBpm) && parsedBpm > 0 ? parsedBpm : 100;

  function buildRecord(): Record<string, unknown> {
    const bpmValue = Number(bpmText.trim());
    const tags = parseTagInput(tagsText);
    return {
      title,
      bpm: bpmValue,
      sheet: normalizedSheet,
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
      setSubmitError((saveError as Error).message);
    }
  }

  async function handleCopyJson() {
    try {
      const validated = validateSongRecord(buildRecord());
      await navigator.clipboard.writeText(JSON.stringify(validated, null, 2));
      setSubmitError(null);
      setCopiedJson(true);
    } catch (validateError) {
      setSubmitError((validateError as Error).message);
    }
  }

  async function handleSubmitCommunity(overrideUser?: AuthUser) {
    setSubmitError(null);
    const activeUser = overrideUser ?? currentUser;
    if (activeUser === null) {
      authDialogRef.current?.showModal();
      return;
    }

    let validatedSong: ReturnType<typeof validateSubmissionSong>;
    try {
      const record = buildRecord();
      if (record.author === undefined) {
        record.author = activeUser.username;
      }
      validatedSong = validateSubmissionSong(record);
    } catch (validateError) {
      setSubmitError((validateError as Error).message);
      return;
    }

    if (TURNSTILE_SITE_KEY !== "" && !turnstileToken) {
      setSubmitError("请先完成下方人机验证后再提交");
      return;
    }

    setSubmittingCommunity(true);
    try {
      if (isCommunityEdit && communityId !== null) {
        const result = await submitSongRevision(communityId, {
          song: validatedSong,
          turnstile_token: turnstileToken,
        });
        setSubmittedReceipt({
          mode: "update",
          title: result.submission.payload.title,
        });
      } else {
        const result = await submitNewSong({
          song: validatedSong,
          turnstile_token: turnstileToken,
        });
        setSubmittedReceipt({
          mode: "create",
          title: result.submission.payload.title,
        });
      }
      setTurnstileToken(undefined);
      setTurnstileResetKey((prev) => prev + 1);
      receiptDialogRef.current?.showModal();
    } catch (error) {
      setSubmitError((error as Error).message);
      setTurnstileToken(undefined);
      setTurnstileResetKey((prev) => prev + 1);
    } finally {
      setSubmittingCommunity(false);
    }
  }

  if (!loadedEdit) {
    return null;
  }

  if (needLoginForEdit) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-black">请先登录创作者账号</h1>
        <p className="mt-2 font-semibold text-ink/55">登录后才能加载并修订你名下已投稿的谱面。</p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => authDialogRef.current?.showModal()}
            className={PRIMARY_BUTTON}
          >
            登录 / 注册
          </button>
          <Link href="/" className={BACK_LINK_CLASS}>
            ← 回到曲库
          </Link>
        </div>
        <AuthDialog
          dialogRef={authDialogRef}
          onAuthenticated={(user) => {
            setCurrentUser(user);
            if (communityId !== null) {
              void loadCommunityDraftForEdit(communityId, keyLabel).catch((err) => {
                setMissingEdit(true);
                setMissingReason((err as Error).message);
                setLoadedEdit(true);
              });
            }
          }}
        />
      </main>
    );
  }

  if (missingEdit) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-black">
          {isCommunityEdit ? "无法加载这份投稿谱面" : "找不到这份本机谱面"}
        </h1>
        <p className="mt-2 font-semibold text-ink/55">
          {missingReason ?? "它可能已被删除，或者保存在另一台设备的浏览器里。"}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/create" className={BACK_LINK_CLASS}>
            新建一份谱面
          </Link>
          <Link href="/" className={BACK_LINK_CLASS}>
            ← 回到曲库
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
            ? "← 返回谱面"
            : "← 曲库"}
        </Link>
        <Link href="/import" className={BACK_LINK_CLASS}>
          用 AI 生成谱面 →
        </Link>
      </div>

      <header className="mb-5">
        <h1 className="text-3xl font-black sm:text-4xl">
          {isCommunityEdit ? "修订投稿谱面" : editId !== null ? "编辑谱面" : "自己写谱"}
        </h1>
        <p className="mt-1 font-semibold text-ink/55">
          {isCommunityEdit
            ? "修改提交后将重新进入审核队列；审核通过前，线上已发布的旧版本会继续正常展示"
            : "点下方音符按钮可边听竖笛音边录入，也可以直接手敲字母；支持保存到本机或登录账号投稿到公共曲库"}
        </p>
        {isCommunityEdit && communityItem?.latest_submission?.status === "rejected" && (
          <p className="mt-2 rounded-2xl bg-[#ffe7ef] px-4 py-2 text-xs font-bold text-[#c0446b]">
            上次审核未通过
            {communityItem.latest_submission.review_note
              ? `：${communityItem.latest_submission.review_note}`
              : ""}
            ，修改后提交将重新进入审核。
          </p>
        )}
      </header>

      <section className={CARD_CLASS}>
        <h2 className="mb-3 text-base font-black">基本信息</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="song-title" className="mb-1.5 block text-xs font-black text-ink/65">
              曲名 *
            </label>
            <input
              id="song-title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setSubmitError(null);
              }}
              placeholder="例如：小星星"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="song-bpm" className="mb-1.5 block text-xs font-black text-ink/65">
              速度（BPM）*
            </label>
            <div className="flex items-center gap-2">
              <input
                id="song-bpm"
                type="number"
                min={30}
                max={360}
                step={1}
                value={bpmText}
                onChange={(event) => {
                  setBpmText(event.target.value);
                  setSubmitError(null);
                }}
                className={`${INPUT_CLASS} w-24 shrink-0 tabular-nums`}
              />
              <div className="flex flex-wrap gap-1">
                {BPM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBpmText(String(preset))}
                    className={`rounded-full px-2.5 py-1 text-xs font-black transition ${
                      parsedBpm === preset
                        ? "bg-peach text-white"
                        : "bg-cream text-ink/65 hover:bg-white"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-black text-ink/65">难度（可选）</span>
          <div className="flex items-center gap-1">
            {([1, 2, 3] as const).map((level) => (
              <button
                key={level}
                type="button"
                aria-label={`难度 ${level} 星`}
                aria-pressed={difficulty === level}
                onClick={() => setDifficulty((prev) => (prev === level ? null : level))}
                className="rounded-lg p-1 transition hover:bg-white/80"
              >
                <StarIcon className="size-6" filled={difficulty !== null && level <= difficulty} />
              </button>
            ))}
            {difficulty !== null && (
              <span className="ml-1 text-xs font-bold text-ink/50">
                {difficulty === 1 ? "简单" : difficulty === 2 ? "中等" : "较难"}
              </span>
            )}
          </div>
        </div>

        <details
          open={moreOpen}
          onToggle={(event) => setMoreOpen((event.target as HTMLDetailsElement).open)}
          className="mt-4 rounded-2xl bg-cream/70 p-3"
        >
          <summary className="cursor-pointer select-none text-xs font-black text-ink/65">
            更多信息（出处、整理者、主页链接、标签，均可选）
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="song-subtitle" className="mb-1 block text-xs font-bold text-ink/60">
                副标题 / 出处
              </label>
              <input
                id="song-subtitle"
                type="text"
                value={subtitle}
                onChange={(event) => setSubtitle(event.target.value)}
                placeholder="例如：法国民谣 / 《某动漫》插曲"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="song-tags" className="mb-1 block text-xs font-bold text-ink/60">
                标签（用逗号或空格分隔）
              </label>
              <input
                id="song-tags"
                type="text"
                value={tagsText}
                onChange={(event) => setTagsText(event.target.value)}
                placeholder="例如：民谣, 治愈"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="song-author" className="mb-1 block text-xs font-bold text-ink/60">
                整理者昵称
              </label>
              <input
                id="song-author"
                type="text"
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                placeholder="投稿收录后会展示你的署名"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="song-author-url" className="mb-1 block text-xs font-bold text-ink/60">
                个人主页链接（需先填昵称）
              </label>
              <input
                id="song-author-url"
                type="url"
                value={authorUrl}
                onChange={(event) => setAuthorUrl(event.target.value)}
                placeholder="https://github.com/... 或 B 站主页"
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="song-notes" className="mb-1 block text-xs font-bold text-ink/60">
                改编说明 / 备注（可选）
              </label>
              <input
                id="song-notes"
                type="text"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="例如：参考的简谱出处、移调或演奏提醒"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </details>
      </section>

      <section className={CARD_CLASS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-black">编写谱面 *</h2>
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
              {guideOpen ? "收起写谱说明" : "? 怎么写谱"}
            </button>
          </div>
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
                  keyLabel === option.keyLabel ? "bg-white shadow-[0_2px_0_#f0d9c8]" : "text-ink/45"
                }`}
              >
                {option.text}
              </button>
            ))}
          </div>
        </div>

        {guideOpen && <NotationQuickGuide keyLabel={keyLabel} />}

        {/* 发声快捷录入键盘：点按即插记号并播放短竖笛音 */}
        <div className="mb-3 rounded-2xl bg-cream/80 p-3">
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {NOTE_KEYS.map(({ key, degree, solfege }) => (
              <button
                key={key}
                type="button"
                onClick={() => handleInsertNote(key)}
                className="flex flex-col items-center justify-center rounded-2xl bg-white py-2 shadow-[0_3px_0_#f0d9c8] transition hover:bg-[#fffaf5] active:translate-y-0.5 active:shadow-[0_1px_0_#f0d9c8]"
              >
                <span className="text-lg leading-none font-black sm:text-xl">
                  {keyLabel === "keyboard" ? key : degree}
                </span>
                <span className="mt-1 text-[10px] leading-none font-bold text-ink/50">
                  {keyLabel === "keyboard" ? `${degree} ${solfege}` : solfege}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              title="把上一个音再延长 1 拍（连写多个可延长多拍）"
              onClick={() => handleInsertSymbol("-")}
              className={TOOL_BUTTON_CLASS}
            >
              — 延音
            </button>
            <button
              type="button"
              title="停顿 1 拍不发声"
              onClick={() => handleInsertSymbol("0")}
              className={TOOL_BUTTON_CLASS}
            >
              ○ 休止
            </button>
            <button
              type="button"
              title="分隔小节（通常每 4 拍或 3 拍放一个）"
              onClick={handleInsertBar}
              className={TOOL_BUTTON_CLASS}
            >
              | 小节线
            </button>
            <button
              type="button"
              title="把多个音放进方括号里平分 1 拍，例如两个半拍"
              onClick={handleInsertBracket}
              className={
                insideBracket
                  ? "rounded-xl bg-peach px-3 py-2 text-xs font-black text-white shadow-[0_2px_0_#e07f4a] transition active:translate-y-0.5"
                  : TOOL_BUTTON_CLASS
              }
            >
              {insideBracket ? "退出半拍 ]" : "[ ] 半拍分组"}
            </button>
            <button type="button" onClick={handleInsertNewLine} className={TOOL_BUTTON_CLASS}>
              ↵ 换行
            </button>
            <button type="button" onClick={handleDeleteBackward} className={TOOL_BUTTON_CLASS}>
              ⌫ 退格
            </button>
            {sheetText.trim() === "" && (
              <button
                type="button"
                onClick={() => {
                  const sample = convertSheetDisplay(SAMPLE_SHEET, keyLabel);
                  applyEdit({ text: sample, cursor: sample.length });
                }}
                className="ml-auto rounded-xl bg-white/75 px-3 py-2 text-xs font-bold text-ink/60 ring-1 ring-white transition hover:bg-white hover:text-ink"
              >
                填入示例
              </button>
            )}
          </div>
          {insideBracket && (
            <p className="mt-2 text-xs font-bold text-[#d46f38]">
              正在半拍分组 […] 内：继续点音符将紧密拼在同一拍里，点「退出半拍 ]」或「| 小节线」结束
            </p>
          )}
        </div>

        <textarea
          ref={textareaRef}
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
          placeholder={convertSheetDisplay(SAMPLE_SHEET, keyLabel)}
          spellCheck={false}
          aria-label="谱面文本输入框"
          className="h-44 w-full rounded-2xl bg-white p-3.5 font-mono text-sm leading-relaxed text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
        />

        {parsedPreview.error !== null && (
          <p className="mt-3 rounded-2xl bg-[#ffe7ef] px-3.5 py-2 text-sm font-bold text-[#c0446b]">
            {parsedPreview.error}
          </p>
        )}
      </section>

      <section className={CARD_CLASS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black">实时预览与试听</h2>
          {parsedPreview.sheet !== null && (
            <span className="text-xs font-bold text-ink/50">
              {parsedPreview.sheet.bars.length} 小节 · {parsedPreview.sheet.notes.length} 个音 · 约{" "}
              {((parsedPreview.sheet.totalBeats * 60) / previewBpm).toFixed(1)} 秒
            </span>
          )}
        </div>

        {parsedPreview.sheet === null ? (
          <p className="rounded-2xl bg-cream/70 p-6 text-center text-sm font-semibold text-ink/50">
            在上方录入几个音符后，这里会实时渲染谱面并支持一键试听
          </p>
        ) : (
          <EditorPreviewPlayer
            key={`${previewBpm}:${normalizedSheet}`}
            sheet={parsedPreview.sheet}
            bpm={previewBpm}
            keyLabel={keyLabel}
          />
        )}
      </section>

      {apiEnabled && (
        <div className="mb-3">
          <TurnstileWidget key={turnstileResetKey} onTokenChange={setTurnstileToken} />
        </div>
      )}

      {submitError !== null && (
        <p className="mb-4 rounded-2xl bg-[#ffe7ef] px-4 py-2.5 text-sm font-bold text-[#c0446b]">
          {submitError}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {isCommunityEdit ? (
          <button
            type="button"
            onClick={() => void handleSubmitCommunity()}
            disabled={submittingCommunity || title.trim() === "" || sheetText.trim() === ""}
            className={PRIMARY_BUTTON}
          >
            {submittingCommunity ? "提交中…" : "提交修订审核"}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleSave}
              disabled={title.trim() === "" || sheetText.trim() === ""}
              className={PRIMARY_BUTTON}
            >
              {editId !== null ? "保存修改并打开" : "保存到本机并打开"}
            </button>
            {apiEnabled && (
              <button
                type="button"
                onClick={() => void handleSubmitCommunity()}
                disabled={submittingCommunity || title.trim() === "" || sheetText.trim() === ""}
                className="rounded-full bg-[#2f9e66] px-6 py-2.5 font-black text-white shadow-[0_4px_0_#22794d] transition active:translate-y-0.5 active:shadow-[0_2px_0_#22794d] disabled:opacity-50"
              >
                {submittingCommunity
                  ? "投稿中…"
                  : currentUser !== null
                    ? "投稿到公共曲库"
                    : "登录并投稿到公共曲库"}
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
          {copiedJson ? "已复制 JSON ✓" : "复制 JSON"}
        </button>
        {sheetText.trim() !== "" && (
          <button
            type="button"
            onClick={() => applyEdit({ text: "", cursor: 0 })}
            className="ml-auto text-xs font-bold text-ink/45 transition hover:text-ink"
          >
            清空谱面
          </button>
        )}
      </div>

      <AuthDialog
        dialogRef={authDialogRef}
        description="登录后即可将当前写好的谱面投稿到公共曲库，并可在任意设备随时修订或下架（不会清空已填写内容）"
        onAuthenticated={(user) => {
          setCurrentUser(user);
        }}
      />

      <Dialog ref={receiptDialogRef}>
        <h3 className="text-xl font-black">
          {submittedReceipt?.mode === "update" ? "修订已提交审核" : "投稿已提交审核"}
        </h3>
        <p className="mt-2 text-sm font-semibold text-ink/65">
          「{submittedReceipt?.title}」已进入审核队列，通过后将展示在首页「玩家投稿曲库」。
          你可以随时在首页「我的投稿」查看状态、提交修订或下架。
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              receiptDialogRef.current?.close();
              router.push("/");
            }}
            className="rounded-full bg-peach px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_#e07f4a]"
          >
            回到首页查看「我的投稿」
          </button>
        </div>
      </Dialog>
    </main>
  );
}

/** 写谱速查说明：按当前 ASD / 123 模式动态展示例子，方便新手边看边写。 */
function NotationQuickGuide({ keyLabel }: { keyLabel: KeyLabel }) {
  const fmt = (raw: string) => convertSheetDisplay(raw, keyLabel);
  const items = [
    {
      name: "1 拍音符",
      code: fmt("A A J J"),
      desc: "用空格隔开的每一块占 1 拍，支持直接输入字母 A–L 或数字 1–7。",
    },
    {
      name: "延音 -",
      code: `${fmt("J -")}（2 拍） / ${fmt("J - - -")}（4 拍）`,
      desc: "接在音后面，每加一个 - 就把上一个音多按住 1 拍。",
    },
    {
      name: "休止 0",
      code: "0（停 1 拍） / 0 -（停 2 拍）",
      desc: "这一拍不发声留白；0 后面接 - 会延长休止。",
    },
    {
      name: "半拍分组 [ ]",
      code: `${fmt("[AS]")}（两个半拍） / ${fmt("D [-S]")}（附点 1.5+0.5 拍）`,
      desc: "方括号里的记号平分 1 拍（括号内不加空格）。点「[ ] 半拍分组」后直接连点音符，写完点「退出半拍 ]」即可。",
    },
    {
      name: "小节线 |",
      code: fmt("A A J J | K K J - |"),
      desc: "用来划分小节，常见 4/4 拍每小节写 4 拍，三拍子（3/4 拍）每小节写 3 拍。",
    },
  ];

  return (
    <div className="mb-3 rounded-2xl bg-white/85 p-3.5 ring-1 ring-[#f0d9c8]">
      <p className="mb-2.5 text-xs font-bold text-ink/65">
        核心规则：<strong className="font-black text-ink">空格隔开的每一块占 1 拍</strong>
        ，下面这些例子可以直接照着点按或手敲：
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
  bpm,
  keyLabel,
}: {
  sheet: ParsedSheet;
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
      sheet={sheet}
      slice={slice}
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
  slice,
  bpm,
  loop,
  onLoopChange,
  barRange,
  onSelectBar,
  onClearBarRange,
  keyLabel,
}: {
  sheet: ParsedSheet;
  slice: ReturnType<typeof sliceSheetByBars>;
  bpm: number;
  loop: boolean;
  onLoopChange: (loop: boolean) => void;
  barRange: BarRange | null;
  onSelectBar: (barIndex: number) => void;
  onClearBarRange: () => void;
  keyLabel: KeyLabel;
}) {
  const preview = usePreview(slice, bpm, loop);
  const hasNotes = slice.notes.length > 0;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        {preview.playing ? (
          <button type="button" onClick={preview.stop} className={SECONDARY_BUTTON}>
            ■ 停止试听
          </button>
        ) : (
          <button
            type="button"
            disabled={!hasNotes}
            onClick={preview.start}
            className={PRIMARY_BUTTON}
          >
            ▶ 试听当前谱面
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
          <span className="text-sm font-bold">循环试听</span>
        </label>
        {barRange !== null && (
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="rounded-full bg-peach/15 px-3 py-1 font-black text-[#d46f38]">
              试听区间：
              {barRange[0] === barRange[1]
                ? `第 ${barRange[0] + 1} 小节`
                : `第 ${barRange[0] + 1}–${barRange[1] + 1} 小节`}
            </span>
            <button
              type="button"
              onClick={onClearBarRange}
              className="rounded-full bg-white px-2.5 py-1 font-black text-ink/70 ring-1 ring-[#f0d9c8] hover:bg-cream"
            >
              全曲
            </button>
          </div>
        )}
      </div>
      <SheetView
        sheet={sheet}
        activeNoteIndex={preview.activeNoteIndex}
        keyLabel={keyLabel}
        compact={false}
        barRange={barRange}
        onSelectBar={onSelectBar}
      />
    </div>
  );
}
