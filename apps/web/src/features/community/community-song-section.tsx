"use client";

import type { AuthUser, CreatorSongItem } from "@bugu-tunes/shared";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";
import {
  fetchMySongs,
  PUBLIC_CACHE_MINUTES,
  takedownMySong,
  useCurrentUser,
} from "@/features/community/api";
import { removeSavedSong } from "@/features/library/saved-songs";

function getCreatorStatusBadge(item: CreatorSongItem): {
  label: string;
  className: string;
} {
  if (item.deleted) {
    return { label: "已下架", className: "bg-ink/10 text-ink/55" };
  }
  if (item.song !== null && item.latest_submission?.status === "pending") {
    return { label: "已上架 · 修订审核中", className: "bg-peach/20 text-[#b85a26]" };
  }
  if (item.song !== null && item.latest_submission?.status === "rejected") {
    return { label: "已上架 · 上次修订未通过", className: "bg-[#ffe7ef] text-[#c0446b]" };
  }
  if (item.song !== null) {
    return { label: "已上架", className: "bg-[#dff5e8] text-[#1f7a4c]" };
  }
  if (item.latest_submission?.status === "rejected") {
    return { label: "审核未通过", className: "bg-[#ffe7ef] text-[#c0446b]" };
  }
  return { label: "待审核", className: "bg-[#fff2cc] text-[#9b6b00]" };
}

/** 只在用户主动打开「我的投稿」时读取投稿列表。 */
export function MySubmissions() {
  const { user, loaded } = useCurrentUser();
  if (!loaded) return null;
  if (!user) {
    return (
      <p className="mt-6 rounded-3xl bg-white/60 p-8 text-center font-bold text-ink/70">
        点击上方「创作者登录」，即可查看审核进度、修订或下架自己的投稿。
      </p>
    );
  }
  return <CreatorSongs key={user.id} user={user} />;
}

function CreatorSongs({ user }: { user: AuthUser }) {
  const [mySongs, setMySongs] = useState<CreatorSongItem[] | null>(null);
  const [mineError, setMineError] = useState<string | null>(null);
  const mineRequest = useRef(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<{
    songId: string;
    title: string;
    isPublished: boolean;
  } | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const loadMine = useCallback(
    async (force = false) => {
      const request = ++mineRequest.current;
      setMySongs(null);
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
      const { unpublished } = await takedownMySong(pendingDelete.songId);
      deleteDialogRef.current?.close();
      setPendingDelete(null);
      if (unpublished) removeSavedSong(pendingDelete.songId);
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
            <h2 className="text-xl font-black wrap-anywhere">我的投稿（{user.username}）</h2>
            <p className="text-sm font-semibold text-ink/55">
              已绑定到你的创作者账号，任意设备登录均可查看审核进度、提交修订或下架
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm font-bold">
            {mySongs !== null && (
              <button
                type="button"
                className="text-ink/55 hover:text-ink"
                onClick={() => void loadMine(true)}
              >
                刷新状态
              </button>
            )}
            <Link href="/create" className="text-[#d46f38] hover:brightness-90">
              + 新建投稿 →
            </Link>
          </div>
        </div>

        {mineError !== null ? (
          <p role="alert" className="p-4 text-sm font-bold text-[#c0446b]">
            我的投稿加载失败，{mineError}
            <button type="button" className="ml-3 underline" onClick={() => void loadMine()}>
              重试
            </button>
          </p>
        ) : mySongs === null ? (
          <p className="p-4 text-sm text-ink/55">正在加载我的投稿…</p>
        ) : mySongs.length === 0 ? (
          <div className="rounded-[1.75rem] bg-white/55 p-5 text-sm font-semibold text-ink/55 ring-1 ring-white">
            你还没有投稿过谱面，去「自己写谱」写完后可以直接一键投稿到公共曲库。
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {mySongs.map((item) => {
              const badge = getCreatorStatusBadge(item);
              const displayTitle =
                item.latest_submission?.payload.title ?? item.song?.title ?? item.song_id;
              const isPublished = item.song !== null;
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
                  <p className="mt-1 font-mono text-xs text-ink/45">ID: {item.song_id}</p>

                  {reviewNote !== null && (
                    <p className="mt-2 rounded-xl bg-cream/80 px-3 py-1.5 text-xs font-bold text-ink/70">
                      审核备注：{reviewNote}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {!item.deleted && (
                      <Link
                        href={`/create?communityId=${item.song_id}`}
                        prefetch={false}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-ink/80 ring-1 ring-[#e8d2c3] transition hover:bg-cream"
                      >
                        ✎ {isPublished ? "修订谱面" : "编辑内容"}
                      </Link>
                    )}
                    {!item.deleted &&
                      (isPublished || item.latest_submission?.status === "pending") && (
                        <button
                          type="button"
                          disabled={busyId === item.song_id}
                          onClick={() => {
                            setActionError(null);
                            setPendingDelete({
                              songId: item.song_id,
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
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Dialog ref={deleteDialogRef}>
        <h3 className="text-lg font-black">
          {pendingDelete?.isPublished ? "确认下架这份谱面？" : "确认撤回这份投稿？"}
        </h3>
        <p className="mt-2 text-sm font-semibold text-ink/65">
          「{pendingDelete?.title}」
          {pendingDelete?.isPublished
            ? `下架后不能再修订。其他玩家的曲库可能需要 ${PUBLIC_CACHE_MINUTES} 分钟才会更新。`
            : "撤回后将取消本次审核。"}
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
