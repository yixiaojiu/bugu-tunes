"use client";

import type { AuthUser, CreatorSongItem } from "@bugu-tunes/shared";
import type { TFunction } from "i18next";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/dialog";
import {
  deleteMySongRecord,
  fetchMySongs,
  takedownMySong,
  useCurrentUser,
} from "@/features/community/api";
import { removeSavedSong } from "@/features/library/saved-songs";
import { SongReportDetails } from "./song-report-details";

const contacts = [
  {
    name: "mine.github",
    href: "https://github.com/yixiaojiu/bugu-tunes/issues/new",
    icon: (
      <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-current">
        <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.53.1.72-.23.72-.51 0-.25-.01-.92-.01-1.8-2.92.63-3.54-1.41-3.54-1.41-.48-1.21-1.17-1.54-1.17-1.54-.95-.65.07-.64.07-.64 1.06.07 1.61 1.08 1.61 1.08.94 1.61 2.46 1.14 3.06.87.09-.68.37-1.14.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.03 10.03 0 0 1 5.26 0c2-1.36 2.88-1.08 2.88-1.08.57 1.45.21 2.51.1 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.71.97.71 1.95 0 1.41-.01 2.55-.01 2.89 0 .28.19.61.73.51A10.51 10.51 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5Z" />
      </svg>
    ),
  },
  {
    name: "mine.bili",
    href: "https://space.bilibili.com/412686493",
    icon: (
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        <rect x="3" y="6.5" width="18" height="14.5" rx="4" />
        <path d="m7.5 2.5 3.5 4m5.5-4-3.5 4M9 12v2.5m6-2.5v2.5" />
      </svg>
    ),
  },
  {
    name: "mine.rednote",
    href: "https://www.xiaohongshu.com/user/profile/64570d3d0000000010027733",
    icon: (
      <svg aria-hidden viewBox="0 0 32 32" className="size-5">
        <rect width="32" height="32" rx="8" fill="#ff2442" />
        <g
          fill="none"
          stroke="white"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6.1 11.8v7q0 1.4-1.5 1.4M3.5 14l-1 4.3M8.8 14l1 4.3" />
          <path d="m13.7 11.7-2 3h2.5l-2.6 3h2.7m-2.8 2.6 2.8-.6M16 12.8h4m-2 0v7m-2.6 0h5.2" />
          <path d="M22.6 13h4.1q1 0 1 1v2.1m-6 0h7q1 0 1 1v2q0 1-1 1h-1.4M24.6 11.6v8.9" />
        </g>
        <circle cx="29.7" cy="12.5" r="1" fill="white" />
      </svg>
    ),
  },
  {
    name: "mine.x",
    href: "https://x.com/yi_xiao_jiu",
    icon: (
      <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-current">
        <path
          fillRule="evenodd"
          d="M18.9 2H22l-7.6 8.7L23.3 22h-7l-5.5-7.1L4.5 22H1.4l8-9.1L.9 2h7.2l5 6.5L18.9 2ZM17.5 20h1.8L7.1 3.9H5.2Z"
        />
      </svg>
    ),
  },
] as const;

function getCreatorStatusBadge(
  item: CreatorSongItem,
  t: TFunction,
): {
  label: string;
  className: string;
} {
  if (item.deleted) {
    return { label: t("mine.removed"), className: "bg-ink/10 text-ink/55" };
  }
  if (item.song !== null && item.latest_submission?.status === "pending") {
    return { label: t("mine.revising"), className: "bg-peach/20 text-[#b85a26]" };
  }
  if (item.song !== null && item.latest_submission?.status === "rejected") {
    return { label: t("mine.revisionDenied"), className: "bg-[#ffe7ef] text-[#c0446b]" };
  }
  if (item.song !== null) {
    return { label: t("mine.published"), className: "bg-[#dff5e8] text-[#1f7a4c]" };
  }
  if (item.latest_submission?.status === "rejected") {
    if (item.latest_submission.review_note === "作者已撤回投稿") {
      return { label: t("mine.withdrawn"), className: "bg-ink/10 text-ink/55" };
    }
    if (item.latest_submission.action === "update") {
      return { label: t("mine.needsChanges"), className: "bg-[#ffe7ef] text-[#c0446b]" };
    }
    return { label: t("mine.denied"), className: "bg-[#ffe7ef] text-[#c0446b]" };
  }
  return { label: t("mine.pending"), className: "bg-[#fff2cc] text-[#9b6b00]" };
}

