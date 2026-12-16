"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { loadInstrumentSamples, useInstrumentSamples } from "@/features/sheet/audio";
import {
  DEFAULT_INSTRUMENT,
  getInstrumentKeys,
  type InstrumentId,
  type KeyLabel,
  NOTE_KEYS,
  type NoteKey,
} from "@/features/sheet/notation";

const NOTE_COLORS = ["#ff8fb1", "#ff9f68", "#f2b636", "#7fd6a4", "#7cc2ff", "#9b8cf0", "#e889d8"];

/** 只在音色不可用时提示，加载成功后不占用界面。 */
export function SampleNotice({ instrument = DEFAULT_INSTRUMENT }: { instrument?: InstrumentId }) {
  const { t } = useTranslation();
  const status = useInstrumentSamples(instrument);
  if (status === "ready") return null;
  return (
    <div role="status" className="py-1.5 text-center text-sm font-bold text-ink/75">
      {status === "loading" ? (
        t("player.sampleLoading")
      ) : (
        <button
          type="button"
          className="text-[#a84c1a] underline underline-offset-4"
          onClick={() => void loadInstrumentSamples(instrument)}
        >
          {t("player.sampleError")}
        </button>
      )}
    </div>
  );
}

interface KeyPadProps {
  onPress: (key: NoteKey) => void;
  /** 按下过的键松开时调用，用来停止持续发声。 */
  onRelease: (key: NoteKey) => void;
  /** 需要提示玩家去按的键，按钮会跳动发光。 */
  hintKey: NoteKey | null;
  /** 数字/和弦模式对应手机版游戏，不显示键盘字母。 */
  keyLabel: KeyLabel;
  /** 当前乐器，决定加载哪套音色及按钮上的标注文字。 */
  instrument?: InstrumentId;
  /** 横屏沉浸练习模式：由外层 flex 固定在底部，等距放大 7 颗大圆键并适配安全区。 */
  landscape?: boolean;
}

/**
 * 与游戏内一致的 7 键面板，固定在页面底部。
 * 同时接收触屏点按和实体键盘 A S D F J K L，两种输入都走 onPress / onRelease。
 */
