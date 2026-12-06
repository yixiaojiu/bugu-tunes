import { useEffect, useRef, useState } from "react";
import { playTone, prepareAudio } from "@/features/sheet/audio";
import type { ParsedSheet } from "@/features/sheet/notation";

/** 提前排进音频时钟的时间窗，单位：秒；动画帧之间的抖动不会影响发声时刻。 */
const SCHEDULE_AHEAD_SECONDS = 0.15;

/**
 * 试听：按音频时钟排程发声，同时算出当前正在响的音用于高亮。
 * 播放期间 bpm 和 loop 固定不变，界面上对应控件会禁用。
 */
export function usePreview(sheet: ParsedSheet, bpm: number, loop: boolean) {
  const [playing, setPlaying] = useState(false);
  const [activeNoteIndex, setActiveNoteIndex] = useState<number | null>(null);
  const frameRef = useRef<number | null>(null);

  function stop() {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    setPlaying(false);
    setActiveNoteIndex(null);
  }

  async function start() {
    const context = await prepareAudio();
    const secondsPerBeat = 60 / bpm;
    const playStart = context.currentTime + 0.1;
    // 已排程的音符总数，跨越循环轮次累加。
    let scheduledCount = 0;

    const tick = () => {
      const now = context.currentTime;

      while (loop || scheduledCount < sheet.notes.length) {
        const round = Math.floor(scheduledCount / sheet.notes.length);
        const note = sheet.notes[scheduledCount % sheet.notes.length];
        const noteTime = playStart + (round * sheet.totalBeats + note.start) * secondsPerBeat;
        if (noteTime > now + SCHEDULE_AHEAD_SECONDS) {
          break;
        }
        playTone(context, note.key, noteTime, note.duration * secondsPerBeat);
        scheduledCount += 1;
      }

      const elapsedBeats = (now - playStart) / secondsPerBeat;
      if (!loop && elapsedBeats >= sheet.totalBeats) {
        stop();
        return;
      }

      const beatInRound = elapsedBeats % sheet.totalBeats;
      const activeIndex = sheet.notes.findIndex(
        (note) => beatInRound >= note.start && beatInRound < note.start + note.duration,
      );
      setActiveNoteIndex(activeIndex === -1 ? null : activeIndex);
      frameRef.current = requestAnimationFrame(tick);
    };

    setPlaying(true);
    frameRef.current = requestAnimationFrame(tick);
  }

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  return { playing, activeNoteIndex, start, stop };
}
