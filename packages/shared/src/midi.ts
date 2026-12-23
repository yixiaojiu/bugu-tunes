import {
  DEFAULT_INSTRUMENT,
  type InstrumentId,
  type NoteKey,
  type ParsedSheet,
  parseSheet,
  type Song,
} from "./notation";

/** 每拍（四分音符）的 MIDI tick 数；480 可整除 2/3/4/5/6/8/12/16 等常见细分。 */
export const MIDI_TICKS_PER_BEAT = 480;

/** General MIDI 竖笛（Recorder）音色编号（0-based）。 */
export const MIDI_RECORDER_PROGRAM = 74;

/** General MIDI 原声钢弦吉他（Acoustic Guitar - steel）音色编号（0-based）。 */
export const MIDI_GUITAR_PROGRAM = 25;

/** 音乐地砖使用八音盒音色。 */
export const MIDI_TILE_PROGRAM = 10;

/** 与网页竖笛试听保持一致：do–ti 对应 C5–B5（MIDI 72–83）。 */
export const NOTE_KEY_TO_MIDI: Record<NoteKey, number> = {
  A: 72,
  S: 74,
  D: 76,
  F: 77,
  J: 79,
  K: 81,
  L: 83,
};

/** 吉他 7 个和弦（C / Dm / Em / F / G / Am / G7）的 MIDI 组成音。 */
export const GUITAR_CHORD_TO_MIDI: Record<NoteKey, readonly number[]> = {
  A: [60, 64, 67],
  S: [62, 65, 69],
  D: [64, 67, 71],
  F: [65, 69, 72],
  J: [67, 71, 74],
  K: [69, 72, 76],
  L: [67, 71, 74, 77],
};

const GUITAR_STRUM_STEP_TICKS = 12;

const DEFAULT_VELOCITY = 96;

interface TrackEvent {
  tick: number;
  /** 同一 tick 下先 Note Off（0）再 Note On（1），避免同音连奏被吞音。 */
  order: number;
  bytes: number[];
}

function encodeVlq(value: number): number[] {
  const safe = Math.max(0, Math.floor(value));
  const bytes = [safe & 0x7f];
  let remaining = safe >>> 7;
  while (remaining > 0) {
    bytes.unshift((remaining & 0x7f) | 0x80);
    remaining >>>= 7;
  }
  return bytes;
}

function pushUint16(target: number[], value: number) {
  target.push((value >>> 8) & 0xff, value & 0xff);
}

function pushUint32(target: number[], value: number) {
  target.push((value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
}

function pushAscii(target: number[], text: string) {
  for (let i = 0; i < text.length; i += 1) {
    target.push(text.charCodeAt(i) & 0xff);
  }
}

export interface MidiExportOptions {
  bpm: number;
  title?: string;
  /** 写入曲目开头的 UTF-8 文本事件，可用于标注整理者和原谱链接。 */
  text?: string;
  instrument?: InstrumentId;
  program?: number;
}

/**
 * 将已解析的谱面编码为标准 SMF Format 0（单轨）MIDI 二进制数据。
 */
export function buildMidiFile(sheet: ParsedSheet, options: MidiExportOptions): Uint8Array {
  const safeBpm = Number.isFinite(options.bpm) && options.bpm > 0 ? options.bpm : 120;
  const microsecondsPerBeat = Math.min(0xffffff, Math.max(1, Math.round(60_000_000 / safeBpm)));
  const instrument = options.instrument ?? DEFAULT_INSTRUMENT;
  const defaultProgram =
    instrument === "music_tiles"
      ? MIDI_TILE_PROGRAM
      : instrument === "guitar"
        ? MIDI_GUITAR_PROGRAM
        : MIDI_RECORDER_PROGRAM;
  const program = Math.min(127, Math.max(0, Math.floor(options.program ?? defaultProgram)));

  const trackBytes: number[] = [];

  const title = options.title?.trim();
  if (title) {
    const titleBytes = Array.from(new TextEncoder().encode(title));
    trackBytes.push(0x00, 0xff, 0x03, ...encodeVlq(titleBytes.length), ...titleBytes);
  }
  if (options.text) {
    const text = new TextEncoder().encode(options.text);
    trackBytes.push(0x00, 0xff, 0x01, ...encodeVlq(text.length), ...text);
  }

  // Set Tempo (Meta 0x51)
  trackBytes.push(
    0x00,
    0xff,
    0x51,
    0x03,
    (microsecondsPerBeat >>> 16) & 0xff,
    (microsecondsPerBeat >>> 8) & 0xff,
    microsecondsPerBeat & 0xff,
  );

  // Program Change on Channel 0
  trackBytes.push(0x00, 0xc0, program);

  const events: TrackEvent[] = [];
  for (const note of sheet.notes) {
    const startTick = Math.max(0, Math.round(note.start * MIDI_TICKS_PER_BEAT));
    const endTick = Math.max(
      startTick + 1,
      Math.round((note.start + note.duration) * MIDI_TICKS_PER_BEAT),
    );
    if (instrument === "guitar") {
      const pitches = GUITAR_CHORD_TO_MIDI[note.key];
      pitches.forEach((pitch, index) => {
        const strumStart = Math.min(endTick - 1, startTick + index * GUITAR_STRUM_STEP_TICKS);
        events.push({ tick: strumStart, order: 1, bytes: [0x90, pitch, DEFAULT_VELOCITY] });
        events.push({ tick: endTick, order: 0, bytes: [0x80, pitch, 0x00] });
      });
    } else {
      const pitch =
        instrument === "music_tiles"
          ? 60 + [0, 2, 4, 5, 7, 9, 11][note.degree - 1] + 12 * note.octave
          : NOTE_KEY_TO_MIDI[note.key];
      events.push({ tick: startTick, order: 1, bytes: [0x90, pitch, DEFAULT_VELOCITY] });
      events.push({ tick: endTick, order: 0, bytes: [0x80, pitch, 0x00] });
    }
  }

  events.sort((a, b) => a.tick - b.tick || a.order - b.order);

  let previousTick = 0;
  for (const event of events) {
    const delta = event.tick - previousTick;
    previousTick = event.tick;
    trackBytes.push(...encodeVlq(delta), ...event.bytes);
  }

  // End of Track (Meta 0x2F)
  trackBytes.push(0x00, 0xff, 0x2f, 0x00);

  const output: number[] = [];
  // MThd header
  pushAscii(output, "MThd");
  pushUint32(output, 6);
  pushUint16(output, 0);
  pushUint16(output, 1);
  pushUint16(output, MIDI_TICKS_PER_BEAT);

  // MTrk chunk
  pushAscii(output, "MTrk");
  pushUint32(output, trackBytes.length);
  output.push(...trackBytes);

  return new Uint8Array(output);
}

/** 直接从曲目对象生成 MIDI 二进制。 */
export function exportSongToMidi(
  song: Pick<Song, "title" | "bpm" | "sheet" | "instrument">,
): Uint8Array {
  return buildMidiFile(parseSheet(song.sheet, song.instrument), {
    bpm: song.bpm,
    title: song.title,
    instrument: song.instrument,
  });
}

/** 将曲名清理为安全的 `.mid` 下载文件名。 */
export function sanitizeMidiFilename(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${cleaned || "bugu-tunes"}.mid`;
}
