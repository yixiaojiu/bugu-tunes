"use client";

import type { AuthUser } from "@bugu-tunes/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/dialog";
import { updateAccountUsername } from "./api";

const INPUT_CLASS =
  "w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach";

/** 修改账号用户名弹窗：复用原生 Dialog，支持一键同步与原用户名一致的曲谱署名。 */
export function EditUsernameDialog({ user, onClose }: { user: AuthUser; onClose: () => void }) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialogRef.current!.showModal();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, [onClose]);

  const [username, setUsername] = useState(user.username);
  const [syncAuthor, setSyncAuthor] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = username.trim();
  const unchanged = trimmed === user.username;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (unchanged) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      await updateAccountUsername({ username: trimmed, sync_author: syncAuthor });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog ref={dialogRef}>
      <h3 className="text-lg font-black">{t("account.renameTitle")}</h3>
      <p className="mt-1 text-xs font-semibold text-ink/60">{t("account.renameHint")}</p>

      <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 space-y-3 text-left">
        <div>
          <label htmlFor="rename-username" className="mb-1 block text-xs font-bold text-ink/65">
            {t("account.newUsername")}
          </label>
          <input
            id="rename-username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder={t("account.usernameHint")}
            className={INPUT_CLASS}
          />
        </div>

        <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-ink/70">
          <input
            type="checkbox"
            checked={syncAuthor}
            onChange={(event) => setSyncAuthor(event.target.checked)}
            className="mt-0.5 size-4 shrink-0 accent-peach"
          />
          <span>{t("account.syncAuthor")}</span>
        </label>

        <p className="rounded-2xl bg-white/75 px-3 py-2 text-xs font-semibold text-ink/65">
          {t("account.renameNotice")}
        </p>

        {error !== null && <p className="text-xs font-bold text-[#c0446b]">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-full bg-white px-4 py-2 text-sm font-bold text-ink/70 ring-1 ring-[#f0d9c8] transition hover:bg-cream disabled:opacity-50"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={busy || trimmed === ""}
            className="rounded-full bg-peach px-5 py-2 text-sm font-black text-white shadow-[0_3px_0_#e07f4a] transition hover:brightness-105 active:translate-y-0.5 disabled:opacity-50"
          >
            {busy ? t("account.saving") : t("common.save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
