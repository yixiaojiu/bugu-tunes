"use client";

import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  type BarRange,
  DEFAULT_INSTRUMENT,
  getInstrumentKeySpec,
  type InstrumentId,
  type KeyLabel,
  type NoteKey,
  type ParsedSheet,
  type SheetStep,
} from "@/features/sheet/notation";
import type { Judgment } from "@/features/sheet/use-rhythm-practice";

/** 音符在谱面上的状态：等待模式里已弹过为 done，节奏模式里为判定结果。 */
export type NoteMark = "done" | Judgment;

interface SheetViewProps {
  sheet: ParsedSheet;
  activeNoteIndex: number | null;
  instantHighlight?: boolean;
  noteMarks?: (NoteMark | null)[];
  keyLabel: KeyLabel;
  /** 当前乐器，决定音符格子的主/副标注（竖笛数字唱名或吉他和弦名）。 */
  instrument?: InstrumentId;
  /** 紧凑排版：格子更矮、一行放更多小节，只显示主标注，用于手机平板当副屏看谱。 */
  compact: boolean;
  /** 横屏沉浸练习排版：一行排 3–4 个小节、格子高度更省纵向空间，让谱面与 7 键同屏清晰可见。 */
  landscape?: boolean;
  /** 当前选中的练习小节区间；为 null 或未传时表示全曲。 */
  barRange?: BarRange | null;
  /** 传入后小节可点击选择，用于试听 / 跟弹 / 节奏的局部练习。 */
  onTilePress?: (indices: number[]) => void;
  onSelectBar?: (barIndex: number) => void;
}

const MARK_CLASSES: Record<NoteMark, string> = {
  done: "bg-white/40 text-ink/30",
  perfect: "bg-sunny/70 text-ink",
  good: "bg-mint/55 text-ink",
  miss: "bg-[#f6d6de] text-ink/35",
};

