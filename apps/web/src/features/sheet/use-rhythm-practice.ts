import { useEffect, useRef, useState } from "react";
import { playClick, prepareAudio } from "@/features/sheet/audio";
import type { NoteKey, SheetSlice } from "@/features/sheet/notation";

export type Judgment = "perfect" | "good" | "miss";

/** 预备拍数，固定一小节。 */
const COUNT_IN_BEATS = 4;
/** 判定窗口，单位：秒；面向零基础玩家，比音游宽松。 */
const PERFECT_WINDOW_SECONDS = 0.1;
const GOOD_WINDOW_SECONDS = 0.2;

interface RhythmSession {
  context: AudioContext;
  /** 第一拍在音频时钟上的时刻，单位：秒。 */
  startTime: number;
  secondsPerBeat: number;
}

/**
 * 节奏模式：预备拍后光标按 bpm 前进，按键与音符起始时刻的偏差决定判定。
 * 只判定「第一个还没判定的音」，按错键或偏差超出窗口时不判定，超时未按记为 miss。
 */
export function useRhythmPractice(slice: SheetSlice, bpm: number) {
  const [phase, setPhase] = useState<"idle" | "playing" | "finished">("idle");
  /** 光标所在拍，预备拍期间为负数。 */
  const [cursorBeat, setCursorBeat] = useState<number | null>(null);
  const [judgments, setJudgments] = useState<(Judgment | null)[]>([]);
  const sessionRef = useRef<RhythmSession | null>(null);
  const frameRef = useRef<number | null>(null);

  async function start() {
    if (slice.notes.length === 0) {
      return;
    }
    const context = await prepareAudio();
    const secondsPerBeat = 60 / bpm;
    const startTime = context.currentTime + 0.3 + COUNT_IN_BEATS * secondsPerBeat;
    for (let beat = 0; beat < COUNT_IN_BEATS; beat += 1) {
      playClick(context, startTime - (COUNT_IN_BEATS - beat) * secondsPerBeat, beat === 0);
    }
    sessionRef.current = { context, startTime, secondsPerBeat };

    const tick = () => {
      const elapsed = context.currentTime - startTime;
      setCursorBeat(elapsed / secondsPerBeat);
      setJudgments((previous) => {
        let next = previous;
        slice.notes.forEach((note, index) => {
          if (
            previous[index] === null &&
            elapsed - note.start * secondsPerBeat > GOOD_WINDOW_SECONDS
          ) {
            if (next === previous) {
              next = [...previous];
            }
            next[index] = "miss";
          }
        });
        return next;
      });

      if (elapsed > slice.totalBeats * secondsPerBeat + GOOD_WINDOW_SECONDS) {
        frameRef.current = null;
        sessionRef.current = null;
        setCursorBeat(null);
        setPhase("finished");
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };

    setJudgments(slice.notes.map(() => null));
    setPhase("playing");
    frameRef.current = requestAnimationFrame(tick);
  }

  function press(key: NoteKey) {
    const session = sessionRef.current;
    if (session === null) {
      return;
    }
    const elapsed = session.context.currentTime - session.startTime;
    setJudgments((previous) => {
      const index = previous.indexOf(null);
      if (index === -1) {
        return previous;
      }
      const note = slice.notes[index];
      const offset = Math.abs(elapsed - note.start * session.secondsPerBeat);
      if (note.key !== key || offset > GOOD_WINDOW_SECONDS) {
        return previous;
      }
      const next = [...previous];
      next[index] = offset <= PERFECT_WINDOW_SECONDS ? "perfect" : "good";
      return next;
    });
  }

  function stop() {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    sessionRef.current = null;
    setPhase("idle");
    setCursorBeat(null);
    setJudgments([]);
  }

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  return { phase, cursorBeat, judgments, start, press, stop };
}
