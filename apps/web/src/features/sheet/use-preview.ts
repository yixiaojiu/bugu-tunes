import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playTone, prepareAudio } from "@/features/sheet/audio";
import { DEFAULT_INSTRUMENT, type InstrumentId, type SheetSlice } from "@/features/sheet/notation";

/** 提前排进音频时钟的时间窗，单位：秒；动画帧之间的抖动不会影响发声时刻。 */
const SCHEDULE_AHEAD_SECONDS = 0.15;
/** 起播缓冲，避免第一拍被音频时钟追尾。 */
const START_LEAD_SECONDS = 0.06;

export type PreviewStatus = "idle" | "playing" | "paused";

interface ScheduledVoice {
  endTime: number;
  cancel: (now: number) => void;
}

interface PreviewSession {
  context: AudioContext;
  playStart: number;
  secondsPerBeat: number;
  outputs: (GainNode | null)[];
}

interface PreviewTrack {
  slice: SheetSlice;
  instrument: InstrumentId;
  volume?: number;
}

/**
 * 试听：按音频时钟排程发声，同时算出当前正在响的音用于高亮。
 * 支持开始、暂停、从暂停处继续（含暂停时调速）以及彻底停止。
 */
export function usePreview(
  slice: SheetSlice,
  bpm: number,
  loop: boolean,
  instrument: InstrumentId = DEFAULT_INSTRUMENT,
) {
  const tracks = useMemo(() => [{ slice, instrument }], [slice, instrument]);
  return useTrackPreview(tracks, bpm, loop);
}

