"use client";

import type { AuthUser } from "@bugu-tunes/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AUTH_CHANGED_EVENT, fetchCurrentUser, isCommunityApiEnabled, logoutAccount } from "./api";
import { AuthDialog } from "./auth-dialog";

/**
 * 首页顶部轻量账号栏：仅在启用社区后端时显示；
 * 普通游客不强制登录，创作者可点此登录/登出，管理员登录后直接展示 /admin 审核台入口。
 */
export function AccountBar() {
  const apiEnabled = isCommunityApiEnabled();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loaded, setLoaded] = useState(!apiEnabled);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!apiEnabled) {
      return;
    }
    let cancelled = false;
    void fetchCurrentUser()
      .then((found) => {
        if (!cancelled) {
          setUser(found);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
          setLoaded(true);
        }
      });

    function handleAuthChanged(event: Event) {
      setUser((event as CustomEvent<AuthUser | null>).detail);
    }
    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    };
  }, [apiEnabled]);

  if (!apiEnabled || !loaded) {
    return null;
  }

  return (
    <>
      <div className="flex items-center gap-1.5">
        {user === null ? (
          <button
            type="button"
            onClick={() => dialogRef.current?.showModal()}
            className="inline-flex items-center gap-1 rounded-full bg-white/75 px-3 py-1.5 text-xs font-black text-ink/75 ring-1 ring-white transition hover:bg-white sm:text-sm"
          >
            创作者登录
          </button>
        ) : (
          <>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/75 px-3 py-1.5 text-xs font-black text-ink ring-1 ring-white sm:text-sm">
              {user.username}
              {user.role === "admin" && (
                <span className="rounded-full bg-peach/20 px-1.5 py-0.5 text-[10px] text-[#c05921]">
                  管理
                </span>
              )}
            </span>
            {user.role === "admin" && (
              <Link
                href="/admin"
                prefetch={false}
                className="inline-flex items-center rounded-full bg-peach px-3 py-1.5 text-xs font-black text-white shadow-[0_2px_0_#e07f4a] transition hover:brightness-105 sm:text-sm"
              >
                审核台
              </Link>
            )}
            <button
              type="button"
              onClick={() => void logoutAccount()}
              className="inline-flex items-center rounded-full bg-white/60 px-2.5 py-1.5 text-xs font-bold text-ink/55 ring-1 ring-white transition hover:bg-white hover:text-ink"
            >
              退出
            </button>
          </>
        )}
      </div>
      <AuthDialog dialogRef={dialogRef} onAuthenticated={setUser} />
    </>
  );
}
