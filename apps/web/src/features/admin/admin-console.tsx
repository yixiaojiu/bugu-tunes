"use client";

import type {
  AdminSubmissionItem,
  InstrumentId,
  SongReportGroup,
  SubmissionStatus,
} from "@bugu-tunes/shared";
import {
  DEFAULT_INSTRUMENT,
  isHttpUrl,
  parseSheet,
  resolveInstrument,
  sliceSheetByBars,
} from "@bugu-tunes/shared";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/dialog";
import {
  adminBatchApproveSubmissions,
  adminListReports,
  adminListSubmissions,
  adminRequestChanges,
  adminReviewSubmission,
  isCommunityApiEnabled,
  loginAccount,
  logoutAccount,
  TURNSTILE_SITE_KEY,
  useCurrentUser,
} from "@/features/community/api";
import { SongReportDetails } from "@/features/community/song-report-details";
import { TurnstileWidget } from "@/features/community/turnstile-widget";
import { TilePlayer } from "@/features/music-tiles/tile-player";
import { useInstrumentSamples } from "@/features/sheet/audio";
import { SampleNotice } from "@/features/sheet/key-pad";
import { SheetView } from "@/features/sheet/sheet-view";
import { usePreview } from "@/features/sheet/use-preview";
import { AdminAnalyticsPanel } from "./admin-analytics-panel";

