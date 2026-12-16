"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isCommunityApiEnabled, logoutAccount, useCurrentUser } from "./api";
import { AuthDialog } from "./auth-dialog";
import { EditUsernameDialog } from "./edit-username-dialog";

/**
 * 首页和「我的」顶部账号栏：仅在启用社区后端时显示；
 * 普通游客不强制登录，创作者可点此登录/登出，管理员登录后直接展示 /admin 审核台入口。
 */
export function AccountBar() {
  const { t } = useTranslation();
  const apiEnabled = isCommunityApiEnabled();
  const { user, loaded, error } = useCurrentUser();
  const [loginOpen, setLoginOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  if (!apiEnabled || !loaded) {
    return null;
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {user === null ? (
          <button
            type="button"
            onClick={() => setLoginOpen(true)}
            className="inline-flex items-center gap-1 rounded-full bg-white/75 px-3 py-1.5 text-xs font-black text-ink/75 ring-1 ring-white transition hover:bg-white sm:text-sm"
          >
            {t("account.login")}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setRenameOpen(true)}
              title={t("account.renameTitle")}
              aria-label={t("account.renameTitle")}
              className="inline-flex max-w-44 items-center gap-1 rounded-full bg-white/75 px-3 py-1.5 text-xs font-black text-ink ring-1 ring-white transition hover:bg-white sm:text-sm"
            >
              <span className="truncate">{user.username}</span>
              {user.role === "admin" && (
                <span className="rounded-full bg-peach/20 px-1.5 py-0.5 text-[10px] text-[#c05921]">
                  {t("account.admin")}
                </span>
              )}
              <svg
                aria-hidden
                viewBox="0 0 16 16"
                className="size-3 shrink-0 text-ink/40"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M11.5 2.5a1.5 1.5 0 0 1 2 2L5.5 12.5l-3 .8.8-3 8.2-7.8Z" />
              </svg>
            </button>
            {user.role === "admin" && (
              <Link
                href="/admin"
                prefetch={false}
                className="inline-flex items-center rounded-full bg-peach px-3 py-1.5 text-xs font-black text-white shadow-[0_2px_0_#e07f4a] transition hover:brightness-105 sm:text-sm"
              >
                {t("account.review")}
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setLogoutError(null);
                void logoutAccount().catch((err) => setLogoutError(err.message));
              }}
              className="inline-flex items-center rounded-full bg-white/60 px-2.5 py-1.5 text-xs font-bold text-ink/55 ring-1 ring-white transition hover:bg-white hover:text-ink"
            >
              {t("account.logout")}
            </button>
          </>
        )}
      </div>
      {(error || logoutError) && (
        <span className="text-xs text-[#c0446b]">{error || logoutError}</span>
      )}
      {loginOpen && <AuthDialog onClose={() => setLoginOpen(false)} />}
      {renameOpen && user !== null && (
        <EditUsernameDialog user={user} onClose={() => setRenameOpen(false)} />
      )}
    </>
  );
}
