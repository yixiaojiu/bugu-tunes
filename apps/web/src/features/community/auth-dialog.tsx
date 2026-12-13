"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/dialog";
import { loginAccount, registerAccount, TURNSTILE_SITE_KEY } from "./api";
import { TurnstileWidget } from "./turnstile-widget";

type AuthMode = "login" | "register";

const INPUT_CLASS =
  "w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach";

/**
 * 创作者 / 管理员通用登录与注册弹窗。
 * 点击登录后挂载，关闭时卸载弹窗和验证组件。
 */
export function AuthDialog({
  onClose,
  initialMode = "login",
  description,
}: {
  onClose: () => void;
  initialMode?: AuthMode;
  description?: string;
}) {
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

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (TURNSTILE_SITE_KEY !== "" && !turnstileToken) {
      setError(t("account.verify"));
      return;
    }

    setBusy(true);
    try {
      const credentials = { username, password, turnstile_token: turnstileToken };
      if (mode === "register") {
        await registerAccount(email.trim() === "" ? credentials : { ...credentials, email });
      } else {
        await loginAccount(credentials);
      }
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setTurnstileToken(undefined);
      setTurnstileResetKey((prev) => prev + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog ref={dialogRef}>
      <div className="mb-3 flex justify-center gap-1 rounded-full bg-white/80 p-1">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`flex-1 rounded-full py-1.5 text-xs font-black transition ${
            mode === "login" ? "bg-peach text-white" : "text-ink/60 hover:text-ink"
          }`}
        >
          {t("account.signInTab")}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("register");
            setError(null);
          }}
          className={`flex-1 rounded-full py-1.5 text-xs font-black transition ${
            mode === "register" ? "bg-peach text-white" : "text-ink/60 hover:text-ink"
          }`}
        >
          {t("account.signUpTab")}
        </button>
      </div>

      <h3 className="text-lg font-black">
        {mode === "login" ? t("account.login") : t("account.register")}
      </h3>
      <p className="mt-1 text-xs font-semibold text-ink/60">{description ?? t("account.why")}</p>

      <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 space-y-2.5 text-left">
        <div>
          <label htmlFor="auth-username" className="mb-1 block text-xs font-bold text-ink/65">
            {mode === "register" ? t("account.username") : t("account.identifier")}
          </label>
          <input
            id="auth-username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder={
              mode === "register" ? t("account.usernameHint") : t("account.identifierHint")
            }
            className={INPUT_CLASS}
          />
        </div>
        {mode === "register" && (
          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-bold text-ink/65">
              {t("account.email")}
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t("account.emailHint")}
              className={INPUT_CLASS}
            />
          </div>
        )}
        <div>
          <label htmlFor="auth-password" className="mb-1 block text-xs font-bold text-ink/65">
            {t("account.password")}
          </label>
          <input
            id="auth-password"
            type="password"
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={t("account.passwordHint")}
            className={INPUT_CLASS}
          />
        </div>

        {mode === "register" && (
          <p className="text-xs font-semibold text-ink/65">{t("account.recovery")}</p>
        )}

        <TurnstileWidget key={turnstileResetKey} onTokenChange={setTurnstileToken} />

        {error !== null && <p className="text-xs font-bold text-[#c0446b]">{error}</p>}

        <div className="flex justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-full bg-white px-4 py-2 text-xs font-black text-ink/70 ring-1 ring-[#e8d2c3]"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={busy || username.trim() === "" || password === ""}
            className="rounded-full bg-peach px-6 py-2 text-xs font-black text-white shadow-[0_3px_0_#e07f4a] disabled:opacity-50"
          >
            {busy
              ? t("common.busy")
              : mode === "login"
                ? t("account.signInTab")
                : t("account.signUp")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
