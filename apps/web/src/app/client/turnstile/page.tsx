"use client";

import { TurnstileWidget } from "@/features/community/turnstile-widget";
import { TURNSTILE_SITE_KEY } from "@/features/community/api";
import { useTranslation } from "react-i18next";

declare global {
  interface Window {
    BuguVerification?: { postMessage: (token: string) => void };
    chrome?: { webview?: { postMessage: (token: string) => void } };
  }
}

export default function ClientVerification() {
  const { t } = useTranslation();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center">
      {TURNSTILE_SITE_KEY ? (
        <TurnstileWidget
          onTokenChange={(token) => {
            if (!token) return;
            if (window.BuguVerification) {
              window.BuguVerification.postMessage(token);
            } else {
              window.chrome?.webview?.postMessage(token);
            }
          }}
        />
      ) : (
        <p role="alert">{t("account.checkLoad")}</p>
      )}
    </main>
  );
}
