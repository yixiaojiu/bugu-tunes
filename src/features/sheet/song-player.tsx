"use client";

import { useEffect, useState } from "react";
import { StarIcon } from "@/components/decorations";
import { pressKeyTone, releaseKeyTone } from "@/features/sheet/audio";
import { KeyPad } from "@/features/sheet/key-pad";
import {
  type KeyLabel,
  NOTE_KEYS,
  type NoteKey,
  type ParsedSheet,
  type Song,
} from "@/features/sheet/notation";
import { SheetView } from "@/features/sheet/sheet-view";
import { usePreview } from "@/features/sheet/use-preview";
import { useRhythmPractice } from "@/features/sheet/use-rhythm-practice";
import { useWaitPractice } from "@/features/sheet/use-wait-practice";

type PlayerMode = "preview" | "wait" | "rhythm" | "sheet";

const MODES: { mode: PlayerMode; label: string; description: string }[] = [
  { mode: "preview", label: "试听", description: "先听一遍，键位会跟着亮" },
  { mode: "wait", label: "跟弹", description: "按对了才往下走，不限速度" },
  { mode: "rhythm", label: "节奏", description: "跟着节拍弹，看看准不准" },
  { mode: "sheet", label: "看谱", description: "整首一屏看完，适合当副屏" },
];

const KEY_LABEL_OPTIONS: { keyLabel: KeyLabel; text: string; description: string }[] = [
  { keyLabel: "keyboard", text: "ASD", description: "显示键盘字母（PC 版游戏）" },
  { keyLabel: "number", text: "123", description: "显示数字（手机版游戏）" },
];

/** 记住玩家选择的按键标注方式。 */
const KEY_LABEL_STORAGE_KEY = "bugu-tunes:key-label";

const PRIMARY_BUTTON =
  "rounded-full bg-peach px-6 py-2.5 font-black text-white shadow-[0_4px_0_#e07f4a] transition active:translate-y-0.5 active:shadow-[0_2px_0_#e07f4a]";
const SECONDARY_BUTTON =
  "rounded-full bg-white px-5 py-2.5 font-black text-ink shadow-[0_4px_0_#f0d9c8] transition active:translate-y-0.5 active:shadow-[0_2px_0_#f0d9c8]";
const CONTROL_CARD =
  "mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-3xl bg-white/70 p-3 pl-4 ring-1 ring-white";

/** 曲谱页主体：模式切换、速度设置，以及看谱时保持屏幕常亮。 */
export function SongPlayer({ song, sheet }: { song: Song; sheet: ParsedSheet }) {
  const [mode, setMode] = useState<PlayerMode>("preview");
  const [bpm, setBpm] = useState(song.bpm);
  /** 读取到本地设置前为 null，此时不渲染谱面，避免先显示字母再跳成数字。 */
  const [keyLabel, setKeyLabel] = useState<KeyLabel | null>(null);

  // 没有保存过选择时按设备决定：触屏设备多半在玩手机版游戏，显示数字。
  useEffect(() => {
    const savedKeyLabel = localStorage.getItem(KEY_LABEL_STORAGE_KEY) as KeyLabel | null;
    const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
    setKeyLabel(savedKeyLabel ?? (isTouchDevice ? "number" : "keyboard"));
  }, []);

  function changeKeyLabel(nextKeyLabel: KeyLabel) {
    setKeyLabel(nextKeyLabel);
    localStorage.setItem(KEY_LABEL_STORAGE_KEY, nextKeyLabel);
  }

  // 手机常被当成看谱副屏，页面可见期间阻止息屏；切到后台时浏览器会自动释放，回来后重新申请。
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    const requestWakeLock = async () => {
      wakeLock = await navigator.wakeLock.request("screen");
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
        <div className="flex items-center gap-1 self-end rounded-full bg-white/50 p-1 ring-1 ring-white sm:self-center">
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

      {keyLabel !== null && mode === "preview" && (
        <PreviewPanel sheet={sheet} bpm={bpm} onBpmChange={setBpm} keyLabel={keyLabel} />
      )}
      {keyLabel !== null && mode === "wait" && <WaitPanel sheet={sheet} keyLabel={keyLabel} />}
      {keyLabel !== null && mode === "rhythm" && (
        <RhythmPanel sheet={sheet} bpm={bpm} onBpmChange={setBpm} keyLabel={keyLabel} />
      )}
      {keyLabel !== null && mode === "sheet" && (
        <SheetView sheet={sheet} activeNoteIndex={null} keyLabel={keyLabel} compact />
      )}
    </div>
  );
}

