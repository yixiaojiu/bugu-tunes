import { memo, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { KeyLabel } from "@/features/sheet/notation";
import { NoteLabel } from "@/features/sheet/sheet-view";
import { type alignParts, beatLines } from "./ensemble";

export const EnsembleSheet = memo(function EnsembleSheet({
  parts,
  keyLabel,
  landscape,
  onFrame,
}: {
  parts: ReturnType<typeof alignParts>;
  keyLabel: KeyLabel;
  landscape: boolean;
  onFrame: RefObject<((beat: number | null) => void) | null>;
}) {
  const { t } = useTranslation();
  const viewport = useRef<HTMLDivElement>(null);
  const [beatsPerLine, setBeatsPerLine] = useState(4);
  const position = useRef<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      setBeatsPerLine(width >= 500 ? 8 : 4);
    });
    observer.observe(viewport.current!);
    return () => observer.disconnect();
  }, []);
  const lines = useMemo(
    () => parts.map(({ sheet, start }) => beatLines(sheet, start, beatsPerLine)),
    [parts, beatsPerLine],
  );
  const lineStarts = Array.from(
    { length: Math.max(...lines.map((part) => part.length)) },
    (_, index) => index * beatsPerLine,
  );
  // 音频帧只移动当前行的指针并更新两个高亮，不让整首谱随帧重绘。
  useEffect(() => {
    const box = viewport.current!;
    let current = -1;
    let row: HTMLElement | undefined;
    let cells: NodeListOf<HTMLElement>[] = [];
    const active: (HTMLElement | null)[] = [null, null];
    function follow(beat: number | null) {
      position.current = beat;
      const index = beat === null ? -1 : Math.floor(beat / beatsPerLine);
      if (index !== current) {
        row?.removeAttribute("data-current");
        current = index;
        row = box.children[index] as HTMLElement | undefined;
        if (row) {
          cells = lines.map((_, part) =>
            row!.querySelectorAll<HTMLElement>(`[data-part="${part}"]`),
          );
          row.dataset.current = "true";
          if (
            row.offsetTop < box.scrollTop ||
            row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight
          ) {
            box.scrollTo({ top: row.offsetTop, behavior: "instant" });
          }
        }
      }
      if (row && beat !== null)
        row.style.setProperty("--playhead", `${(beat / beatsPerLine - index) * 100}%`);
      for (const [part, rows] of lines.entries()) {
        const cell =
          beat === null
            ? -1
            : rows[index]?.findIndex((item) => item.start <= beat && beat < item.end);
        const element = cell !== undefined && cell >= 0 ? cells[part][cell] : null;
        if (active[part] === element) continue;
        active[part]?.removeAttribute("data-playing");
        element?.setAttribute("data-playing", "true");
        active[part] = element;
      }
    }
    follow(position.current);
    onFrame.current = follow;
    return () => {
      row?.removeAttribute("data-current");
      for (const item of active) item?.removeAttribute("data-playing");
      onFrame.current = null;
    };
  }, [onFrame, beatsPerLine, lines]);

  return (
    <div
      ref={viewport}
      className={`relative space-y-3 overflow-y-auto overscroll-contain p-1 ${landscape ? "min-h-0 flex-1" : "max-h-[max(19rem,62dvh)]"}`}
    >
      {lineStarts.map((lineStart, row) => (
        <div
          key={lineStart}
          data-line={row}
          className={`group relative grid rounded-3xl bg-white/60 ring-1 ring-white data-[current=true]:bg-white/90 data-[current=true]:ring-peach/60 ${landscape ? "gap-0.5 py-1.5 pr-2" : "gap-1 py-3 pr-3"}`}
        >
          {parts.map(({ instrument }, part) => {
            const label = part === 0 ? "A" : "B";
            return (
              <div key={label} className="flex items-center">
                <span className="flex w-10 shrink-0 flex-col items-center justify-center pt-3 sm:w-22">
                  <span
                    className={`flex size-6 items-center justify-center rounded-full text-xs font-black ${part === 0 ? "bg-sky/35 text-[#2a649c]" : "bg-peach/35 text-[#a45120]"}`}
                  >
                    {label}
                  </span>
                  <span className="mt-0.5 text-[11px] font-bold text-ink/60 max-sm:sr-only">
                    {t(`${instrument}.name`)}
                  </span>
                </span>
                <span
                  className={`relative mt-4 flex-1 rounded-lg bg-ink/[.03] ${landscape ? "h-9" : "h-11 sm:h-14"}`}
                >
                  {lines[part][row]?.map(({ start, end, symbol, bar }) => (
                    <span
                      key={start}
                      style={{
                        left: `${((start - lineStart) / beatsPerLine) * 100}%`,
                        width: `${((end - start) / beatsPerLine) * 100}%`,
                      }}
                      className="absolute inset-y-0 px-px sm:px-0.5"
                    >
                      {bar !== undefined && (
                        <span className="absolute -top-4 left-0.5 flex items-center gap-1 text-[10px] leading-4 font-black text-ink/50">
                          <span className="h-2 w-0.5 rounded-full bg-current opacity-60" />
                          {bar}
                        </span>
                      )}
                      <span
                        data-part={part}
                        className={`flex size-full flex-col items-center justify-center overflow-hidden rounded-lg bg-cream font-black ring-1 ring-white/90 ${part === 0 ? "data-[playing=true]:bg-sky" : "data-[playing=true]:bg-peach"}`}
                      >
                        {symbol === "-" ? (
                          <span className="h-1 w-1/2 rounded-full bg-current opacity-30" />
                        ) : symbol === "0" ? (
                          <span className="size-2 rounded-full border-2 border-current opacity-30" />
                        ) : (
                          <NoteLabel
                            symbol={symbol}
                            keyLabel={keyLabel}
                            instrument={instrument}
                            compact={landscape || end - start < 0.5}
                          />
                        )}
                      </span>
                    </span>
                  ))}
                  <span
                    className="pointer-events-none absolute inset-y-0 hidden w-0.5 rounded-full bg-ink/40 group-data-[current=true]:block"
                    style={{ left: "var(--playhead)" }}
                  />
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
});