/** 合奏的起拍已计入各声部的音符时间。所有声部共用起点、暂停位置和最长声部的循环边界。 */
export function useTrackPreview(tracks: PreviewTrack[], bpm: number, loop: boolean) {
  const totalBeats = Math.max(...tracks.map(({ slice }) => slice.totalBeats));
  const [status, setStatus] = useState<PreviewStatus>("idle");
  const [activeNoteIndex, setActiveNoteIndex] = useState<number | null>(null);
  // 摆放图按音频时钟的连续拍位绘制，避免逐帧重渲染整个播放器。
  const onFrame = useRef<((beat: number | null) => void) | null>(null);
  const frameRef = useRef<number | null>(null);
  const voicesRef = useRef<ScheduledVoice[]>([]);
  const sessionRef = useRef<PreviewSession | null>(null);
  const pausedBeatRef = useRef(0);
  const runIdRef = useRef(0);

  // 音量调整也作用于已起音的长音和已经预排的音符，不重开时钟。
  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    tracks.forEach(({ volume }, i) => {
      if (volume !== undefined)
        session.outputs[i]?.gain.setTargetAtTime(volume, session.context.currentTime, 0.01);
    });
  }, [tracks]);

  const cancelFrame = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const cancelVoices = useCallback((context?: AudioContext | null) => {
    const now = (context ?? sessionRef.current?.context)?.currentTime ?? 0;
    for (const voice of voicesRef.current) {
      voice.cancel(now);
    }
    voicesRef.current = [];
  }, []);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    cancelFrame();
    cancelVoices();
    sessionRef.current = null;
    pausedBeatRef.current = 0;
    setStatus("idle");
    setActiveNoteIndex(null);
    onFrame.current?.(null);
  }, [cancelFrame, cancelVoices]);

  const playFrom = useCallback(
    async (startBeat: number) => {
      if (!tracks.some(({ slice }) => slice.notes.length) || totalBeats <= 0) {
        return;
      }
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      cancelFrame();
      cancelVoices();

      const context = await prepareAudio();
      if (runIdRef.current !== runId) {
        return;
      }

      const secondsPerBeat = 60 / bpm;
      const safeStartBeat =
        startBeat <= 0 || (!loop && startBeat >= totalBeats) ? 0 : startBeat % totalBeats;
      const startAt = context.currentTime + START_LEAD_SECONDS;
      const playStart = startAt - safeStartBeat * secondsPerBeat;
      const outputs = tracks.map(({ volume }) => {
        if (volume === undefined) return null;
        const node = context.createGain();
        node.gain.value = volume;
        node.connect(context.destination);
        return node;
      });
      sessionRef.current = { context, playStart, secondsPerBeat, outputs };

      const next = tracks.map(({ slice, instrument }, i) => {
        // 竖笛暂停在长音中间时，补吹其剩余时值；吉他为单点拨弦不重拨中途延音。
        if (instrument !== "guitar") {
          const resumedNote = slice.notes.find(
            (note) => note.start < safeStartBeat && note.start + note.duration > safeStartBeat,
          );
          if (resumedNote !== undefined) {
            const remainingSeconds =
              (resumedNote.start + resumedNote.duration - safeStartBeat) * secondsPerBeat;
            if (remainingSeconds > 0.02) {
              const cancel = playTone(
                context,
                resumedNote.key,
                startAt,
                remainingSeconds,
                instrument,
                resumedNote.octave,
                outputs[i] ?? context.destination,
              );
              voicesRef.current.push({ endTime: startAt + remainingSeconds + 0.1, cancel });
            }
          }
        }

        // 找到起始拍及之后的第一个音符下标；若本轮已无后续音符则从下一轮开头排程。
        const firstIndex = slice.notes.findIndex((note) => note.start >= safeStartBeat - 1e-6);
        return firstIndex === -1 ? slice.notes.length : firstIndex;
      });

      const tick = () => {
        if (runIdRef.current !== runId) {
          return;
        }
        const now = context.currentTime;
        if (voicesRef.current.length > 0) {
          voicesRef.current = voicesRef.current.filter((voice) => voice.endTime > now);
        }

        tracks.forEach(({ slice, instrument }, i) => {
          if (!slice.notes.length) return;
          let scheduledCount = next[i];
          while (loop || scheduledCount < slice.notes.length) {
            const round = Math.floor(scheduledCount / slice.notes.length);
            const noteIndexInSlice = scheduledCount % slice.notes.length;
            const note = slice.notes[noteIndexInSlice];
            const noteTime = playStart + (round * totalBeats + note.start) * secondsPerBeat;
            if (noteTime > now + SCHEDULE_AHEAD_SECONDS) {
              break;
            }
            let durationSeconds = note.duration * secondsPerBeat;
            if (instrument === "guitar") {
              // 吉他单点自然余音，直到下一个和弦触发时立刻切音（不强行按短拍截断）。
              const nextCount = scheduledCount + 1;
              if (loop || nextCount < slice.notes.length) {
                const nextRound = Math.floor(nextCount / slice.notes.length);
                const nextNote = slice.notes[nextCount % slice.notes.length];
                const nextTime =
                  playStart + (nextRound * totalBeats + nextNote.start) * secondsPerBeat;
                durationSeconds = Math.max(0.05, Math.min(2.8, nextTime - noteTime));
              } else {
                durationSeconds = 2.8;
              }
            }
            const cancel = playTone(
              context,
              note.key,
              noteTime,
              durationSeconds,
              instrument,
              note.octave,
              outputs[i] ?? context.destination,
            );
            voicesRef.current.push({ endTime: noteTime + durationSeconds + 0.1, cancel });
            scheduledCount += 1;
          }

          next[i] = scheduledCount;
        });

        const elapsedBeats = (now - playStart) / secondsPerBeat;
        if (!loop && elapsedBeats >= totalBeats) {
          if (tracks[0].instrument === "music_tiles" && voicesRef.current.length > 0) {
            onFrame.current?.(totalBeats);
            frameRef.current = requestAnimationFrame(tick);
            return;
          }
          stop();
          return;
        }

        const beatInRound = elapsedBeats <= 0 ? safeStartBeat : elapsedBeats % totalBeats;
        pausedBeatRef.current = beatInRound;
        if (now >= startAt) onFrame.current?.(beatInRound);
        if (tracks.length === 1) {
          const activeNote = tracks[0].slice.notes.find(
            (note) => beatInRound >= note.start && beatInRound < note.start + note.duration,
          );
          setActiveNoteIndex(activeNote === undefined ? null : activeNote.originalIndex);
        }
        frameRef.current = requestAnimationFrame(tick);
      };

      setStatus("playing");
      frameRef.current = requestAnimationFrame(tick);
    },
    [bpm, cancelFrame, cancelVoices, tracks, loop, totalBeats, stop],
  );

  const start = useCallback(() => playFrom(0), [playFrom]);

  const pause = useCallback(() => {
    const session = sessionRef.current;
    if (session === null) {
      return;
    }
    runIdRef.current += 1;
    cancelFrame();
    const elapsedBeats = (session.context.currentTime - session.playStart) / session.secondsPerBeat;
    if (totalBeats > 0 && elapsedBeats > 0) {
      pausedBeatRef.current = elapsedBeats % totalBeats;
    }
    cancelVoices(session.context);
    sessionRef.current = null;
    setStatus("paused");
  }, [cancelFrame, cancelVoices, totalBeats]);

  const resume = useCallback(() => playFrom(pausedBeatRef.current), [playFrom]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      cancelFrame();
      cancelVoices();
      sessionRef.current = null;
    };
  }, [cancelFrame, cancelVoices]);

  return {
    status,
    playing: status === "playing",
    paused: status === "paused",
    onFrame,
    activeNoteIndex,
    start,
    pause,
    resume,
    stop,
  };
}