interface TempoPanelProps {
  sheet: ParsedSheet;
  bpm: number;
  onBpmChange: (bpm: number) => void;
  keyLabel: KeyLabel;
}

function BpmSlider({
  bpm,
  onBpmChange,
  disabled,
}: {
  bpm: number;
  onBpmChange: (bpm: number) => void;
  disabled: boolean;
}) {
  return (
    <label className={`flex items-center gap-3 ${disabled ? "opacity-50" : ""}`}>
      <span className="text-sm font-bold text-ink/60">速度</span>
      <input
        type="range"
        min={40}
        max={160}
        step={5}
        value={bpm}
        disabled={disabled}
        onChange={(event) => onBpmChange(Number(event.target.value))}
        className="w-28 accent-peach sm:w-40"
      />
      <span className="w-16 text-sm font-black tabular-nums">{bpm} BPM</span>
    </label>
  );
}

function PreviewPanel({ sheet, bpm, onBpmChange, keyLabel }: TempoPanelProps) {
  const [loop, setLoop] = useState(false);
  const preview = usePreview(sheet, bpm, loop);

  return (
    <>
      <div className={CONTROL_CARD}>
        {preview.playing ? (
          <button type="button" onClick={preview.stop} className={SECONDARY_BUTTON}>
            ■ 停止
          </button>
        ) : (
          <button type="button" onClick={preview.start} className={PRIMARY_BUTTON}>
            ▶ 播放
          </button>
        )}
        <BpmSlider bpm={bpm} onBpmChange={onBpmChange} disabled={preview.playing} />
        <label className={`flex items-center gap-2 ${preview.playing ? "opacity-50" : ""}`}>
          <input
            type="checkbox"
            checked={loop}
            disabled={preview.playing}
            onChange={(event) => setLoop(event.target.checked)}
            className="size-4 accent-peach"
          />
          <span className="text-sm font-bold">循环播放</span>
        </label>
      </div>
      <SheetView
        sheet={sheet}
        activeNoteIndex={preview.activeNoteIndex}
        keyLabel={keyLabel}
        compact={false}
      />
      <KeyPad
        onPress={pressKeyTone}
        onRelease={releaseKeyTone}
        keyLabel={keyLabel}
        hintKey={preview.activeNoteIndex === null ? null : sheet.notes[preview.activeNoteIndex].key}
      />
    </>
  );
}

function WaitPanel({ sheet, keyLabel }: { sheet: ParsedSheet; keyLabel: KeyLabel }) {
  const practice = useWaitPractice(sheet.notes);
  const expectedKey = practice.finished ? null : sheet.notes[practice.nextIndex].key;

  /** 按当前标注方式描述一个键，例如「J（sol）」或「5（sol）」。 */
  function describeKey(key: NoteKey) {
    const noteKey = NOTE_KEYS.find((item) => item.key === key)!;
    return `${keyLabel === "keyboard" ? noteKey.key : noteKey.degree}（${noteKey.solfege}）`;
  }

  return (
    <>
      <div className={CONTROL_CARD}>
        <button type="button" onClick={practice.restart} className={SECONDARY_BUTTON}>
          ↺ 重来
        </button>
        <div className="text-sm font-bold text-ink/60">
          进度{" "}
          <span className="font-black text-ink tabular-nums">
            {practice.nextIndex} / {sheet.notes.length}
          </span>
          <span className="mx-2 text-ink/25">·</span>
          按错 <span className="font-black text-ink tabular-nums">{practice.mistakes}</span> 次
        </div>
        <div className="text-sm font-bold">
          {practice.finished && <span className="text-peach">弹完啦，再来一遍会更熟练～</span>}
          {!practice.finished && practice.wrongKey !== null && (
            <span className="text-sakura">
              按了 {describeKey(practice.wrongKey)}，这里是 {describeKey(expectedKey!)}
            </span>
          )}
          {!practice.finished && practice.wrongKey === null && (
            <span className="text-ink/50">跟着跳动的按钮按就好，不用管快慢</span>
          )}
        </div>
      </div>
      <SheetView
        sheet={sheet}
        activeNoteIndex={practice.finished ? null : practice.nextIndex}
        noteMarks={sheet.notes.map((_, index) => (index < practice.nextIndex ? "done" : null))}
        keyLabel={keyLabel}
        compact={false}
      />
      <KeyPad
        onPress={(key) => {
          pressKeyTone(key);
          practice.press(key);
        }}
        onRelease={releaseKeyTone}
        hintKey={expectedKey}
        keyLabel={keyLabel}
      />
    </>
  );
}