export function AdminConsole() {
  const { t } = useTranslation();
  const pageTitle = <title>{`${t("admin.title")} · ${t("site.name")}`}</title>;
  const FILTER_TABS: { value: SubmissionStatus | "all"; label: string }[] = [
    { value: "pending", label: t("mine.pending") },
    { value: "approved", label: t("admin.approved") },
    { value: "rejected", label: t("admin.rejected") },
    { value: "all", label: t("common.all") },
  ];
  const apiEnabled = isCommunityApiEnabled();

  const { user, loaded: authLoaded, error: authError } = useCurrentUser(apiEnabled, "server");
  const [usernameInput, setUsernameInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [loginBusy, setLoginBusy] = useState(false);

  const [statusFilter, setStatusFilter] = useState<SubmissionStatus | "all">("pending");
  const [songId, setSongId] = useState("");
  const [search, setSearch] = useState("");
  const [showReports, setShowReports] = useState(false);
  const [reports, setReports] = useState<SongReportGroup[]>([]);
  const [reportError, setReportError] = useState("");
  const [reportsLoading, setReportsLoading] = useState(false);
  useEffect(() => {
    setShowReports(window.location.hash === "#reports");
    const id = new URLSearchParams(window.location.search).get("song_id")?.trim();
    if (id) {
      setSongId(id);
      setSearch(id);
      setStatusFilter("all");
    }
  }, []);
  const [submissions, setSubmissions] = useState<AdminSubmissionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const confirmBatchRef = useRef<HTMLDialogElement>(null);

  const listRequest = useRef(0);
  const loadList = useCallback(
    async (status: SubmissionStatus | "all") => {
      const request = ++listRequest.current;
      setLoading(true);
      setError(null);
      try {
        const items = await adminListSubmissions(status, songId);
        if (request === listRequest.current) setSubmissions(items);
      } catch (err) {
        if (request === listRequest.current) {
          setSubmissions([]);
          setError((err as Error).message);
        }
      } finally {
        if (request === listRequest.current) setLoading(false);
      }
    },
    [songId],
  );

  const adminId = user?.role === "admin" ? user.id : null;
  const reportRequest = useRef(0);
  const loadReports = useCallback(async () => {
    const request = ++reportRequest.current;
    setReportsLoading(true);
    setReportError("");
    try {
      const rows = await adminListReports(songId);
      if (request === reportRequest.current) setReports(rows);
    } catch (err) {
      if (request === reportRequest.current) setReportError((err as Error).message);
    } finally {
      if (request === reportRequest.current) setReportsLoading(false);
    }
  }, [songId]);

  useEffect(() => {
    if (showReports && adminId) void loadReports();
    else setReports([]);
    return () => { reportRequest.current++; };
  }, [showReports, adminId, loadReports]);

  useEffect(() => {
    if (adminId !== null) {
      void loadList(statusFilter);
    } else {
      setSubmissions([]);
      setNoteById({});
    }
    return () => {
      listRequest.current++;
    };
  }, [adminId, statusFilter, loadList]);

  if (!apiEnabled) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 text-center">
        {pageTitle}
        <h1 className="text-2xl font-black">{t("admin.offline")}</h1>
        <p className="mt-2 text-sm font-semibold text-ink/60">
          {t("admin.set")}{" "}
          <code className="rounded bg-white px-1.5 py-0.5">NEXT_PUBLIC_API_BASE_URL</code>
          {t("admin.first")}
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-full bg-white px-4 py-2 text-sm font-bold text-ink/70 ring-1 ring-white"
        >
          {t("admin.home")}
        </Link>
      </main>
    );
  }

  if (!authLoaded) {
    return pageTitle;
  }

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (TURNSTILE_SITE_KEY !== "" && !turnstileToken) {
      setError(t("admin.verify"));
      return;
    }
    setLoginBusy(true);
    try {
      await loginAccount({
        username: usernameInput,
        password: passwordInput,
        turnstile_token: turnstileToken,
      });
      setPasswordInput("");
      setTurnstileToken(undefined);
      setTurnstileResetKey((prev) => prev + 1);
    } catch (err) {
      setError((err as Error).message);
      setTurnstileToken(undefined);
      setTurnstileResetKey((prev) => prev + 1);
    } finally {
      setLoginBusy(false);
    }
  }

  if (user === null) {
    return (
      <main className="mx-auto max-w-md px-4 py-12">
        {pageTitle}
        <div className="rounded-[2rem] bg-white/75 p-6 ring-1 ring-white">
          <h1 className="text-2xl font-black">{t("admin.loginTitle")}</h1>
          <p className="mt-1 text-xs font-semibold text-ink/60">{t("admin.loginHint")}</p>
          <form onSubmit={(event) => void handleLogin(event)} className="mt-4 space-y-3">
            <input
              type="text"
              autoComplete="username"
              value={usernameInput}
              onChange={(event) => setUsernameInput(event.target.value)}
              placeholder={t("admin.user")}
              className="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
            />
            <input
              type="password"
              autoComplete="current-password"
              value={passwordInput}
              onChange={(event) => setPasswordInput(event.target.value)}
              placeholder={t("admin.password")}
              className="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
            />
            <TurnstileWidget key={turnstileResetKey} onTokenChange={setTurnstileToken} />
            {(error || authError) && (
              <p className="text-xs font-bold text-[#c0446b]">{error || authError}</p>
            )}
            <button
              type="submit"
              disabled={loginBusy || usernameInput.trim() === "" || passwordInput === ""}
              className="w-full rounded-full bg-peach py-2.5 text-sm font-black text-white shadow-[0_4px_0_#e07f4a] disabled:opacity-50"
            >
              {loginBusy ? t("admin.busy") : t("admin.login")}
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (user.role !== "admin") {
    return (
      <main className="mx-auto max-w-md px-4 py-12 text-center">
        {pageTitle}
        <div className="rounded-[2rem] bg-white/75 p-6 ring-1 ring-white">
          <h1 className="text-2xl font-black">{t("admin.denied")}</h1>
          <p className="mt-2 text-sm font-semibold text-ink/65">
            {t("admin.restricted", { name: user.username })}
          </p>
          {error && <p className="text-sm text-[#c0446b]">{error}</p>}
          <div className="mt-5 flex justify-center gap-2">
            <Link
              href="/"
              className="rounded-full bg-white px-4 py-2 text-xs font-black text-ink/75 ring-1 ring-[#e8d2c3]"
            >
              {t("site.goBack")}
            </Link>
            <button
              type="button"
              onClick={() => void logoutAccount().catch((err) => setError(err.message))}
              className="rounded-full bg-peach px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_#e07f4a]"
            >
              {t("admin.switch")}
            </button>
          </div>
        </div>
      </main>
    );
  }

  async function handleReview(submissionId: string, decision: "approve" | "reject") {
    setBusyId(submissionId);
    setError(null);
    try {
      const { submission, song } = await adminReviewSubmission(submissionId, {
        decision,
        review_note: noteById[submissionId]?.trim() || undefined,
      });
      if (statusFilter === "pending") {
        // 列表已满时才需要从服务端补齐下一条待审记录。
        if (submissions.length === 100) await loadList(statusFilter);
        else setSubmissions((items) => items.filter((item) => item.id !== submissionId));
      } else {
        setSubmissions((items) =>
          items.map((item) => {
            if (item.id === submissionId) return { ...item, ...submission, current_song: song };
            return item.song_id === submission.song_id ? { ...item, current_song: song } : item;
          }),
        );
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleTakedown(item: AdminSubmissionItem, note: string) {
    if (!item.current_song) return;
    setBusyId(item.song_id);
    setError(null);
    setBatchNotice(null);
    try {
      await adminRequestChanges(item.song_id, {
        updated_at: item.current_song.updated_at,
        review_note: note,
      });
      await loadList(statusFilter);
      setBatchNotice(t("admin.returned", { title: item.current_song.title }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleApproveAll() {
    const ids = pendingItems.map((item) => item.id);
    if (ids.length === 0) return;
    confirmBatchRef.current?.close();
    setBatchBusy(true);
    setError(null);
    setBatchNotice(null);
    try {
      const { approved_ids, skipped_ids } = await adminBatchApproveSubmissions(ids);
      setNoteById((prev) => {
        const next = { ...prev };
        for (const id of approved_ids) {
          delete next[id];
        }
        return next;
      });
      await loadList(statusFilter);
      setBatchNotice(
        skipped_ids.length > 0
          ? t("admin.approveAllPartial", {
              approved: approved_ids.length,
              skipped: skipped_ids.length,
            })
          : t("admin.approveAllDone", { count: approved_ids.length }),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBatchBusy(false);
    }
  }

  const pendingItems =
    statusFilter === "pending"
      ? submissions.filter((item) => item.status === "pending" && !needsCorrectionReview(item))
      : [];
  const actionDisabled = busyId !== null || batchBusy;

  function filterById(id: string, status: SubmissionStatus | "all") {
    setBatchNotice(null);
    setSearch(id);
    setSongId(id);
    setStatusFilter(status);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("song_id", id);
    else url.searchParams.delete("song_id");
    window.history.replaceState(null, "", url);
    if (id === songId && status === statusFilter) void loadList(status);
  }

  return (
    <main className="mx-auto max-w-4xl px-4 pb-12">
      {pageTitle}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1 rounded-full bg-white/60 px-3 py-1.5 text-sm font-bold text-ink/70 ring-1 ring-white hover:bg-white"
        >
          {t("site.goBack")}
        </Link>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/75 px-3 py-1.5 text-xs font-black text-ink ring-1 ring-white">
            {t("admin.admin")}
            {user.username}
          </span>
          <button
            type="button"
            disabled={loading || actionDisabled}
            onClick={() => {
              setBatchNotice(null);
              if (showReports) void loadReports();
              void loadList(statusFilter);
            }}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-ink/75 ring-1 ring-[#e8d2c3] hover:bg-cream"
          >
            {t("admin.refresh")}
          </button>
          <button
            type="button"
            onClick={() => void logoutAccount().catch((err) => setError(err.message))}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-ink/55 ring-1 ring-[#e8d2c3] hover:text-ink"
          >
            {t("account.logout")}
          </button>
        </div>
      </div>

      <header className="mb-5">
        <h1 className="text-3xl font-black">{t("admin.title")}</h1>
        <p className="mt-1 text-sm font-semibold text-ink/55">{t("admin.intro")}</p>
      </header>

      <section id="reports" className="mb-4 rounded-3xl bg-white/70 p-4 ring-1 ring-white">
        <button
          type="button"
          aria-expanded={showReports}
          className="flex w-full items-center justify-between text-left font-black"
          onClick={() => setShowReports(!showReports)}
        >
          <span>
            {t("report.heading")}
            {songId && ` · ${songId}`}
          </span>
          <span aria-hidden="true">{showReports ? "−" : "+"}</span>
        </button>
        {showReports &&
          (reportsLoading ? (
            <p className="mt-3 text-sm">{t("mine.loading")}</p>
          ) : reportError ? (
            <p role="alert" className="mt-3 text-[#c0446b]">
              {reportError}
            </p>
          ) : reports.length === 0 ? (
            <p className="mt-3 text-sm text-ink/65">{t("report.empty")}</p>
          ) : (
            <div className="mt-3 max-h-[60vh] space-y-3 overflow-auto p-1">
              {reports.map((report) => (
                <article
                  key={`${report.last_id}-${report.status}`}
                  className="rounded-2xl bg-white p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/song?id=${encodeURIComponent(report.song_id)}`}
                      prefetch={false}
                      className="font-black underline decoration-peach"
                    >
                      {report.title} · {report.song_id}
                    </Link>
                    {report.status !== "forwarded" && (
                      <button
                        type="button"
                        className="text-xs font-bold text-[#b15122]"
                        onClick={() => filterById(report.song_id, "all")}
                      >
                        {t("admin.title")} →
                      </button>
                    )}
                  </div>
                  <SongReportDetails report={report} />
                </article>
              ))}
            </div>
          ))}
      </section>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            disabled={actionDisabled}
            onClick={() => filterById("", tab.value)}
            className={`rounded-full px-4 py-1.5 text-sm font-black transition ${
              statusFilter === tab.value
                ? "bg-peach text-white shadow-[0_3px_0_#e07f4a]"
                : "bg-white/70 text-ink/65 hover:bg-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
        <form
          className="flex items-center gap-2 rounded-full bg-white/70 py-1 pl-4 pr-1 text-sm font-bold ring-1 ring-white"
          onSubmit={(event) => {
            event.preventDefault();
            filterById(search.trim(), "all");
          }}
        >
          <input
            type="search"
            className="w-32 bg-transparent outline-none"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("admin.searchId")}
            aria-label={t("admin.searchId")}
          />
          <button
            type="submit"
            disabled={actionDisabled}
            className="rounded-full bg-ink px-3 py-1 text-white"
          >
            {t("admin.search")}
          </button>
        </form>
        {statusFilter === "pending" && pendingItems.length > 0 && (
          <button
            type="button"
            disabled={loading || actionDisabled}
            onClick={() => confirmBatchRef.current?.showModal()}
            className="ml-auto rounded-full bg-[#38a169] px-4 py-1.5 text-sm font-black text-white shadow-[0_3px_0_#27794d] transition hover:brightness-105 disabled:opacity-50"
          >
            {batchBusy
              ? t("admin.approveAllBusy")
              : t("admin.approveAll", { count: pendingItems.length })}
          </button>
        )}
      </div>

      {batchNotice !== null && (
        <p className="mb-4 rounded-2xl bg-[#e6f7ee] px-4 py-2.5 text-sm font-bold text-[#27794d]">
          {batchNotice}
        </p>
      )}

      {error !== null && (
        <p className="mb-4 rounded-2xl bg-[#ffe7ef] px-4 py-2.5 text-sm font-bold text-[#c0446b]">
          {error}
        </p>
      )}

      {error !== null && submissions.length === 0 ? null : loading ? (
        <p className="py-12 text-center text-sm font-bold text-ink/50">{t("admin.loading")}</p>
      ) : submissions.length === 0 ? (
        <div className="rounded-[2rem] bg-white/65 p-10 text-center ring-1 ring-white">
          <p className="font-bold text-ink/55">{t("admin.empty")}</p>
        </div>
      ) : (
        <div className="space-y-5">
          {submissions.map((item) => (
            <AdminSubmissionCard
              key={item.id}
              item={item}
              note={noteById[item.id] ?? ""}
              onNoteChange={(value) => setNoteById((prev) => ({ ...prev, [item.id]: value }))}
              busy={batchBusy || busyId === item.id || busyId === item.song_id}
              onApprove={() => void handleReview(item.id, "approve")}
              onReject={() => void handleReview(item.id, "reject")}
              onTakedown={
                item.status === "approved" &&
                submissions.find(
                  (row) => row.song_id === item.song_id && row.status === "approved",
                ) === item
                  ? (reason) => void handleTakedown(item, reason)
                  : undefined
              }
            />
          ))}
        </div>
      )}

      <Dialog ref={confirmBatchRef}>
        <h2 className="text-lg font-black">{t("admin.approveAllConfirmTitle")}</h2>
        <p className="mt-2 text-sm font-semibold text-ink/70">
          {t("admin.approveAllConfirmBody", { count: pendingItems.length })}
        </p>
        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => confirmBatchRef.current?.close()}
            className="rounded-full bg-white px-4 py-2 text-xs font-black text-ink/70 ring-1 ring-[#e8d2c3] hover:bg-cream"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            disabled={batchBusy}
            onClick={() => void handleApproveAll()}
            className="rounded-full bg-[#38a169] px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_#27794d] transition hover:brightness-105 disabled:opacity-50"
          >
            {t("admin.approveAllConfirmAction", { count: pendingItems.length })}
          </button>
        </div>
      </Dialog>

      <AdminAnalyticsPanel />
    </main>
  );
}

function needsCorrectionReview(item: AdminSubmissionItem) {
  return item.status === "pending" && item.action === "update" && item.current_song === null;
}

function AdminSubmissionCard({
  item,
  note,
  onNoteChange,
  busy,
  onApprove,
  onReject,
  onTakedown,
}: {
  item: AdminSubmissionItem;
  note: string;
  onNoteChange: (value: string) => void;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onTakedown?: (reason: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const changeDialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const parsedSheet = useMemo(() => {
    try {
      return parseSheet(item.payload.sheet, item.payload.instrument);
    } catch {
      return null;
    }
  }, [item.payload.sheet, item.payload.instrument]);

  return (
    <article className="rounded-[2rem] bg-white/75 p-5 ring-1 ring-white">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                item.action === "update"
                  ? "bg-[#e6f3ff] text-[#2468a2]"
                  : "bg-[#ffe7ef] text-[#c0446b]"
              }`}
            >
              {item.action === "update" ? t("admin.revision") : t("admin.new")}
            </span>
            <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-black text-ink/70">
              {item.status === "pending"
                ? t("mine.pending")
                : item.status === "approved"
                  ? t("admin.approved")
                  : t("admin.rejected")}
            </span>
            <h2 className="text-xl font-black">{item.payload.title}</h2>
            {needsCorrectionReview(item) && (
              <span className="rounded-full bg-[#ffe7ef] px-3 py-1 text-xs font-black text-[#ac345a]">
                {t("admin.correction")}
              </span>
            )}
          </div>
          {item.payload.subtitle && (
            <p className="mt-0.5 text-sm font-semibold text-ink/60">{item.payload.subtitle}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold text-ink/55">
            <span>
              {t("admin.creator")}
              {item.owner_username}
            </span>
            <span>·</span>
            <span>
              {t("admin.id")} {item.song_id}
            </span>
            <span>·</span>
            <span>{item.payload.bpm} BPM</span>
            {item.payload.difficulty && (
              <>
                <span>·</span>
                <span>{t("sheet.level", { level: item.payload.difficulty })}</span>
              </>
            )}
            {item.payload.author && (
              <>
                <span>·</span>
                <span>
                  {t("admin.credit")}
                  {item.payload.author_url && isHttpUrl(item.payload.author_url) ? (
                    <a
                      href={item.payload.author_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      {item.payload.author} ↗
                    </a>
                  ) : (
                    item.payload.author
                  )}
                </span>
              </>
            )}
            <span>·</span>
            <span>
              {t("admin.time")}
              {new Date(item.created_at).toLocaleString(i18n.language)}
            </span>
          </div>
          {item.payload.tags && item.payload.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {item.payload.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-cream px-2 py-0.5 text-xs font-bold text-ink/70"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
          {item.payload.notes && (
            <p className="mt-2 rounded-xl bg-cream/80 px-3 py-1.5 text-xs font-semibold text-ink/70">
              {t("admin.notes")}
              {item.payload.notes}
            </p>
          )}
        </div>
      </div>

      {item.action === "update" && item.current_song !== null && (
        <div className="mt-3 rounded-2xl bg-[#e6f3ff]/70 p-3 text-xs font-semibold text-ink/75">
          <div className="font-black text-[#2468a2]">{t("admin.compare")}</div>
          <div className="mt-1">
            {t("admin.previous")}
            {item.current_song.title}（{item.current_song.bpm} BPM）
            {item.current_song.sheet !== item.payload.sheet
              ? t("admin.changed")
              : t("admin.unchanged")}
          </div>
        </div>
      )}

      {parsedSheet !== null && (
        <div className="mt-3 rounded-2xl bg-cream/70 p-3">
          {item.payload.instrument === "music_tiles" ? (
            <TilePlayer
              key={item.id}
              sheet={parsedSheet}
              bpm={item.payload.bpm}
              title={item.payload.title}
              codes={item.payload.blueprint_codes}
            />
          ) : (
            <AdminSheetAudition
              key={`${item.id}:${item.payload.instrument ?? DEFAULT_INSTRUMENT}:${item.payload.bpm}:${item.payload.sheet}`}
              sheet={parsedSheet}
              bpm={item.payload.bpm}
              instrument={resolveInstrument(item.payload.instrument)}
            />
          )}
        </div>
      )}

      {item.review_note && item.status !== "pending" && (
        <p className="mt-3 text-xs font-bold text-ink/60">
          {t("mine.reviewNote")}
          {item.review_note}
        </p>
      )}

      {item.status === "pending" && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="text"
            value={note}
            onChange={(event) => onNoteChange(event.target.value)}
            placeholder={t("admin.notePlaceholder")}
            className="flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs font-semibold text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
          />
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onApprove}
              className="rounded-full bg-[#2f9e66] px-4 py-2 text-xs font-black text-white shadow-[0_3px_0_#22794d] disabled:opacity-50"
            >
              {busy ? t("common.busy") : t("admin.approve")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onReject}
              className="rounded-full bg-[#e0527b] px-4 py-2 text-xs font-black text-white shadow-[0_3px_0_#b83a5f] disabled:opacity-50"
            >
              {t("admin.reject")}
            </button>
          </div>
        </div>
      )}

      {item.current_song !== null && onTakedown && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
          <Link
            href={`/song?id=${encodeURIComponent(item.song_id)}`}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold text-ink/70 underline underline-offset-4"
          >
            {t("admin.viewLive")} ↗
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={() => changeDialog.current?.showModal()}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-[#c0446b] ring-1 ring-[#f2c4d4] hover:bg-[#ffe7ef] disabled:opacity-50"
          >
            {t("admin.remove")}
          </button>
          <Dialog ref={changeDialog}>
            <h2 className="text-lg font-black wrap-anywhere">
              {t("admin.confirmRemove", { title: item.current_song.title })}
            </h2>
            <p className="my-3 text-sm font-semibold text-ink/70">{t("admin.changeHint")}</p>
            <textarea
              rows={3}
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-label={t("admin.reason")}
              placeholder={t("admin.reason")}
              className="w-full resize-none rounded-2xl bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-peach"
            />
            <div className="mt-4 flex justify-center gap-3 text-sm font-black">
              <button
                type="button"
                className="rounded-full bg-white px-5 py-2.5"
                onClick={() => changeDialog.current?.close()}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="rounded-full bg-[#c0446b] px-5 py-2.5 text-white disabled:opacity-40"
                disabled={busy || !reason.trim()}
                onClick={() => {
                  changeDialog.current?.close();
                  onTakedown(reason.trim());
                }}
              >
                {t("admin.remove")}
              </button>
            </div>
          </Dialog>
        </div>
      )}
    </article>
  );
}

function AdminSheetAudition({
  sheet,
  bpm,
  instrument,
}: {
  sheet: ReturnType<typeof parseSheet>;
  bpm: number;
  instrument: InstrumentId;
}) {
  const { t } = useTranslation();
  const slice = useMemo(() => sliceSheetByBars(sheet, null), [sheet]);
  const preview = usePreview(slice, bpm, false, instrument);
  const samplesReady = useInstrumentSamples(instrument) === "ready";

  return (
    <div>
      <SampleNotice instrument={instrument} />
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!samplesReady}
          onClick={preview.playing ? preview.stop : preview.start}
          className="rounded-full bg-peach px-4 py-1.5 text-xs font-black text-white shadow-[0_2px_0_#e07f4a] disabled:opacity-50"
        >
          {preview.playing ? t("player.stopPreview") : t("admin.play")}
        </button>
        <span className="text-xs font-bold text-ink/50">
          {t(`${instrument}.name`)} · {t("sheet.barCount", { count: sheet.bars.length })} ·{" "}
          {t("sheet.noteCount", { count: sheet.notes.length })}
        </span>
      </div>
      <SheetView
        sheet={sheet}
        instrument={instrument}
        keyLabel="keyboard"
        compact
        activeNoteIndex={preview.activeNoteIndex}
      />
    </div>
  );
}
