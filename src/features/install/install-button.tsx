"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";

/** installed：已从主屏幕打开；inApp：微信、QQ 内置浏览器，装不了，要先换系统浏览器。 */
type InstallEnv = "installed" | "inApp" | "ios" | "android" | "desktop";

/** Chrome 系浏览器在网站可安装时派发的事件，标准 DOM 类型里还没有。 */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

const SECONDARY_BUTTON =
  "rounded-full bg-white px-5 py-2.5 font-black text-ink shadow-[0_4px_0_#f0d9c8] transition active:translate-y-0.5 active:shadow-[0_2px_0_#f0d9c8]";

/**
 * 首页「安装到手机」按钮：Android 上浏览器给了安装事件就直接弹系统安装框，
 * 其余手机环境弹图文引导；已安装或电脑上不显示。
 */
export function InstallButton() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  /** 判断出环境前为 null，不渲染。 */
  const [env, setEnv] = useState<InstallEnv | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const userAgent = navigator.userAgent;
    const isInstalled =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isInstalled) {
      setEnv("installed");
    } else if (/MicroMessenger|QQ\//i.test(userAgent)) {
      setEnv("inApp");
    } else if (/iPhone|iPad|iPod/.test(userAgent)) {
      setEnv("ios");
    } else if (/Android/.test(userAgent)) {
      setEnv("android");
    } else {
      setEnv("desktop");
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      // 不让浏览器自己弹安装提示条，改由按钮触发。
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => setEnv("installed");
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (env === null || env === "installed" || env === "desktop") {
    return null;
  }

  return (
    <>
      <button
        onClick={() => {
          // 安装事件只能用一次，用过后再点就走图文引导。
          if (installPrompt !== null) {
            installPrompt.prompt();
            setInstallPrompt(null);
          } else {
            dialogRef.current!.showModal();
          }
        }}
        className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-4 py-1.5 text-sm font-black text-[#e07f4a] ring-1 ring-peach/50 transition hover:bg-white"
      >
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="4" y="1.5" width="8" height="13" rx="2" />
          <path d="M8 4.5v5M6 7.5l2 2 2-2M7 12.5h2" />
        </svg>
        安装到手机，像 App 一样打开
      </button>
      <Dialog ref={dialogRef}>
        {env === "inApp" && (
          <>
            <h2 className="text-xl font-black">先用浏览器打开</h2>
            <p className="mt-2 text-sm font-semibold text-ink/60">
              微信和 QQ 里没法安装。点右上角「···」，选「在浏览器打开」，再点一次「安装到手机」。
            </p>
          </>
        )}
        {env === "ios" && (
          <>
            <h2 className="text-xl font-black">添加到主屏幕</h2>
            <ol className="mt-3 space-y-2 text-left text-sm font-semibold text-ink/70">
              <li>1. 用 Safari 打开本页，点底部的「分享」按钮（方框加向上的箭头）</li>
              <li>2. 往下滑，选「添加到主屏幕」</li>
              <li>3. 点右上角「添加」</li>
            </ol>
            <p className="mt-3 rounded-2xl bg-white/70 p-3 text-left text-xs font-semibold text-ink/55">
              主屏幕上的布谷琴谱和 Safari 里的数据是分开的：在 Safari 里导入的谱面，要在 App
              里重新导入一次。
            </p>
          </>
        )}
        {env === "android" && (
          <>
            <h2 className="text-xl font-black">添加到主屏幕</h2>
            <p className="mt-2 text-sm font-semibold text-ink/60">
              点浏览器菜单（右上角「⋮」或底部「☰」），选「添加到主屏幕」或「安装应用」。找不到的话，换
              Chrome 打开本页再试。
            </p>
          </>
        )}
        <button onClick={() => dialogRef.current!.close()} className={`mt-5 ${SECONDARY_BUTTON}`}>
          知道了
        </button>
      </Dialog>
    </>
  );
}
