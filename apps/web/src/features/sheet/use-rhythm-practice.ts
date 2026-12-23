import { useEffect, useRef, useState } from "react";
import { playClick, prepareAudio } from "@/features/sheet/audio";
import type { NoteKey, SheetSlice } from "@/features/sheet/notation";

export type Judgment = "perfect" | "good" | "miss";

/** 预备拍数，固定一小节。 */
const COUNT_IN_BEATS = 4;
const LATE_LIMIT_MS = 320;

/** 按谱面顺序匹配。可以接回已起拍的后续音，不能靠抢拍跳过尚可弹的音。 */
export function judgeRhythm(
  notes: SheetSlice["notes"],
  previous: (Judgment | null)[],
  elapsed: number,
  secondsPerBeat: number,
  key?: NoteKey,
) {
  const first = previous.indexOf(null);
  if (first === -1) return previous;

  let pending = first;
  for (let i = first; i < notes.length; i += 1) {
    const ms = (elapsed - notes[i].start * secondsPerBeat) * 1000;
    const offset = Math.sign(ms) * Math.round(Math.abs(ms)); // 与 Dart 一样，半毫秒向远离零的方向取整。
    if (offset > LATE_LIMIT_MS) {
      pending = i + 1;
      continue;
    }
    if (key === undefined || offset < -200 || (offset < 0 && i !== pending)) break;
    if (notes[i].key !== key) continue;

    const next = [...previous].fill("miss", first, i);
    next[i] = offset >= -100 && offset <= 180 ? "perfect" : "good";
    return next;
  }
  return pending === first ? previous : [...previous].fill("miss", first, pending);
}

interface RhythmSession {
  context: AudioContext;
  /** 第一拍在音频时钟上的时刻，单位：秒。 */
  startTime: number;
  secondsPerBeat: number;
}

/**
 * 节奏模式：预备拍后光标按 bpm 前进，按键与音符起始时刻的偏差决定判定。
 * 光标与按键都使用音频时钟，按键时同步结算上一帧之后超时的音。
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
      setJudgments((previous) => judgeRhythm(slice.notes, previous, elapsed, secondsPerBeat));

      if (elapsed > slice.totalBeats * secondsPerBeat + LATE_LIMIT_MS / 1000) {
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
    setJudgments((previous) =>
      judgeRhythm(slice.notes, previous, elapsed, session.secondsPerBeat, key),
    );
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
