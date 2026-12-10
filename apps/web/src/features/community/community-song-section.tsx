"use client";

import type { CommunitySong, OwnerSongStatus } from "@bugu-tunes/shared";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";
import {
  fetchCommunitySongs,
  fetchOwnerSongStatus,
  isCommunityApiEnabled,
  lookupOwnerSongs,
  takedownCommunitySong,
} from "@/features/community/api";
import {
  formatRecoveryText,
  loadOwnerCredentials,
  parseRecoveryText,
  removeOwnerCredential,
  type StoredSubmissionCredential,
  saveOwnerCredential,
} from "@/features/community/owner-store";
import { SongCard } from "@/features/sheet/song-card";

const BUILTIN_IDS_PLACEHOLDER = new Set<string>();

function getOwnerStatusBadge(status: OwnerSongStatus): {
  label: string;
  className: string;
} {
  if (status.deleted) {
    return { label: "已下架", className: "bg-ink/10 text-ink/55" };
  }
  if (status.song !== null && status.latest_submission?.status === "pending") {
    return { label: "已上架 · 修订审核中", className: "bg-peach/20 text-[#b85a26]" };
  }
  if (status.song !== null && status.latest_submission?.status === "rejected") {
    return { label: "已上架 · 上次修订未通过", className: "bg-[#ffe7ef] text-[#c0446b]" };
  }
  if (status.song !== null) {
    return { label: "已上架", className: "bg-[#dff5e8] text-[#1f7a4c]" };
  }
  if (status.latest_submission?.status === "rejected") {
    return { label: "审核未通过", className: "bg-[#ffe7ef] text-[#c0446b]" };
  }
  return { label: "待审核", className: "bg-[#fff2cc] text-[#9b6b00]" };
}

/**
 * 首页社区曲库与「我的投稿」管理分区：
 * - 未配置 NEXT_PUBLIC_API_BASE_URL 时静默不渲染，完全不影响纯静态站。
 * - 公开曲库走 /api/v1/songs（CDN 缓存）；我的投稿仅在本机存有口令时发 1 次批量查询。
 */