function RhythmPanel({ sheet, bpm, onBpmChange, keyLabel }: TempoPanelProps) {
  const rhythm = useRhythmPractice(sheet, bpm);
  const counts = {
    perfect: rhythm.judgments.filter((judgment) => judgment === "perfect").length,
    good: rhythm.judgments.filter((judgment) => judgment === "good").length,
    miss: rhythm.judgments.filter((judgment) => judgment === "miss").length,
  };
  const cursorBeat = rhythm.cursorBeat;
  const activeIndex =
    cursorBeat === null || cursorBeat < 0
      ? -1
      : sheet.notes.findIndex(
          (note) => cursorBeat >= note.start && cursorBeat < note.start + note.duration,
        );
  const nextIndex = rhythm.judgments.indexOf(null);
  // 准算 1 分、还行算 0.6 分，按得分率给 1–3 颗星。
  const score = (counts.perfect + counts.good * 0.6) / sheet.notes.length;
  const stars = score >= 0.9 ? 3 : score >= 0.6 ? 2 : 1;

  return (
    <>
      <div className={CONTROL_CARD}>
        {rhythm.phase === "playing" ? (
          <button type="button" onClick={rhythm.stop} className={SECONDARY_BUTTON}>
            ■ 停止
          </button>
        ) : (
          <button type="button" onClick={rhythm.start} className={PRIMARY_BUTTON}>
            {rhythm.phase === "finished" ? "↺ 再来一次" : "▶ 开始"}
          </button>
        )}
        <BpmSlider bpm={bpm} onBpmChange={onBpmChange} disabled={rhythm.phase === "playing"} />
        <div className="flex gap-3 text-sm font-black tabular-nums">
          <span className="rounded-full bg-sunny/60 px-3 py-1">准 {counts.perfect}</span>
          <span className="rounded-full bg-mint/50 px-3 py-1">还行 {counts.good}</span>
          <span className="rounded-full bg-[#f6d6de] px-3 py-1 text-ink/60">漏 {counts.miss}</span>
        </div>
      </div>

      {rhythm.phase === "idle" && (
        <p className="mb-4 text-sm font-bold text-ink/50">
          开始后会先响 4 下预备拍，光标走到哪个音就按哪个键。觉得快就先把速度调慢。
        </p>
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
              ? "太棒了，可以去游戏里演奏啦！"
              : stars === 2
                ? "很不错，再练一遍会更稳～"
                : "先用跟弹模式熟悉音序，再来挑战吧"}
          </div>
        </div>
      )}

      {cursorBeat !== null && cursorBeat < 0 && (
        <div className="pointer-events-none fixed inset-0 z-20 grid place-items-center">
          <div
            key={Math.ceil(-cursorBeat)}
            className="grid size-28 animate-pop place-items-center rounded-full bg-white/90 text-6xl font-black text-peach shadow-[0_6px_0_#f0d9c8]"
          >
            {Math.ceil(-cursorBeat)}
          </div>
        </div>
      )}

      <SheetView
        sheet={sheet}
        activeNoteIndex={activeIndex === -1 ? null : activeIndex}
        noteMarks={rhythm.judgments}
        keyLabel={keyLabel}
        compact={false}
      />
      <KeyPad
        onPress={(key) => {
          pressKeyTone(key);
          rhythm.press(key);
        }}
        onRelease={releaseKeyTone}
        hintKey={rhythm.phase === "playing" && nextIndex !== -1 ? sheet.notes[nextIndex].key : null}
        keyLabel={keyLabel}
      />
    </>
  );
}