/** 只在用户主动打开「我的投稿」时读取投稿列表。 */
export function MySubmissions() {
  const { t } = useTranslation();
  const { user, loaded } = useCurrentUser();
  if (!loaded) return null;
  if (!user) {
    return (
      <p className="mt-6 rounded-3xl bg-white/60 p-8 text-center font-bold text-ink/70">
        {t("mine.intro")}
      </p>
    );
  }
  return <CreatorSongs key={user.id} user={user} />;
}

function CreatorSongs({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const [mySongs, setMySongs] = useState<CreatorSongItem[] | null>(null);
  const [mineError, setMineError] = useState<string | null>(null);
  const mineRequest = useRef(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedSongId, setCopiedSongId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<{
    songId: string;
    title: string;
    action: "unpublish" | "withdraw" | "delete";
  } | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const loadMine = useCallback(
    async (force = false) => {
      const request = ++mineRequest.current;
      setMySongs(null);
      setCopiedSongId(null);
      setMineError(null);
      try {
        const items = await fetchMySongs(user.id, { force });
        if (request === mineRequest.current) setMySongs(items);
      } catch (err) {
        if (request === mineRequest.current) setMineError((err as Error).message);
      }
    },
    [user.id],
  );

  useEffect(() => {
    void loadMine();
    return () => {
      mineRequest.current++;
    };
  }, [loadMine]);

  async function handleConfirmDelete() {
    if (pendingDelete === null) {
      return;
    }
    setBusyId(pendingDelete.songId);
    setActionError(null);
    try {
      if (pendingDelete.action === "delete") {
        await deleteMySongRecord(pendingDelete.songId);
      } else {
        const { unpublished } = await takedownMySong(pendingDelete.songId);
        if (unpublished) removeSavedSong(pendingDelete.songId);
      }
      deleteDialogRef.current?.close();
      setPendingDelete(null);
      await loadMine();
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-xl font-black wrap-anywhere">
              {t("mine.title", { user: user.username })}
            </h2>
            <p className="text-sm font-semibold text-ink/55">{t("mine.description")}</p>
          </div>
          <div className="flex items-center gap-3 text-sm font-bold">
            {mySongs !== null && (
              <button
                type="button"
                className="text-ink/55 hover:text-ink"
                onClick={() => void loadMine(true)}
              >
                {t("mine.refresh")}
              </button>
            )}
            <Link href="/create" className="text-[#d46f38] hover:brightness-90">
              {t("mine.new")}
            </Link>
          </div>
        </div>

        {mineError !== null ? (
          <p role="alert" className="p-4 text-sm font-bold text-[#c0446b]">
            {t("mine.failed")}
            {mineError}
            <button type="button" className="ml-3 underline" onClick={() => void loadMine()}>
              {t("common.retry")}
            </button>
          </p>
        ) : mySongs === null ? (
          <p className="p-4 text-sm text-ink/55">{t("mine.loading")}</p>
        ) : mySongs.length === 0 ? (
          <div className="rounded-3xl bg-white/60 px-5 py-6 text-center">
            <Image
              src="/yuno/write.webp"
              alt=""
              width={112}
              height={112}
              unoptimized
              className="mx-auto mb-3"
            />
            <p className="mx-auto max-w-md text-balance font-bold text-ink/70">{t("mine.empty")}</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {mySongs.map((item) => {
              const badge = getCreatorStatusBadge(item, t);
              const displayTitle =
                item.latest_submission?.payload.title ?? item.song?.title ?? item.song_id;
              const isPublished = item.song !== null;
              const action = isPublished
                ? "unpublish"
                : item.latest_submission?.status === "pending"
                  ? "withdraw"
                  : "delete";
              const reviewNote = item.latest_submission?.review_note ?? null;

              return (
                <div
                  key={item.song_id}
                  className="rounded-[1.75rem] bg-white/75 p-4 ring-1 ring-white"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {isPublished ? (
                      <Link
                        href={`/song?id=${item.song_id}`}
                        prefetch={false}
                        className="text-lg font-black underline decoration-peach/50 underline-offset-2 hover:text-[#d46f38]"
                      >
                        {displayTitle}
                      </Link>
                    ) : (
                      <span className="text-lg font-black">{displayTitle}</span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-black ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  {item.latest_submission?.status === "pending" ? (
                    <button
                      type="button"
                      title={t("mine.copyLabel")}
                      aria-label={t("mine.copyAria", { title: displayTitle, id: item.song_id })}
                      className="mt-1 flex items-center gap-1.5 font-mono text-xs text-ink/60 hover:text-ink"
                      onClick={async () => {
                        await navigator.clipboard.writeText(
                          t("mine.copyText", { title: displayTitle, id: item.song_id }),
                        );
                        setCopiedSongId(item.song_id);
                      }}
                    >
                      ID: {item.song_id}
                      <span className="font-sans" aria-live="polite">
                        {copiedSongId === item.song_id ? t("mine.copied") : t("mine.copy")}
                      </span>
                    </button>
                  ) : (
                    <p className="mt-1 font-mono text-xs text-ink/45">ID: {item.song_id}</p>
                  )}

                  {item.reports.length > 0 && (
                    <section className="mt-3">
                      <h3 className="text-xs font-black text-ink/65">{t("report.heading")}</h3>
                      {item.reports.map((report) => (
                        <div key={report.last_id}>
                          {report.version !== item.song?.updated_at && (
                            <span className="mt-2 inline-block text-xs text-ink/60">
                              {t("report.history")}
                            </span>
                          )}
                          <SongReportDetails report={report} author />
                        </div>
                      ))}
                    </section>
                  )}

                  {reviewNote !== null && reviewNote !== "作者已撤回投稿" && (
                    <p className="mt-2 rounded-xl bg-cream/80 px-3 py-1.5 text-xs font-bold text-ink/70">
                      {t("mine.reviewNote")}
                      {reviewNote}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {!item.deleted && (
                      <Link
                        href={`/create?communityId=${item.song_id}`}
                        prefetch={false}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-ink/80 ring-1 ring-[#e8d2c3] transition hover:bg-cream"
                      >
                        ✎ {isPublished ? t("mine.revise") : t("mine.edit")}
                      </Link>
                    )}
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => {
                        setActionError(null);
                        setPendingDelete({
                          songId: item.song_id,
                          title: displayTitle,
                          action,
                        });
                        deleteDialogRef.current?.showModal();
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-[#c0446b] ring-1 ring-[#f2c4d4] transition hover:bg-[#ffe7ef] disabled:opacity-50"
                    >
                      {t(`mine.${action}`)}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {mySongs?.some((item) => item.latest_submission?.status === "pending") && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 min-[360px]:gap-2.5">
            <span className="mr-1 text-sm font-bold text-ink/75">{t("mine.remind")}</span>
            {contacts.map(({ name, href, icon }) => (
              <a
                key={href}
                href={href}
                aria-label={t(name)}
                title={t(name)}
                target="_blank"
                rel="noopener noreferrer"
                className="grid h-9 w-11 place-items-center rounded-full bg-white/65 text-[#29252e] ring-1 ring-white/80 transition hover:-translate-y-0.5 hover:bg-white active:translate-y-0 sm:h-8 sm:w-10"
              >
                {icon}
              </a>
            ))}
          </div>
        )}
      </section>

      <Dialog ref={deleteDialogRef}>
        <h3 className="text-lg font-black">
          {pendingDelete?.action === "delete"
            ? t("mine.confirmDelete")
            : pendingDelete?.action === "unpublish"
              ? t("mine.confirmUnpublish")
              : t("mine.confirmWithdraw")}
        </h3>
        <p className="mt-2 text-sm font-semibold text-ink/65">
          「{pendingDelete?.title}」
          <br />
          {pendingDelete?.action === "delete"
            ? t("mine.deleteWarning")
            : pendingDelete?.action === "unpublish"
              ? t("mine.warning")
              : t("mine.cancelReview")}
        </p>
        {actionError !== null && (
          <p role="alert" className="mt-2 text-sm font-bold text-[#c0446b]">
            {actionError}
          </p>
        )}
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => deleteDialogRef.current?.close()}
            className="rounded-full bg-white px-4 py-2 text-xs font-black text-ink/70 ring-1 ring-[#e8d2c3]"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void handleConfirmDelete()}
            className="rounded-full bg-[#e0527b] px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_#b83a5f] disabled:opacity-50"
          >
            {busyId !== null
              ? t("common.busy")
              : pendingDelete && t(`mine.${pendingDelete.action}`)}
          </button>
        </div>
      </Dialog>
    </>
  );
}