export function KeyPad({
  onPress,
  onRelease,
  hintKey,
  keyLabel,
  instrument = DEFAULT_INSTRUMENT,
  landscape = false,
}: KeyPadProps) {
  const { t } = useTranslation();
  const ready = useInstrumentSamples(instrument) === "ready";
  const keys = getInstrumentKeys(instrument);
  /** 用于显示按下效果。 */
  const [pressedKeys, setPressedKeys] = useState<NoteKey[]>([]);
  /**
   * 是否调用 onRelease 以它为准：快速点按时松开事件可能早于重新渲染，state 来不及更新；
   * 指针移出按钮也会触发松开，没按下过的键不能去停止发声。
   */
  const heldKeysRef = useRef(new Set<NoteKey>());
  /** 每次按下飘出一个音符，动画结束后移除。 */
  const [bursts, setBursts] = useState<{ id: number; key: NoteKey }[]>([]);
  const burstIdRef = useRef(0);

  function pressDown(key: NoteKey) {
    heldKeysRef.current.add(key);
    onPress(key);
    burstIdRef.current += 1;
    const id = burstIdRef.current;
    setPressedKeys((previous) => [...previous, key]);
    setBursts((previous) => [...previous, { id, key }]);
  }

  function pressUp(key: NoteKey) {
    if (!heldKeysRef.current.delete(key)) {
      return;
    }
    onRelease(key);
    setPressedKeys((previous) => previous.filter((pressedKey) => pressedKey !== key));
  }

  // 不写依赖数组：每次渲染重新订阅，监听函数总能拿到最新的 onPress / onRelease。
  useEffect(() => {
    if (!ready) return;
    // 用 event.code 而不是 event.key，中文输入法开启时也能识别物理按键。
    const findNoteKey = (event: KeyboardEvent) =>
      NOTE_KEYS.find((noteKey) => `Key${noteKey.key}` === event.code)?.key;

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = findNoteKey(event);
      if (key === undefined || event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      event.preventDefault();
      pressDown(key);
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      const key = findNoteKey(event);
      if (key !== undefined) {
        pressUp(key);
      }
    };

    // 窗口失去焦点（例如切回游戏）后收不到 keyup，此时把按住的键全部松开，避免一直响。
    const handleBlur = () => {
      for (const key of [...heldKeysRef.current]) {
        pressUp(key);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  });

  return (
    <div
      className={
        landscape
          ? "shrink-0 border-t border-white/80 bg-[#fff4ee]/90 px-4 pt-2.5 pb-2.5 backdrop-blur-md"
          : "sticky bottom-0 z-10 -mx-4 mt-5 border-t border-white/80 bg-[#fff4ee]/85 px-3 pt-4 pb-[max(env(safe-area-inset-bottom),14px)] backdrop-blur-md sm:mx-0 sm:mb-4 sm:rounded-[2rem] sm:border sm:px-6"
      }
    >
      <div
        className={`mx-auto flex justify-between ${
          landscape ? "max-w-4xl gap-3.5" : "max-w-3xl gap-1.5 sm:gap-4"
        }`}
      >
        {keys.map(({ key, mobileLabel, mobileSubLabel, soundName }, index) => {
          const pressed = pressedKeys.includes(key);
          const wideLabel = mobileLabel.length > 1;
          return (
            <button
              key={key}
              type="button"
              disabled={!ready}
              aria-label={t("sheet.key", { note: soundName, letter: key })}
              onPointerDown={
                ready
                  ? (event) => {
                      event.preventDefault();
                      pressDown(key);
                    }
                  : undefined
              }
              onPointerUp={() => pressUp(key)}
              onPointerLeave={() => pressUp(key)}
              onPointerCancel={() => pressUp(key)}
              className="relative flex flex-1 touch-manipulation select-none flex-col items-center gap-1 outline-none disabled:opacity-50"
            >
              <span
                className={`flex aspect-square w-full flex-col items-center justify-center rounded-full transition-transform duration-75 ${
                  landscape ? "max-w-[4.5rem]" : "max-w-20"
                } ${
                  pressed
                    ? "translate-y-1 scale-95 bg-[#fff1e4] shadow-[0_1px_0_#f0d9c8]"
                    : "bg-white shadow-[0_5px_0_#f0d9c8]"
                } ${hintKey === key ? "animate-hint" : ""}`}
              >
                <span
                  className={`leading-none font-black ${
                    wideLabel
                      ? landscape
                        ? "text-xl"
                        : "text-base sm:text-2xl"
                      : landscape
                        ? "text-3xl"
                        : "text-2xl sm:text-4xl"
                  }`}
                >
                  {mobileLabel}
                </span>
                {mobileSubLabel !== null && (
                  <span
                    className={`mt-0.5 font-bold text-ink/50 ${
                      landscape ? "text-xs" : "text-[10px] sm:text-sm"
                    }`}
                  >
                    {mobileSubLabel}
                  </span>
                )}
              </span>
              {keyLabel === "keyboard" && (
                <span className="rounded-md bg-ink px-1.5 py-0.5 text-[10px] leading-none font-black text-white sm:text-xs">
                  {key}
                </span>
              )}
              {bursts
                .filter((burst) => burst.key === key)
                .map((burst) => (
                  <span
                    key={burst.id}
                    onAnimationEnd={() =>
                      setBursts((previous) => previous.filter((item) => item.id !== burst.id))
                    }
                    className="pointer-events-none absolute top-0 left-1/2 animate-float-note text-2xl font-black"
                    style={{ color: NOTE_COLORS[index] }}
                  >
                    ♪
                  </span>
                ))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
