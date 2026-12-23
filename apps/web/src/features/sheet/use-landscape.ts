import { useEffect, useState } from "react";
export function useLandscape(auto = true) {
  /** 用户主动点击「横屏练」进入沉浸模式。 */
  const [manualLandscape, setManualLandscape] = useState(false);
  /** 检测到手机物理横屏（矮屏触屏横向）自动切入沉浸模式。 */
  const [autoLandscape, setAutoLandscape] = useState(false);
  /** 用户在物理横屏时主动点了退出，直到切回竖屏再重置。 */
  const [dismissedAutoLandscape, setDismissedAutoLandscape] = useState(false);
  /** 当前浏览器视口是否已经是横向（用于在竖屏锁定设备上决定是否用 CSS 90° 旋转）。 */
  const [viewportIsLandscape, setViewportIsLandscape] = useState(true);

  const isLandscape = manualLandscape || (auto && autoLandscape && !dismissedAutoLandscape);
  const needsCssRotate = manualLandscape && !viewportIsLandscape;

  // 监听手机真实横屏与视口方向变化。
  useEffect(() => {
    const mobileLandscapeQuery = window.matchMedia(
      "(orientation: landscape) and (max-height: 520px) and (pointer: coarse)",
    );
    const updateOrientation = () => {
      const nextAuto = mobileLandscapeQuery.matches;
      setAutoLandscape(nextAuto);
      if (!nextAuto) {
        setDismissedAutoLandscape(false);
      }
      setViewportIsLandscape(window.innerWidth >= window.innerHeight);
    };

    updateOrientation();
    mobileLandscapeQuery.addEventListener("change", updateOrientation);
    window.addEventListener("resize", updateOrientation);
    window.addEventListener("orientationchange", updateOrientation);
    return () => {
      mobileLandscapeQuery.removeEventListener("change", updateOrientation);
      window.removeEventListener("resize", updateOrientation);
      window.removeEventListener("orientationchange", updateOrientation);
    };
  }, []);

  // 沉浸横屏打开期间锁住底层页面滚动，避免滑谱面时带动背后主页面。
  useEffect(() => {
    if (!isLandscape) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isLandscape]);

  /** 手动进入横屏练：Android 等支持环境尝试全屏+锁横屏，不支持（如 iOS）则自动 CSS 旋转 90°。 */
  async function enterLandscape() {
    setManualLandscape(true);
    setDismissedAutoLandscape(false);
    try {
      await document.documentElement.requestFullscreen?.();
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (type: string) => Promise<void>;
      };
      await orientation.lock?.("landscape");
    } catch {
      // iOS Safari 等不支持全屏锁横屏时，会自动走 CSS 90° 旋转横屏，静默降级即可。
    }
  }

  function exitLandscape() {
    setManualLandscape(false);
    if (autoLandscape) {
      setDismissedAutoLandscape(true);
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
      orientation.unlock?.();
      if (document.fullscreenElement !== null) {
        document.exitFullscreen?.();
      }
    } catch {
      // 忽略不支持的浏览器异常。
    }
  }

  useEffect(() => {
    if (!manualLandscape) return;
    function onExit() {
      if (!document.fullscreenElement) {
        setManualLandscape(false);
        setDismissedAutoLandscape(true);
      }
    }
    document.addEventListener("fullscreenchange", onExit);
    return () => document.removeEventListener("fullscreenchange", onExit);
  }, [manualLandscape]);
  return { isLandscape, needsCssRotate, enterLandscape, exitLandscape };
}