/** 按小节排列的按键谱，高亮当前音，并在当前小节离开视野时自动滚动。 */
export function SheetView({
  sheet,
  activeNoteIndex,
  instantHighlight,
  noteMarks,
  keyLabel,
  instrument = DEFAULT_INSTRUMENT,
  compact,
  landscape = false,
  barRange = null,
  onTilePress,
  onSelectBar,
}: SheetViewProps) {
  const { t } = useTranslation();
  const barRefs = useRef<(HTMLElement | null)[]>([]);
  const activeBarIndex = activeNoteIndex === null ? null : sheet.notes[activeNoteIndex].barIndex;

  useEffect(() => {
    if (activeBarIndex !== null) {
      barRefs.current[activeBarIndex]!.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeBarIndex]);

  function stepClassName(step: SheetStep) {
    if (step.noteIndex !== null && step.noteIndex === activeNoteIndex) {
      return step.symbol === "-"
        ? "bg-peach/35 text-ink"
        : "scale-105 bg-peach text-white shadow-[0_3px_0_#e07f4a]";
    }
    const mark = step.noteIndex === null ? null : (noteMarks?.[step.noteIndex] ?? null);
    return mark === null ? "bg-cream/90 text-ink" : MARK_CLASSES[mark];
  }

  function barCardClassName(barIndex: number) {
    const isActive = barIndex === activeBarIndex;
    const isSelected = barRange !== null && barIndex >= barRange[0] && barIndex <= barRange[1];
    const isDimmed = barRange !== null && !isSelected;

    if (isActive) {
      return isSelected ? "bg-white/95 ring-2 ring-peach" : "bg-white/90 ring-peach/40";
    }
    if (isSelected) {
      return "bg-white/80 ring-2 ring-peach/65";
    }
    if (isDimmed) {
      return "bg-white/40 ring-white/70 opacity-45 hover:opacity-80";
    }
    return onSelectBar !== undefined
      ? "bg-white/55 ring-white hover:bg-white/80 hover:ring-peach/50"
      : "bg-white/55 ring-white";
  }

  const dense = compact || landscape;

  /** 超长小节（如手打谱里单小节 7–15 拍）自动跨列，避免单个音符格子被挤扁。 */
  function barSpanClassName(beatCount: number) {
    if (landscape) {
      if (beatCount > 10) return "col-span-4";
      if (beatCount > 6) return "col-span-2";
      return "";
    }
    if (compact) {
      if (beatCount > 10) return "col-span-2 md:col-span-4";
      if (beatCount > 6) return "col-span-2";
      return "";
    }
    return beatCount > 6 ? "sm:col-span-2" : "";
  }

  return (
    <div
      className={
        landscape
          ? "grid grid-cols-4 gap-2"
          : compact
            ? "grid grid-cols-2 gap-2 md:grid-cols-4"
            : "grid gap-3 sm:grid-cols-2"
      }
    >
      {sheet.bars.map((bar, barIndex) => {
        const isSelected = barRange !== null && barIndex >= barRange[0] && barIndex <= barRange[1];
        const wrapBeats = bar.length > 8;
        const cardClassName = `block w-full text-left ring-1 transition ${barSpanClassName(bar.length)} ${
          landscape ? "scroll-mt-2 scroll-mb-2 rounded-xl p-1.5" : "scroll-mt-6 scroll-mb-52"
        } ${compact ? "rounded-xl p-1" : landscape ? "" : "rounded-2xl p-2"} ${barCardClassName(barIndex)}`;
        const barContent = (
          <>
            <span
              className={`block pl-1 font-bold ${
                isSelected ? "text-peach" : "text-ink/35"
              } ${dense ? "mb-0.5 text-[9px] leading-3" : "mb-1 text-[10px]"}`}
            >
              {barIndex + 1}
            </span>
            <span className={`flex ${wrapBeats ? "flex-wrap" : ""} ${dense ? "gap-1" : "gap-1.5"}`}>
              {bar.map((beat, beatIndex) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: 拍的顺序固定
                  key={beatIndex}
                  className={`flex ${wrapBeats ? (dense ? "min-w-10 flex-1 basis-12" : "min-w-12 flex-1 basis-16") : "flex-1"} ${dense ? "gap-px" : "gap-0.5"}`}
                >
                  {beat.map((step, stepIndex) => (
                    <span
                      // biome-ignore lint/suspicious/noArrayIndexKey: 格子的顺序固定
                      key={stepIndex}
                      className={`flex min-w-0 flex-1 flex-col items-center justify-center ${
                        instantHighlight ? "" : "transition-all duration-100"
                      } ${
                        landscape
                          ? "h-10 rounded-lg"
                          : compact
                            ? "h-9 rounded-md"
                            : "h-14 rounded-xl"
                      } ${stepClassName(step)}`}
                    >
                      {step.symbol === "-" && (
                        <span
                          className={`w-3/5 rounded-full bg-current opacity-30 ${dense ? "h-1" : "h-1.5"}`}
                        />
                      )}
                      {step.symbol === "0" && (
                        <span
                          className={`rounded-full border-current opacity-30 ${dense ? "size-1.5 border" : "size-2.5 border-2"}`}
                        />
                      )}
                      {step.symbol !== "-" &&
                        step.symbol !== "0" &&
                        (instrument === "music_tiles" && step.noteIndex !== null ? (
                          <button
                            type="button"
                            disabled={!onTilePress}
                            onClick={() => {
                              const index = step.noteIndex!;
                              onTilePress?.(
                                step.secondNoteIndex === undefined
                                  ? [index]
                                  : [index, step.secondNoteIndex],
                              );
                            }}
                            className="flex size-full flex-col items-center justify-center rounded-lg enabled:active:bg-sunny/70"
                          >
                            {[step.noteIndex, step.secondNoteIndex].map(
                              (index) =>
                                index !== undefined && (
                                  <span
                                    key={index}
                                    className={
                                      step.secondNoteIndex === undefined
                                        ? "relative font-black"
                                        : "relative font-black text-base leading-5"
                                    }
                                  >
                                    {sheet.notes[index].octave === 1 && (
                                      <span className="absolute top-0 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current" />
                                    )}
                                    {sheet.notes[index].degree}
                                  </span>
                                ),
                            )}
                          </button>
                        ) : (
                          <NoteLabel
                            symbol={step.symbol}
                            keyLabel={keyLabel}
                            instrument={instrument}
                            compact={dense}
                          />
                        ))}
                    </span>
                  ))}
                </span>
              ))}
            </span>
          </>
        );

        if (onSelectBar !== undefined) {
          return (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: 小节顺序固定，序号就是身份
              key={barIndex}
              type="button"
              ref={(element) => {
                barRefs.current[barIndex] = element;
              }}
              aria-pressed={isSelected}
              aria-label={t("sheet.selectBar", { bar: barIndex + 1 })}
              onClick={() => onSelectBar(barIndex)}
              className={`cursor-pointer select-none ${cardClassName}`}
            >
              {barContent}
            </button>
          );
        }

        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: 小节顺序固定，序号就是身份
            key={barIndex}
            ref={(element) => {
              barRefs.current[barIndex] = element;
            }}
            className={cardClassName}
          >
            {barContent}
          </div>
        );
      })}
    </div>
  );
}

/** 一个音或和弦的标注：主标注按 keyLabel 和乐器显示，非紧凑时下方附上次要标注。 */
export function NoteLabel({
  symbol,
  keyLabel,
  instrument,
  compact,
}: {
  symbol: NoteKey;
  keyLabel: KeyLabel;
  instrument: InstrumentId;
  compact: boolean;
}) {
  const spec = getInstrumentKeySpec(instrument, symbol);
  const primary = keyLabel === "keyboard" ? spec.key : spec.mobileLabel;
  const secondary = keyLabel === "keyboard" ? spec.keyboardSubLabel : spec.mobileSubLabel;
  const wide = primary.length > 1;
  return (
    <>
      <span
        className={`leading-none font-black ${
          wide ? (compact ? "text-xs" : "text-base") : compact ? "text-sm" : "text-lg"
        }`}
      >
        {primary}
      </span>
      {!compact && secondary !== null && (
        <span className="mt-1 text-[10px] leading-none font-bold opacity-55">{secondary}</span>
      )}
    </>
  );
}
