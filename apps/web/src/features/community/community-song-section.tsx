"use client";

import type { AuthUser, CommunitySong, CreatorSongItem } from "@bugu-tunes/shared";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";
import {
  AUTH_CHANGED_EVENT,
  fetchCommunitySongs,
  fetchCurrentUser,
  fetchMySongs,
  isCommunityApiEnabled,
  takedownMySong,
} from "@/features/community/api";
import { AuthDialog } from "@/features/community/auth-dialog";
import { SongCard } from "@/features/sheet/song-card";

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

/**
 * 首页社区曲库与「我的投稿」分区：
 * - 公开曲库走全量缓存接口 /api/v1/songs（不强制登录）；
 * - 登录后通过 /api/v1/my/songs 管理自己所有投稿（跨设备同步、支持修订与即时下架）。
 */
export function CommunitySongSection({ builtinSongIds }: { builtinSongIds: string[] }) {
  const apiEnabled = isCommunityApiEnabled();
  const builtinSet = useMemo(() => new Set(builtinSongIds), [builtinSongIds]);

  const [communitySongs, setCommunitySongs] = useState<CommunitySong[]>([]);
  const [loadedPublic, setLoadedPublic] = useState(false);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [mySongs, setMySongs] = useState<CreatorSongItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const authDialogRef = useRef<HTMLDialogElement>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    songId: string;
    title: string;
    isPublished: boolean;
  } | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const loadPublic = useCallback(
    async (force = false) => {
      if (!apiEnabled) return;
      try {
        const list = await fetchCommunitySongs({ force });
        setCommunitySongs(list.filter((song) => !builtinSet.has(song.id)));
      } finally {
        setLoadedPublic(true);
      }
    },
    [apiEnabled, builtinSet],
  );

  const loadMine = useCallback(
    async (currentUser: AuthUser | null) => {
      if (!apiEnabled || currentUser === null) {
        setMySongs([]);
        return;
      }
      try {
        setMySongs(await fetchMySongs());
      } catch {
        setMySongs([]);
      }
    },
    [apiEnabled],
  );

  useEffect(() => {
    if (!apiEnabled) {
      return;
    }
    void loadPublic();
    void fetchCurrentUser()
      .then((found) => {
        setUser(found);
        return loadMine(found);
      })
      .catch(() => {
        setUser(null);
        setMySongs([]);
      });

    function handleAuthChanged(event: Event) {
      const nextUser = (event as CustomEvent<AuthUser | null>).detail;
      setUser(nextUser);
      void loadMine(nextUser);
    }
    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    };
  }, [apiEnabled, loadMine, loadPublic]);

  if (!apiEnabled) {
    return null;
  }

  async function handleConfirmDelete() {
    if (pendingDelete === null) {
      return;
    }
    setBusyId(pendingDelete.songId);
    setActionError(null);
    try {
      await takedownMySong(pendingDelete.songId);
      deleteDialogRef.current?.close();
      setPendingDelete(null);
      await Promise.all([loadPublic(true), loadMine(user)]);
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setBusyId(null);
    }
  }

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
              {user === null && (
                <button
                  type="button"
                  onClick={() => authDialogRef.current?.showModal()}
                  className="text-ink/55 transition hover:text-ink"
                >
                  登录后管理我的投稿
                </button>
              )}
              <Link href="/create" className="text-[#d46f38] transition hover:brightness-90">
                + 投稿谱面 →
              </Link>
            </div>
          </div>

          {communitySongs.length === 0 ? (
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
              {communitySongs.map((song, index) => (
                <SongCard key={song.id} song={song} index={index + 2} />
              ))}
            </div>
          )}
        </section>
      )}

      {user !== null && (
        <section className="mt-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-xl font-black">我的投稿（{user.username}）</h2>
              <p className="text-sm font-semibold text-ink/55">
                已绑定到你的创作者账号，任意设备登录均可查看审核进度、提交修订或下架
              </p>
            </div>
            <Link href="/create" className="text-sm font-bold text-[#d46f38] hover:brightness-90">
              + 新建投稿 →
            </Link>
          </div>

          {actionError !== null && (
            <p className="mb-3 rounded-2xl bg-[#ffe7ef] px-4 py-2 text-sm font-bold text-[#c0446b]">
              {actionError}
            </p>
          )}

          {mySongs.length === 0 ? (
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
      )}

      <AuthDialog dialogRef={authDialogRef} onAuthenticated={setUser} />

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
