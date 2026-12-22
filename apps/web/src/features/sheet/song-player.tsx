"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { StarIcon } from "@/components/decorations";
import { pressKeyTone, releaseKeyTone, useInstrumentSamples } from "@/features/sheet/audio";
import { KeyPad, SampleNotice } from "@/features/sheet/key-pad";
import {
  type BarRange,
  getInstrumentKeySpec,
  type InstrumentId,
  type KeyLabel,
  type NoteKey,
  type ParsedSheet,
  resolveInstrument,
  type SheetSlice,
  type Song,
  sliceSheetByBars,
} from "@/features/sheet/notation";
import { detectDefaultKeyLabel, persistKeyLabel } from "@/features/sheet/sheet-export";
import { type NoteMark, SheetView } from "@/features/sheet/sheet-view";
import { usePreview } from "@/features/sheet/use-preview";
import { useRhythmPractice } from "@/features/sheet/use-rhythm-practice";
import { useWaitPractice } from "@/features/sheet/use-wait-practice";

type PlayerMode = "preview" | "wait" | "rhythm" | "sheet";

const PRIMARY_BUTTON =
  "rounded-full bg-peach px-6 py-2.5 font-black text-white shadow-[0_4px_0_#e07f4a] transition active:translate-y-0.5 active:shadow-[0_2px_0_#e07f4a] disabled:opacity-50";
const SECONDARY_BUTTON =
  "rounded-full bg-white px-5 py-2.5 font-black text-ink shadow-[0_4px_0_#f0d9c8] transition active:translate-y-0.5 active:shadow-[0_2px_0_#f0d9c8]";
const COMPACT_PRIMARY_BUTTON =
  "rounded-full bg-peach px-4 py-1.5 text-xs font-black text-white shadow-[0_2px_0_#e07f4a] transition active:translate-y-0.5 disabled:opacity-50";
const COMPACT_SECONDARY_BUTTON =
  "rounded-full bg-white px-3.5 py-1.5 text-xs font-black text-ink shadow-[0_2px_0_#f0d9c8] transition active:translate-y-0.5";
const CONTROL_CARD =
  "mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-3xl bg-white/70 p-3 pl-4 ring-1 ring-white";
const LANDSCAPE_CONTROL_BAR =
  "flex shrink-0 items-center justify-between gap-2 border-b border-white/70 bg-white/55 px-3 py-1.5";

/** 按倍速算出目标 BPM；原速直接取曲目设定，慢速不低于 30 BPM。 */
function bpmForRate(baseBpm: number, rate: number) {
  return rate === 1 ? baseBpm : Math.max(30, Math.round(baseBpm * rate));
}

/** 监测元素是否仍在视口内；用于滚看长谱面时按需浮现悬浮播放控制条。 */
function useInViewport(ref: React.RefObject<HTMLElement | null>, enabled: boolean) {
  const [inView, setInView] = useState(true);

  useEffect(() => {
    if (!enabled) {
      setInView(true);
      return;
    }
    const element = ref.current;
    if (element === null || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, ref]);

  return inView;
}

function PauseIcon() {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className="size-3 shrink-0 fill-current">
      <rect x="2" y="1.5" width="2.8" height="9" rx="1" />
      <rect x="7.2" y="1.5" width="2.8" height="9" rx="1" />
    </svg>
  );
}

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

