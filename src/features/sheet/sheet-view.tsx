"use client";

import { useEffect, useRef } from "react";
import {
  type KeyLabel,
  NOTE_KEYS,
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
  noteMarks?: (NoteMark | null)[];
  keyLabel: KeyLabel;
  /** 紧凑排版：格子更矮、一行放更多小节，只显示主标注，用于手机平板当副屏看谱。 */
  compact: boolean;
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
  noteMarks,
  keyLabel,
  compact,
}: SheetViewProps) {
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);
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

  return (
    <div
      className={compact ? "grid grid-cols-2 gap-2 md:grid-cols-4" : "grid gap-3 sm:grid-cols-2"}
    >
      {sheet.bars.map((bar, barIndex) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: 小节顺序固定，序号就是身份
          key={barIndex}
          ref={(element) => {
            barRefs.current[barIndex] = element;
          }}
          className={`scroll-mt-6 scroll-mb-52 ring-1 transition-colors ${
            compact ? "rounded-xl p-1" : "rounded-2xl p-2"
          } ${barIndex === activeBarIndex ? "bg-white/90 ring-peach/40" : "bg-white/55 ring-white"}`}
        >
          <div
            className={`pl-1 font-bold text-ink/35 ${compact ? "text-[9px] leading-3" : "mb-1 text-[10px]"}`}
          >
            {barIndex + 1}
          </div>
          <div className={`flex ${compact ? "gap-1" : "gap-1.5"}`}>
            {bar.map((beat, beatIndex) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 拍的顺序固定
              <div key={beatIndex} className={`flex flex-1 ${compact ? "gap-px" : "gap-0.5"}`}>
                {beat.map((step, stepIndex) => (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: 格子的顺序固定
                    key={stepIndex}
                    className={`flex min-w-0 flex-1 flex-col items-center justify-center transition-all duration-100 ${
                      compact ? "h-9 rounded-md" : "h-14 rounded-xl"
                    } ${stepClassName(step)}`}
                  >
                    {step.symbol === "-" && (
                      <span
                        className={`w-3/5 rounded-full bg-current opacity-30 ${compact ? "h-1" : "h-1.5"}`}
                      />
                    )}
                    {step.symbol === "0" && (
                      <span
                        className={`rounded-full border-current opacity-30 ${compact ? "size-1.5 border" : "size-2.5 border-2"}`}
                      />
                    )}
                    {step.symbol !== "-" && step.symbol !== "0" && (
                      <NoteLabel symbol={step.symbol} keyLabel={keyLabel} compact={compact} />
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 一个音的标注：主标注按 keyLabel 显示字母或数字，非紧凑时下方附上次要标注。 */
function NoteLabel({
  symbol,
  keyLabel,
  compact,
}: {
  symbol: NoteKey;
  keyLabel: KeyLabel;
  compact: boolean;
}) {
  const noteKey = NOTE_KEYS.find((item) => item.key === symbol)!;
  return (
    <>
      <span className={`leading-none font-black ${compact ? "text-sm" : "text-lg"}`}>
        {keyLabel === "keyboard" ? noteKey.key : noteKey.degree}
      </span>
      {!compact && (
        <span className="mt-1 text-[10px] leading-none font-bold opacity-55">
          {keyLabel === "keyboard" ? noteKey.degree : noteKey.solfege}
        </span>
      )}
    </>
  );
}