export function CommunitySongSection({ builtinSongIds }: { builtinSongIds: string[] }) {
  const apiEnabled = isCommunityApiEnabled();
  const builtinSet = useMemo(() => new Set(builtinSongIds), [builtinSongIds]);

  const [communitySongs, setCommunitySongs] = useState<CommunitySong[]>([]);
  const [loadedPublic, setLoadedPublic] = useState(false);

  const [credentials, setCredentials] = useState<StoredSubmissionCredential[]>([]);
  const [ownerStatuses, setOwnerStatuses] = useState<Record<string, OwnerSongStatus>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [recoverInput, setRecoverInput] = useState("");
  const [recoverError, setRecoverError] = useState<string | null>(null);
  const [recoverBusy, setRecoverBusy] = useState(false);
  const recoverDialogRef = useRef<HTMLDialogElement>(null);

  const [pendingDelete, setPendingDelete] = useState<{
    songId: string;
    title: string;
    isPublished: boolean;
  } | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const refreshAll = useCallback(async () => {
    if (!apiEnabled) {
      return;
    }
    const stored = loadOwnerCredentials();
    setCredentials(stored);

    const [publicResult, ownerResult] = await Promise.allSettled([
      fetchCommunitySongs(),
      lookupOwnerSongs(stored),
    ]);

    if (publicResult.status === "fulfilled") {
      setCommunitySongs(publicResult.value.filter((song) => !builtinSet.has(song.id)));
    }
    setLoadedPublic(true);

    if (ownerResult.status === "fulfilled") {
      const map: Record<string, OwnerSongStatus> = {};
      for (const item of ownerResult.value) {
        map[item.song_id] = item;
      }
      setOwnerStatuses(map);
    }
  }, [apiEnabled, builtinSet]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  if (!apiEnabled) {
    return null;
  }

  async function handleRecoverSubmit() {
    setRecoverError(null);
    const parsed = parseRecoveryText(recoverInput);
    if (parsed === null) {
      setRecoverError("格式应为「谱面ID:编辑口令」，例如 a1b2c3d4:bg_...");
      return;
    }

    setRecoverBusy(true);
    try {
      const status = await fetchOwnerSongStatus(parsed.song_id, parsed.edit_token);
      const title = status.song?.title ?? status.latest_submission?.payload.title ?? parsed.song_id;
      const updated = saveOwnerCredential({
        song_id: parsed.song_id,
        edit_token: parsed.edit_token,
        title,
      });
      setCredentials(updated);
      setOwnerStatuses((previous) => ({ ...previous, [parsed.song_id]: status }));
      setRecoverInput("");
      recoverDialogRef.current?.close();
    } catch (error) {
      setRecoverError((error as Error).message);
    } finally {
      setRecoverBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (pendingDelete === null) {
      return;
    }
    const cred = credentials.find((item) => item.song_id === pendingDelete.songId);
    if (cred === undefined) {
      return;
    }
    setBusyId(pendingDelete.songId);
    setActionError(null);
    try {
      await takedownCommunitySong(cred.song_id, cred.edit_token);
      deleteDialogRef.current?.close();
      setPendingDelete(null);
      await refreshAll();
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyToken(cred: StoredSubmissionCredential) {
    try {
      await navigator.clipboard.writeText(formatRecoveryText(cred.song_id, cred.edit_token));
      setCopiedId(cred.song_id);
      setTimeout(() => {
        setCopiedId((current) => (current === cred.song_id ? null : current));
      }, 2000);
    } catch {
      setActionError("复制失败，请检查浏览器剪贴板权限");
    }
  }

  const visibleCommunitySongs =
    builtinSet === BUILTIN_IDS_PLACEHOLDER ? communitySongs : communitySongs;

  return (
    <>
      {loadedPublic && (
        <section className="mt-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-xl font-black">玩家投稿曲库</h2>
              <p className="text-sm font-semibold text-ink/55">
                由《星布谷地》玩家创作并审核收录的竖笛谱面
              </p>
            </div>
            <div className="flex items-center gap-3 text-sm font-bold">
              <button
                type="button"
                onClick={() => {
                  setRecoverError(null);
                  recoverDialogRef.current?.showModal();
                }}
                className="text-ink/55 transition hover:text-ink"
              >
                找回我的投稿
              </button>
              <Link href="/create" className="text-[#d46f38] transition hover:brightness-90">
                + 投稿谱面 →
              </Link>
            </div>
          </div>

          {visibleCommunitySongs.length === 0 ? (
            <div className="rounded-[1.75rem] bg-white/55 p-6 text-center ring-1 ring-white">
              <p className="font-bold text-ink/65">
                还没有玩家投稿的公开曲谱，来当第一个创作者吧！
              </p>
              <Link
                href="/create"
                className="mt-3 inline-block rounded-full bg-peach px-5 py-2 text-sm font-black text-white shadow-[0_3px_0_#e07f4a] transition hover:brightness-105"
              >
                去写一首并投稿 →
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleCommunitySongs.map((song, index) => (
                <SongCard key={song.id} song={song} index={index + 2} />
              ))}
            </div>
          )}
        </section>
      )}

      {credentials.length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-xl font-black">我的投稿</h2>
              <p className="text-sm font-semibold text-ink/55">
                查看审核状态、提交修订或随时下架；建议复制保存「管理口令」以防换设备丢失编辑权限
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRecoverError(null);
                recoverDialogRef.current?.showModal();
              }}
              className="text-sm font-bold text-ink/55 transition hover:text-ink"
            >
              + 凭口令导入其他设备投稿
            </button>
          </div>

          {actionError !== null && (
            <p className="mb-3 rounded-2xl bg-[#ffe7ef] px-4 py-2 text-sm font-bold text-[#c0446b]">
              {actionError}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {credentials.map((cred) => {
              const status = ownerStatuses[cred.song_id];
              const badge =
                status !== undefined
                  ? getOwnerStatusBadge(status)
                  : { label: "同步状态中…", className: "bg-white/80 text-ink/50" };
              const displayTitle =
                status?.latest_submission?.payload.title ?? status?.song?.title ?? cred.title;
              const isDeleted = status?.deleted === true;
              const isPublished = status?.song !== null && status?.song !== undefined;
              const reviewNote = status?.latest_submission?.review_note ?? null;

              return (
                <div
                  key={cred.song_id}
                  className="rounded-[1.75rem] bg-white/75 p-4 ring-1 ring-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {isPublished ? (
                          <Link
                            href={`/song?id=${cred.song_id}`}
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
                      <p className="mt-1 font-mono text-xs text-ink/45">ID: {cred.song_id}</p>
                    </div>
                  </div>

                  {reviewNote !== null && (
                    <p className="mt-2 rounded-xl bg-cream/80 px-3 py-1.5 text-xs font-bold text-ink/70">
                      审核备注：{reviewNote}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {!isDeleted && (
                      <Link
                        href={`/create?communityId=${cred.song_id}`}
                        prefetch={false}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-ink/80 ring-1 ring-[#e8d2c3] transition hover:bg-cream"
                      >
                        ✎ {isPublished ? "修订谱面" : "编辑内容"}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyToken(cred)}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-ink/75 ring-1 ring-[#e8d2c3] transition hover:bg-cream"
                    >
                      {copiedId === cred.song_id ? "已复制口令 ✓" : "🔑 复制管理口令"}
                    </button>
                    {!isDeleted &&
                      (isPublished || status?.latest_submission?.status === "pending") && (
                        <button
                          type="button"
                          disabled={busyId === cred.song_id}
                          onClick={() => {
                            setPendingDelete({
                              songId: cred.song_id,
                              title: displayTitle,
                              isPublished,
                            });
                            deleteDialogRef.current?.showModal();
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-[#c0446b] ring-1 ring-[#f2c4d4] transition hover:bg-[#ffe7ef] disabled:opacity-50"
                        >
                          {isPublished ? "下架" : "撤回"}
                        </button>
                      )}
                    {isDeleted && (
                      <button
                        type="button"
                        onClick={() => setCredentials(removeOwnerCredential(cred.song_id))}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-ink/50 ring-1 ring-[#e8d2c3] transition hover:bg-cream"
                      >
                        从本机记录移除
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <Dialog ref={recoverDialogRef}>
        <h3 className="text-lg font-black">找回我的投稿</h3>
        <p className="mt-1.5 text-xs font-semibold text-ink/60">
          粘贴投稿成功时保存的「谱面ID:编辑口令」，即可在这台设备上继续编辑或下架。
        </p>
        <input
          type="text"
          value={recoverInput}
          onChange={(event) => {
            setRecoverInput(event.target.value);
            setRecoverError(null);
          }}
          placeholder="例如：a1b2c3d4:bg_xxxxxx"
          className="mt-3 w-full rounded-2xl bg-white px-3.5 py-2.5 font-mono text-xs text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
        />
        {recoverError !== null && (
          <p className="mt-2 text-xs font-bold text-[#c0446b]">{recoverError}</p>
        )}
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => recoverDialogRef.current?.close()}
            className="rounded-full bg-white px-4 py-2 text-xs font-black text-ink/70 ring-1 ring-[#e8d2c3]"
          >
            取消
          </button>
          <button
            type="button"
            disabled={recoverBusy || recoverInput.trim() === ""}
            onClick={() => void handleRecoverSubmit()}
            className="rounded-full bg-peach px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_#e07f4a] disabled:opacity-50"
          >
            {recoverBusy ? "验证中…" : "验证并找回"}
          </button>
        </div>
      </Dialog>

      <Dialog ref={deleteDialogRef}>
        <h3 className="text-lg font-black">
          {pendingDelete?.isPublished ? "确认下架这份谱面？" : "确认撤回这份投稿？"}
        </h3>
        <p className="mt-2 text-sm font-semibold text-ink/65">
          「{pendingDelete?.title}」
          {pendingDelete?.isPublished
            ? "下架后将立即从公共曲库移除，其他玩家将无法再访问。"
            : "撤回后将取消本次审核。"}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => deleteDialogRef.current?.close()}
            className="rounded-full bg-white px-4 py-2 text-xs font-black text-ink/70 ring-1 ring-[#e8d2c3]"
          >
            取消
          </button>
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void handleConfirmDelete()}
            className="rounded-full bg-[#e0527b] px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_#b83a5f] disabled:opacity-50"
          >
            {busyId !== null ? "处理中…" : "确认"}
          </button>
        </div>
      </Dialog>
    </>
  );
}
