"use client";

import { useEffect, useRef, useState } from "react";
import { TURNSTILE_SITE_KEY } from "./api";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: "light" | "dark" | "auto";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      remove: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_ID = "cf-turnstile-script";
const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/**
 * Cloudflare Turnstile 人机验证组件：仅在配置了 NEXT_PUBLIC_TURNSTILE_SITE_KEY 时渲染；
 * 本地开发未配置时直接不占位，也不阻断投稿。
 */
export function TurnstileWidget({
  onTokenChange,
}: {
  onTokenChange: (token: string | undefined) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  onTokenChangeRef.current = onTokenChange;

  useEffect(() => {
    if (TURNSTILE_SITE_KEY === "") {
      return;
    }

    let widgetId: string | null = null;
    let cancelled = false;

    function mountWidget() {
      if (cancelled || containerRef.current === null || window.turnstile === undefined) {
        return;
      }
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: "light",
        callback: (token) => {
          setError(null);
          onTokenChangeRef.current(token);
        },
        "expired-callback": () => onTokenChangeRef.current(undefined),
        "error-callback": () => {
          setError("人机验证失败，请重试。");
          onTokenChangeRef.current(undefined);
        },
      });
    }

    let script: HTMLScriptElement | null = null;
    function handleLoadError() {
      setError("无法加载人机验证，请检查网络后重试。");
      script?.remove();
    }

    if (window.turnstile !== undefined) {
      mountWidget();
    } else {
      script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
      if (script === null) {
        script = document.createElement("script");
        script.id = TURNSTILE_SCRIPT_ID;
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", mountWidget);
      script.addEventListener("error", handleLoadError);
    }

    return () => {
      cancelled = true;
      script?.removeEventListener("load", mountWidget);
      script?.removeEventListener("error", handleLoadError);
      if (widgetId !== null) {
        window.turnstile?.remove(widgetId);
      }
    };
  }, []);

  if (TURNSTILE_SITE_KEY === "") {
    return null;
  }

  return (
    <>
      <div ref={containerRef} className="my-2" />
      {error && (
        <p role="alert" className="text-xs font-bold text-[#c0446b]">
          {error}
        </p>
      )}
    </>
  );
}