/** 曲谱页主体：模式切换、速度与选小节区间设置、手机横屏沉浸练习，以及保持屏幕常亮。 */
export function SongPlayer({ song, sheet }: { song: Song; sheet: ParsedSheet }) {
  const { t } = useTranslation();
  const instrument = resolveInstrument(song.instrument);
  const KEY_LABEL_OPTIONS: { keyLabel: KeyLabel; text: string; description: string }[] = [
    { keyLabel: "keyboard", text: "ASD", description: t("player.letters") },
    { keyLabel: "number", text: "123", description: t("player.numbers") },
  ];
  const MODES: { mode: PlayerMode; label: string; description: string }[] = [
    { mode: "preview", label: t("player.listen"), description: t("player.listenHint") },
    { mode: "wait", label: t("player.playAlong"), description: t("player.playHint") },
    { mode: "rhythm", label: t("player.rhythm"), description: t("player.rhythmHint") },
    { mode: "sheet", label: t("player.score"), description: t("player.scoreHint") },
  ];
  const [mode, setMode] = useState<PlayerMode>("preview");
  const [bpm, setBpm] = useState(song.bpm);
  const [loop, setLoop] = useState(false);
  /** 当前选中的练习小节区间；在试听、跟弹、节奏模式之间共享，切模式不丢失。 */
  const [barRange, setBarRange] = useState<BarRange | null>(null);
  /** 读取到本地设置前为 null，此时不渲染谱面，避免先显示字母再跳成数字。 */
  const [keyLabel, setKeyLabel] = useState<KeyLabel | null>(null);
  /** 用户主动点击「横屏练」进入沉浸模式。 */
  const [manualLandscape, setManualLandscape] = useState(false);
  /** 检测到手机物理横屏（矮屏触屏横向）自动切入沉浸模式。 */
  const [autoLandscape, setAutoLandscape] = useState(false);
  /** 用户在物理横屏时主动点了退出，直到切回竖屏再重置。 */
  const [dismissedAutoLandscape, setDismissedAutoLandscape] = useState(false);
  /** 当前浏览器视口是否已经是横向（用于在竖屏锁定设备上决定是否用 CSS 90° 旋转）。 */
  const [viewportIsLandscape, setViewportIsLandscape] = useState(true);

  const isLandscape = manualLandscape || (autoLandscape && !dismissedAutoLandscape);
  const needsCssRotate = manualLandscape && !viewportIsLandscape;

  const slice = useMemo(() => sliceSheetByBars(sheet, barRange), [sheet, barRange]);
  const rangeKey = barRange === null ? "all" : `${barRange[0]}-${barRange[1]}`;

  // 没有保存过选择时按设备决定：触屏设备多半在玩手机版游戏，显示数字。
  useEffect(() => {
    setKeyLabel(detectDefaultKeyLabel());
  }, []);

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

  function changeKeyLabel(nextKeyLabel: KeyLabel) {
    setKeyLabel(nextKeyLabel);
    persistKeyLabel(nextKeyLabel);
  }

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

  /**
   * 点击小节选区：
   * 全曲 -> 选中单小节；单小节 -> 再点自己取消，点其他小节组成起止区间；多小节 -> 以新点击的小节重新起选。
   */
  function selectBar(barIndex: number) {
    setBarRange((previous) => {
      if (previous === null) {
        return [barIndex, barIndex];
      }
      const [start, end] = previous;
      if (start === end) {
        if (barIndex === start) {
          return null;
        }
        return barIndex < start ? [barIndex, start] : [start, barIndex];
      }
      return [barIndex, barIndex];
    });
  }

  // 手机常被当成看谱副屏，页面可见期间阻止息屏；切到后台时浏览器会自动释放，回来后重新申请。
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    const requestWakeLock = async () => {
      try {
        wakeLock = await navigator.wakeLock?.request("screen");
      } catch {
        // 部分浏览器不支持 WakeLock 或页面不可见时忽略。
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        requestWakeLock();
      }
    };

    requestWakeLock();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      wakeLock?.release();
    };
  }, []);

  const panelContent = keyLabel !== null && (
    <>
      {mode !== "sheet" && <SampleNotice instrument={instrument} />}
      {mode === "preview" && (
        <PreviewPanel
          key={rangeKey}
          sheet={sheet}
          slice={slice}
          instrument={instrument}
          baseBpm={song.bpm}
          bpm={bpm}
          onBpmChange={setBpm}
          loop={loop}
          onLoopChange={setLoop}
          barRange={barRange}
          onSelectBar={selectBar}
          onClearBarRange={() => setBarRange(null)}
          keyLabel={keyLabel}
          landscape={isLandscape}
        />
      )}
      {mode === "wait" && (
        <WaitPanel
          key={rangeKey}
          sheet={sheet}
          slice={slice}
          instrument={instrument}
          barRange={barRange}
          onSelectBar={selectBar}
          onClearBarRange={() => setBarRange(null)}
          keyLabel={keyLabel}
          landscape={isLandscape}
        />
      )}
      {mode === "rhythm" && (
        <RhythmPanel
          key={rangeKey}
          sheet={sheet}
          slice={slice}
          instrument={instrument}
          baseBpm={song.bpm}
          bpm={bpm}
          onBpmChange={setBpm}
          barRange={barRange}
          onSelectBar={selectBar}
          onClearBarRange={() => setBarRange(null)}
          keyLabel={keyLabel}
          landscape={isLandscape}
        />
      )}
      {mode === "sheet" &&
        (isLandscape ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <SheetView
              sheet={sheet}
              activeNoteIndex={null}
              keyLabel={keyLabel}
              instrument={instrument}
              compact
              landscape
            />
          </div>
        ) : (
          <SheetView
            sheet={sheet}
            activeNoteIndex={null}
            keyLabel={keyLabel}
            instrument={instrument}
            compact
          />
        ))}
    </>
  );

  if (isLandscape) {
    return (
      <div
        className={`fixed z-40 flex flex-col overflow-hidden bg-[linear-gradient(180deg,#ffe9dc_0%,#ffe1ea_45%,#ece4ff_100%)] text-ink ${
          needsCssRotate
            ? "top-1/2 left-1/2 h-[100dvw] w-[100dvh] -translate-x-1/2 -translate-y-1/2 rotate-90 pl-[max(env(safe-area-inset-bottom),12px)] pr-[max(env(safe-area-inset-top),12px)]"
            : "inset-0 pl-[max(env(safe-area-inset-left),8px)] pr-[max(env(safe-area-inset-right),8px)] pb-[env(safe-area-inset-bottom)]"
        }`}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/75 bg-white/70 px-3 py-1.5 backdrop-blur-sm">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={exitLandscape}
              className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-black text-ink/75 ring-1 ring-[#f0d9c8] transition hover:bg-cream"
            >
              {t("player.exit")}
            </button>
            <span className="truncate text-sm font-black">{song.title}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-full bg-cream/90 p-0.5">
            {MODES.map((item) => (
              <button
                key={item.mode}
                type="button"
                onClick={() => setMode(item.mode)}
                className={`rounded-full px-2.5 py-1 text-xs font-black transition ${
                  mode === item.mode ? "bg-white text-ink shadow-[0_2px_0_#f0d9c8]" : "text-ink/55"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-cream/90 p-0.5">
            {KEY_LABEL_OPTIONS.map((option) => (
              <button
                key={option.keyLabel}
                type="button"
                title={option.description}
                aria-label={option.description}
                aria-pressed={keyLabel === option.keyLabel}
                onClick={() => changeKeyLabel(option.keyLabel)}
                className={`rounded-full px-2 py-1 text-[11px] font-black transition ${
                  keyLabel === option.keyLabel
                    ? "bg-white text-ink shadow-[0_1px_0_#f0d9c8]"
                    : "text-ink/45"
                }`}
              >
                {option.text}
              </button>
            ))}
          </div>
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col">{panelContent}</div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="grid flex-1 grid-cols-4 gap-1.5 rounded-[1.75rem] bg-white/50 p-1.5 ring-1 ring-white">
          {MODES.map((item) => (
            <button
              key={item.mode}
              type="button"
              onClick={() => setMode(item.mode)}
              className={`rounded-3xl px-2 py-2 text-center transition ${
                mode === item.mode ? "bg-white shadow-[0_3px_0_#f0d9c8]" : "text-ink/60"
              }`}
            >
              <div className="font-black">{item.label}</div>
              <div className="hidden text-xs font-semibold text-ink/50 sm:block">
                {item.description}
              </div>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-end gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={enterLandscape}
            className="inline-flex items-center gap-1 rounded-full bg-white/75 px-3 py-1.5 text-xs font-black text-[#d46f38] ring-1 ring-peach/45 transition hover:bg-white lg:hidden"
          >
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="1.5" y="4" width="13" height="8" rx="1.8" />
              <path d="M12.2 8h.01" />
            </svg>
            {t("player.landscape")}
          </button>
          <div className="flex items-center gap-1 rounded-full bg-white/50 p-1 ring-1 ring-white">
            {KEY_LABEL_OPTIONS.map((option) => (
              <button
                key={option.keyLabel}
                type="button"
                title={option.description}
                aria-label={option.description}
                aria-pressed={keyLabel === option.keyLabel}
                onClick={() => changeKeyLabel(option.keyLabel)}
                className={`rounded-full px-3 py-1.5 text-sm font-black tracking-wider transition ${
                  keyLabel === option.keyLabel ? "bg-white shadow-[0_2px_0_#f0d9c8]" : "text-ink/45"
                }`}
              >
                {option.text}
              </button>
            ))}
          </div>
        </div>
      </div>

      {panelContent}
    </div>
  );
}

interface PracticeRangeProps {
  sheet: ParsedSheet;
  slice: SheetSlice;
  instrument: InstrumentId;
  barRange: BarRange | null;
  onSelectBar: (barIndex: number) => void;
  onClearBarRange: () => void;
  keyLabel: KeyLabel;
  landscape: boolean;
}

interface TempoPanelProps extends PracticeRangeProps {
  baseBpm: number;
  bpm: number;
  onBpmChange: (bpm: number) => void;
}

function SpeedControl({
  baseBpm,
  bpm,
  onBpmChange,
  disabled,
  compact = false,
}: {
  baseBpm: number;
  bpm: number;
  onBpmChange: (bpm: number) => void;
  disabled: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const SPEED_PRESETS: { rate: number; label: string }[] = [
    { rate: 0.5, label: "0.5x" },
    { rate: 0.75, label: "0.75x" },
    { rate: 1, label: t("player.normal") },
  ];
  const minBpm = Math.min(30, bpmForRate(baseBpm, 0.5));
  const maxBpm = Math.max(160, Math.ceil((baseBpm * 1.25) / 5) * 5);

  return (
    <div className={`flex flex-wrap items-center gap-2 ${disabled ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-1 rounded-full bg-cream/90 p-0.5">
        {SPEED_PRESETS.map((preset) => {
          const targetBpm = bpmForRate(baseBpm, preset.rate);
          const active = bpm === targetBpm;
          return (
            <button
              key={preset.label}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onBpmChange(targetBpm)}
              className={`rounded-full px-2.5 py-1 text-xs font-black transition ${
                active ? "bg-white text-ink shadow-[0_2px_0_#f0d9c8]" : "text-ink/55 hover:text-ink"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      {!compact && (
        <label className="flex items-center gap-2">
          <input
            type="range"
            aria-label={t("player.tempo")}
            min={minBpm}
            max={maxBpm}
            step={1}
            value={bpm}
            disabled={disabled}
            onChange={(event) => onBpmChange(Number(event.target.value))}
            className="w-24 accent-peach sm:w-32"
          />
          <span className="w-16 text-sm font-black tabular-nums">{bpm} BPM</span>
        </label>
      )}
    </div>
  );
}

/** 选小节状态条：未选时给轻量提示，选中后展示起止小节并提供一键恢复全曲。 */
function BarRangeBar({
  barRange,
  hasNotes,
  onClear,
  compact = false,
}: {
  barRange: BarRange | null;
  hasNotes: boolean;
  onClear: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  if (barRange === null) {
    if (compact) {
      return null;
    }
    return <p className="mb-3 text-xs font-bold text-ink/45">{t("player.select")}</p>;
  }

  const [start, end] = barRange;
  const rangeText =
    start === end
      ? t("player.bar", { start: start + 1 })
      : t("player.bars", { start: start + 1, end: end + 1 });

  if (compact) {
    return (
      <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold">
        <span className="rounded-full bg-peach/15 px-2 py-0.5 font-black text-[#d46f38]">
          {rangeText}
        </span>
        <button
          type="button"
          onClick={onClear}
          className="rounded-full bg-white px-2 py-0.5 font-black text-ink/70 ring-1 ring-[#f0d9c8]"
        >
          {t("player.whole")}
        </button>
      </div>
    );
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
      <span className="rounded-full bg-peach/15 px-3 py-1 font-black text-[#d46f38]">
        {t("player.range")}
        {rangeText}
      </span>
      {!hasNotes && <span className="text-sakura">{t("player.silent")}</span>}
      {hasNotes && start === end && <span className="text-ink/45">{t("player.extend")}</span>}
      <button
        type="button"
        onClick={onClear}
        className="rounded-full bg-white/75 px-3 py-1 font-black text-ink/70 ring-1 ring-white transition hover:bg-white"
      >
        {t("player.reset")}
      </button>
    </div>
  );
}

function PreviewPanel({
  sheet,
  slice,
  instrument,
  baseBpm,
  bpm,
  onBpmChange,
  loop,
  onLoopChange,
  barRange,
  onSelectBar,
  onClearBarRange,
  keyLabel,
  landscape,
}: TempoPanelProps & { loop: boolean; onLoopChange: (loop: boolean) => void }) {
  const { t } = useTranslation();
  const preview = usePreview(slice, bpm, loop, instrument);
  const ready = useInstrumentSamples(instrument) === "ready";
  const hasNotes = slice.notes.length > 0;
  const controlRef = useRef<HTMLDivElement>(null);
  const controlVisible = useInViewport(controlRef, !landscape);

  // 桌面端快捷键：Space 切换播放/暂停/继续，Esc 停止。
  useEffect(() => {
    if (!ready || !hasNotes) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isEditableEventTarget(event.target) ||
        document.querySelector("dialog[open]") !== null
      ) {
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        if (preview.status === "playing") {
          preview.pause();
        } else if (preview.status === "paused") {
          void preview.resume();
        } else {
          void preview.start();
        }
      } else if (event.code === "Escape" && preview.status !== "idle") {
        event.preventDefault();
        preview.stop();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasNotes, preview, ready]);

  const sheetNode = (
    <SheetView
      sheet={sheet}
      activeNoteIndex={preview.activeNoteIndex}
      keyLabel={keyLabel}
      instrument={instrument}
      compact={false}
      landscape={landscape}
      barRange={barRange}
      onSelectBar={onSelectBar}
    />
  );

  const keyPadNode = (
    <KeyPad
      onPress={(key) => void pressKeyTone(key, instrument)}
      onRelease={(key) => void releaseKeyTone(key, instrument)}
      keyLabel={keyLabel}
      instrument={instrument}
      landscape={landscape}
      hintKey={preview.activeNoteIndex === null ? null : sheet.notes[preview.activeNoteIndex].key}
    />
  );

  if (landscape) {
    return (
      <>
        <div className={LANDSCAPE_CONTROL_BAR}>
          <div className="flex items-center gap-2">
            {preview.status === "playing" ? (
              <>
                <button
                  type="button"
                  onClick={preview.pause}
                  className={`${COMPACT_PRIMARY_BUTTON} inline-flex items-center gap-1.5`}
                >
                  <PauseIcon />
                  {t("player.pause")}
                </button>
                <button type="button" onClick={preview.stop} className={COMPACT_SECONDARY_BUTTON}>
                  {t("player.stop")}
                </button>
              </>
            ) : preview.status === "paused" ? (
              <>
                <button type="button" onClick={preview.resume} className={COMPACT_PRIMARY_BUTTON}>
                  {t("player.resume")}
                </button>
                <button type="button" onClick={preview.stop} className={COMPACT_SECONDARY_BUTTON}>
                  {t("player.stop")}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!ready || !hasNotes}
                onClick={preview.start}
                className={COMPACT_PRIMARY_BUTTON}
              >
                {t("player.play")}
              </button>
            )}
            <SpeedControl
              baseBpm={baseBpm}
              bpm={bpm}
              onBpmChange={onBpmChange}
              disabled={preview.playing}
              compact
            />
            <label
              className={`flex items-center gap-1.5 text-xs font-bold ${preview.playing ? "opacity-50" : ""}`}
            >
              <input
                type="checkbox"
                checked={loop}
                disabled={preview.playing}
                onChange={(event) => onLoopChange(event.target.checked)}
                className="size-3.5 accent-peach"
              />
              <span>{t("player.loop")}</span>
            </label>
          </div>
          <BarRangeBar barRange={barRange} hasNotes={hasNotes} onClear={onClearBarRange} compact />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">{sheetNode}</div>
        {keyPadNode}
      </>
    );
  }

  return (
    <>
      <div ref={controlRef} className={CONTROL_CARD}>
        <div className="flex items-center gap-2">
          {preview.status === "playing" ? (
            <>
              <button
                type="button"
                onClick={preview.pause}
                className={`${PRIMARY_BUTTON} inline-flex items-center gap-2`}
              >
                <PauseIcon />
                {t("player.pause")}
              </button>
              <button type="button" onClick={preview.stop} className={SECONDARY_BUTTON}>
                {t("player.stop")}
              </button>
            </>
          ) : preview.status === "paused" ? (
            <>
              <button type="button" onClick={preview.resume} className={PRIMARY_BUTTON}>
                {t("player.resume")}
              </button>
              <button type="button" onClick={preview.stop} className={SECONDARY_BUTTON}>
                {t("player.stop")}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={!ready || !hasNotes}
              onClick={preview.start}
              className={PRIMARY_BUTTON}
            >
              {t("player.play")}
            </button>
          )}
        </div>
        <SpeedControl
          baseBpm={baseBpm}
          bpm={bpm}
          onBpmChange={onBpmChange}
          disabled={preview.playing}
        />
        <label className={`flex items-center gap-2 ${preview.playing ? "opacity-50" : ""}`}>
          <input
            type="checkbox"
            checked={loop}
            disabled={preview.playing}
            onChange={(event) => onLoopChange(event.target.checked)}
            className="size-4 accent-peach"
          />
          <span className="text-sm font-bold">{t("player.repeat")}</span>
        </label>
      </div>
      {!controlVisible && preview.status !== "idle" && (
        <section
          aria-label={preview.playing ? t("player.playing") : t("player.paused")}
          className="fixed top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/92 px-3 py-1.5 shadow-[0_8px_24px_rgba(98,79,104,0.16)] ring-1 ring-[#f0d9c8] backdrop-blur-md"
        >
          <span
            aria-hidden
            className={`size-2 rounded-full ${preview.playing ? "animate-pulse bg-peach" : "bg-ink/30"}`}
          />
          <span className="hidden text-xs font-bold text-ink/65 sm:inline">
            {preview.playing ? t("player.playing") : t("player.paused")}
          </span>
          {preview.playing ? (
            <button
              type="button"
              onClick={preview.pause}
              className={`${COMPACT_PRIMARY_BUTTON} inline-flex items-center gap-1.5`}
            >
              <PauseIcon />
              {t("player.pause")}
            </button>
          ) : (
            <button type="button" onClick={preview.resume} className={COMPACT_PRIMARY_BUTTON}>
              {t("player.resume")}
            </button>
          )}
          <button type="button" onClick={preview.stop} className={COMPACT_SECONDARY_BUTTON}>
            {t("player.stop")}
          </button>
        </section>
      )}
      <BarRangeBar barRange={barRange} hasNotes={hasNotes} onClear={onClearBarRange} />
      {sheetNode}
      {keyPadNode}
    </>
  );
}

function WaitPanel({
  sheet,
  slice,
  instrument,
  barRange,
  onSelectBar,
  onClearBarRange,
  keyLabel,
  landscape,
}: PracticeRangeProps) {
  const { t } = useTranslation();
  const practice = useWaitPractice(slice.notes);
  const hasNotes = slice.notes.length > 0;
  const currentNote = practice.finished ? null : slice.notes[practice.nextIndex];
  const expectedKey = currentNote === null ? null : currentNote.key;

  const noteMarks: (NoteMark | null)[] = sheet.notes.map(() => null);
  for (let index = 0; index < practice.nextIndex; index += 1) {
    noteMarks[slice.notes[index].originalIndex] = "done";
  }

  /** 按当前乐器和标注方式描述一个键，例如「J（sol）」、「5（sol）」或「A（C）」、「C」。 */
  function describeKey(key: NoteKey) {
    const spec = getInstrumentKeySpec(instrument, key);
    if (keyLabel === "keyboard") {
      return `${spec.key}（${spec.soundName}）`;
    }
    return spec.mobileSubLabel === null
      ? spec.mobileLabel
      : `${spec.mobileLabel}（${spec.mobileSubLabel}）`;
  }

  const sheetNode = (
    <SheetView
      sheet={sheet}
      activeNoteIndex={currentNote === null ? null : currentNote.originalIndex}
      noteMarks={noteMarks}
      keyLabel={keyLabel}
      instrument={instrument}
      compact={false}
      landscape={landscape}
      barRange={barRange}
      onSelectBar={onSelectBar}
    />
  );

  const keyPadNode = (
    <KeyPad
      onPress={(key) => {
        void pressKeyTone(key, instrument);
        practice.press(key);
      }}
      onRelease={(key) => void releaseKeyTone(key, instrument)}
      hintKey={expectedKey}
      keyLabel={keyLabel}
      instrument={instrument}
      landscape={landscape}
    />
  );

  if (landscape) {
    return (
      <>
        <div className={LANDSCAPE_CONTROL_BAR}>
          <div className="flex min-w-0 items-center gap-2 text-xs font-bold">
            <button type="button" onClick={practice.restart} className={COMPACT_SECONDARY_BUTTON}>
              {t("player.restart")}
            </button>
            <span className="shrink-0 text-ink/60 tabular-nums">
              {practice.nextIndex}/{slice.notes.length} {t("player.errors")} {practice.mistakes}
            </span>
            <span className="truncate">
              {!hasNotes && <span className="text-sakura">{t("player.empty")}</span>}
              {hasNotes && practice.finished && (
                <span className="text-peach">{t("player.done")}</span>
              )}
              {hasNotes && !practice.finished && practice.wrongKey !== null && (
                <span className="text-sakura">
                  {t("player.wrong", {
                    played: describeKey(practice.wrongKey),
                    target: describeKey(expectedKey!),
                  })}
                </span>
              )}
            </span>
          </div>
          <BarRangeBar barRange={barRange} hasNotes={hasNotes} onClear={onClearBarRange} compact />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">{sheetNode}</div>
        {keyPadNode}
      </>
    );
  }

  return (
    <>
      <div className={CONTROL_CARD}>
        <button type="button" onClick={practice.restart} className={SECONDARY_BUTTON}>
          {t("player.restart")}
        </button>
        <div className="text-sm font-bold text-ink/60">
          {t("player.progress")}{" "}
          <span className="font-black text-ink tabular-nums">
            {practice.nextIndex} / {slice.notes.length}
          </span>
          <span className="mx-2 text-ink/25">·</span>
          {t("player.mistakes")}{" "}
          <span className="font-black text-ink tabular-nums">{practice.mistakes}</span>
        </div>
        <div className="text-sm font-bold">
          {!hasNotes && <span className="text-sakura">{t("player.noNotes")}</span>}
          {hasNotes && practice.finished && (
            <span className="text-peach">{t("player.finished")}</span>
          )}
          {hasNotes && !practice.finished && practice.wrongKey !== null && (
            <span className="text-sakura">
              {t("player.wrong", {
                played: describeKey(practice.wrongKey),
                target: describeKey(expectedKey!),
              })}
            </span>
          )}
          {hasNotes && !practice.finished && practice.wrongKey === null && (
            <span className="text-ink/50">{t("player.follow")}</span>
          )}
        </div>
      </div>
      <BarRangeBar barRange={barRange} hasNotes={hasNotes} onClear={onClearBarRange} />
      {sheetNode}
      {keyPadNode}
    </>
  );
}

function RhythmPanel({
  sheet,
  slice,
  instrument,
  baseBpm,
  bpm,
  onBpmChange,
  barRange,
  onSelectBar,
  onClearBarRange,
  keyLabel,
  landscape,
}: TempoPanelProps) {
  const { t } = useTranslation();
  const rhythm = useRhythmPractice(slice, bpm);
  const ready = useInstrumentSamples(instrument) === "ready";
  const hasNotes = slice.notes.length > 0;
  const controlRef = useRef<HTMLDivElement>(null);
  const controlVisible = useInViewport(controlRef, !landscape);

  useEffect(() => {
    if (rhythm.phase !== "playing") {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.code === "Escape" &&
        !isEditableEventTarget(event.target) &&
        document.querySelector("dialog[open]") === null
      ) {
        event.preventDefault();
        rhythm.stop();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [rhythm]);
  const counts = {
    perfect: rhythm.judgments.filter((judgment) => judgment === "perfect").length,
    good: rhythm.judgments.filter((judgment) => judgment === "good").length,
    miss: rhythm.judgments.filter((judgment) => judgment === "miss").length,
  };
  const cursorBeat = rhythm.cursorBeat;
  const activeSliceIndex =
    cursorBeat === null || cursorBeat < 0
      ? -1
      : slice.notes.findIndex(
          (note) => cursorBeat >= note.start && cursorBeat < note.start + note.duration,
        );
  const hintIndex =
    rhythm.judgments[activeSliceIndex] === null ? activeSliceIndex : rhythm.judgments.indexOf(null);
  // 准算 1 分、还行算 0.6 分，按得分率给 1–3 颗星。
  const score = hasNotes ? (counts.perfect + counts.good * 0.6) / slice.notes.length : 0;
  const stars = score >= 0.9 ? 3 : score >= 0.6 ? 2 : 1;

  const noteMarks: (NoteMark | null)[] = sheet.notes.map(() => null);
  slice.notes.forEach((note, index) => {
    noteMarks[note.originalIndex] = rhythm.judgments[index] ?? null;
  });

  const countdownNode = cursorBeat !== null && cursorBeat < 0 && (
    <div
      className={`pointer-events-none ${
        landscape ? "absolute" : "fixed"
      } inset-0 z-20 grid place-items-center`}
    >
      <div
        key={Math.ceil(-cursorBeat)}
        className="grid size-24 animate-pop place-items-center rounded-full bg-white/90 text-5xl font-black text-peach shadow-[0_6px_0_#f0d9c8] sm:size-28 sm:text-6xl"
      >
        {Math.ceil(-cursorBeat)}
      </div>
    </div>
  );

  const sheetNode = (
    <SheetView
      sheet={sheet}
      activeNoteIndex={activeSliceIndex === -1 ? null : slice.notes[activeSliceIndex].originalIndex}
      instantHighlight
      noteMarks={noteMarks}
      keyLabel={keyLabel}
      instrument={instrument}
      compact={false}
      landscape={landscape}
      barRange={barRange}
      onSelectBar={onSelectBar}
    />
  );

  const keyPadNode = (
    <KeyPad
      onPress={(key) => {
        void pressKeyTone(key, instrument);
        rhythm.press(key);
      }}
      onRelease={(key) => void releaseKeyTone(key, instrument)}
      hintKey={
        rhythm.phase === "playing" && hintIndex !== -1 ? slice.notes[hintIndex].key : null
      }
      keyLabel={keyLabel}
      instrument={instrument}
      landscape={landscape}
    />
  );

  if (landscape) {
    return (
      <>
        <div className={LANDSCAPE_CONTROL_BAR}>
          <div className="flex items-center gap-2">
            {rhythm.phase === "playing" ? (
              <button type="button" onClick={rhythm.stop} className={COMPACT_SECONDARY_BUTTON}>
                {t("player.stop")}
              </button>
            ) : (
              <button
                type="button"
                disabled={!ready || !hasNotes}
                onClick={rhythm.start}
                className={COMPACT_PRIMARY_BUTTON}
              >
                {rhythm.phase === "finished" ? t("player.again") : t("player.start")}
              </button>
            )}
            <SpeedControl
              baseBpm={baseBpm}
              bpm={bpm}
              onBpmChange={onBpmChange}
              disabled={rhythm.phase === "playing"}
              compact
            />
            <div className="flex gap-1.5 text-[11px] font-black tabular-nums">
              <span className="rounded-full bg-sunny/60 px-2 py-0.5">
                {t("player.perfect")} {counts.perfect}
              </span>
              <span className="rounded-full bg-mint/50 px-2 py-0.5">
                {t("player.good")} {counts.good}
              </span>
              <span className="rounded-full bg-[#f6d6de] px-2 py-0.5 text-ink/60">
                {t("player.miss")} {counts.miss}
              </span>
            </div>
            {rhythm.phase === "finished" && (
              <span className="flex items-center">
                {[1, 2, 3].map((star) => (
                  <StarIcon key={star} className="size-4" filled={star <= stars} />
                ))}
              </span>
            )}
          </div>
          <BarRangeBar barRange={barRange} hasNotes={hasNotes} onClear={onClearBarRange} compact />
        </div>
        {countdownNode}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">{sheetNode}</div>
        {keyPadNode}
      </>
    );
  }

  return (
    <>
      <div ref={controlRef} className={CONTROL_CARD}>
        {rhythm.phase === "playing" ? (
          <button type="button" onClick={rhythm.stop} className={SECONDARY_BUTTON}>
            {t("player.stop")}
          </button>
        ) : (
          <button
            type="button"
            disabled={!ready || !hasNotes}
            onClick={rhythm.start}
            className={PRIMARY_BUTTON}
          >
            {rhythm.phase === "finished" ? t("player.retry") : t("player.start")}
          </button>
        )}
        <SpeedControl
          baseBpm={baseBpm}
          bpm={bpm}
          onBpmChange={onBpmChange}
          disabled={rhythm.phase === "playing"}
        />
        <div className="flex gap-3 text-sm font-black tabular-nums">
          <span className="rounded-full bg-sunny/60 px-3 py-1">
            {t("player.perfect")} {counts.perfect}
          </span>
          <span className="rounded-full bg-mint/50 px-3 py-1">
            {t("player.good")} {counts.good}
          </span>
          <span className="rounded-full bg-[#f6d6de] px-3 py-1 text-ink/60">
            {t("player.miss")} {counts.miss}
          </span>
        </div>
      </div>
      {!controlVisible && rhythm.phase === "playing" && (
        <section
          aria-label={t("player.rhythm")}
          className="fixed top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/92 px-3 py-1.5 shadow-[0_8px_24px_rgba(98,79,104,0.16)] ring-1 ring-[#f0d9c8] backdrop-blur-md"
        >
          <span aria-hidden className="size-2 animate-pulse rounded-full bg-peach" />
          <span className="text-xs font-bold text-ink/65">{t("player.rhythm")}</span>
          <button type="button" onClick={rhythm.stop} className={COMPACT_SECONDARY_BUTTON}>
            {t("player.stop")}
          </button>
        </section>
      )}

      {rhythm.phase === "idle" && (
        <p className="mb-3 text-sm font-bold text-ink/50">{t("player.countIn")}</p>
      )}
      {rhythm.phase === "finished" && (
        <div className="mb-4 flex animate-pop items-center gap-3 rounded-3xl bg-white/80 p-4 ring-1 ring-white">
          <div className="flex">
            {[1, 2, 3].map((star) => (
              <StarIcon key={star} className="size-9" filled={star <= stars} />
            ))}
          </div>
          <div className="font-black">
            {stars === 3
              ? t("player.excellent")
              : stars === 2
                ? t("player.nice")
                : t("player.practice")}
          </div>
        </div>
      )}

      <BarRangeBar barRange={barRange} hasNotes={hasNotes} onClear={onClearBarRange} />
      {countdownNode}
      {sheetNode}
      {keyPadNode}
    </>
  );
}
