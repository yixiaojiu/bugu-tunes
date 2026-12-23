import { describe, expect, it } from "vitest";
import {
  buildMidiFile,
  exportSongToMidi,
  GUITAR_CHORD_TO_MIDI,
  MIDI_GUITAR_PROGRAM,
  MIDI_RECORDER_PROGRAM,
  MIDI_TICKS_PER_BEAT,
  NOTE_KEY_TO_MIDI,
  sanitizeMidiFilename,
} from "./midi";
import { parseSheet } from "./notation";

function readUint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + length));
}

function readVlq(bytes: Uint8Array, start: number): { value: number; nextOffset: number } {
  let value = 0;
  let offset = start;
  while (offset < bytes.length) {
    const byte = bytes[offset];
    offset += 1;
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) {
      return { value, nextOffset: offset };
    }
  }
  throw new Error("Unexpected end of VLQ");
}

function parseTrackEvents(bytes: Uint8Array) {
  expect(readAscii(bytes, 0, 4)).toBe("MThd");
  expect(readUint32(bytes, 4)).toBe(6);
  expect(readUint16(bytes, 8)).toBe(0);
  expect(readUint16(bytes, 10)).toBe(1);
  expect(readUint16(bytes, 12)).toBe(MIDI_TICKS_PER_BEAT);

  expect(readAscii(bytes, 14, 4)).toBe("MTrk");
  const trackLength = readUint32(bytes, 18);
  expect(bytes.length).toBe(22 + trackLength);

  const events: Array<{ tick: number; type: string; data: number[] }> = [];
  let offset = 22;
  let tick = 0;
  while (offset < bytes.length) {
    const delta = readVlq(bytes, offset);
    tick += delta.value;
    offset = delta.nextOffset;
    const status = bytes[offset];
    offset += 1;
    if (status === 0xff) {
      const metaType = bytes[offset];
      offset += 1;
      const len = readVlq(bytes, offset);
      offset = len.nextOffset;
      const payload = Array.from(bytes.slice(offset, offset + len.value));
      offset += len.value;
      events.push({ tick, type: `meta:${metaType.toString(16)}`, data: payload });
    } else if ((status & 0xf0) === 0xc0) {
      const program = bytes[offset];
      offset += 1;
      events.push({ tick, type: "program", data: [program] });
    } else if ((status & 0xf0) === 0x90) {
      const note = bytes[offset];
      const velocity = bytes[offset + 1];
      offset += 2;
      events.push({ tick, type: "noteOn", data: [note, velocity] });
    } else if ((status & 0xf0) === 0x80) {
      const note = bytes[offset];
      const velocity = bytes[offset + 1];
      offset += 2;
      events.push({ tick, type: "noteOff", data: [note, velocity] });
    } else {
      throw new Error(`Unexpected MIDI status 0x${status.toString(16)}`);
    }
  }
  return events;
}

describe("MIDI 导出", () => {
  it("署名和原谱链接写入零拍文本事件，不改变音符、速度或曲名", () => {
    const sheet = parseSheet("[AS] D -");
    const options = { title: "曲谱", bpm: 125 };
    const text =
      "整理者 · 小调\nhttps://example.org/" +
      "a".repeat(80) +
      "\nhttps://bugu-tunes.yixiaojiu.top/song?id=abcd1234";
    const events = parseTrackEvents(buildMidiFile(sheet, { ...options, text }));
    expect(events.filter((event) => event.type === "meta:1")).toEqual([
      { tick: 0, type: "meta:1", data: Array.from(new TextEncoder().encode(text)) },
    ]);
    expect(events.filter((event) => event.type !== "meta:1")).toEqual(
      parseTrackEvents(buildMidiFile(sheet, options)),
    );
  });

  it("编码标准 SMF0 文件头、速度、竖笛音色、音高与时值", () => {
    const bytes = exportSongToMidi({
      title: "小星星",
      bpm: 120,
      sheet: "| A A J - | [SD] 0 L |",
    });
    const events = parseTrackEvents(bytes);

    const trackName = events.find((e) => e.type === "meta:3");
    expect(new TextDecoder().decode(Uint8Array.from(trackName!.data))).toBe("小星星");

    // 120 BPM => 500,000 us/beat => 0x07A120
    const tempo = events.find((e) => e.type === "meta:51");
    expect(tempo?.data).toEqual([0x07, 0xa1, 0x20]);

    const program = events.find((e) => e.type === "program");
    expect(program?.data).toEqual([MIDI_RECORDER_PROGRAM]);

    const noteEvents = events.filter((e) => e.type === "noteOn" || e.type === "noteOff");
    // 第二个 A 紧接第一个 A：同一 tick (480) 必须先 noteOff 再 noteOn
    expect(noteEvents.slice(0, 4)).toEqual([
      { tick: 0, type: "noteOn", data: [NOTE_KEY_TO_MIDI.A, 96] },
      { tick: 480, type: "noteOff", data: [NOTE_KEY_TO_MIDI.A, 0] },
      { tick: 480, type: "noteOn", data: [NOTE_KEY_TO_MIDI.A, 96] },
      { tick: 960, type: "noteOff", data: [NOTE_KEY_TO_MIDI.A, 0] },
    ]);

    // J - 占 2 拍（960..1920）
    expect(noteEvents[4]).toEqual({ tick: 960, type: "noteOn", data: [NOTE_KEY_TO_MIDI.J, 96] });
    expect(noteEvents[5]).toEqual({ tick: 1920, type: "noteOff", data: [NOTE_KEY_TO_MIDI.J, 0] });

    // [S D] 平分一拍：各 240 ticks（1920..2160, 2160..2400）
    expect(noteEvents[6]).toEqual({ tick: 1920, type: "noteOn", data: [NOTE_KEY_TO_MIDI.S, 96] });
    expect(noteEvents[7]).toEqual({ tick: 2160, type: "noteOff", data: [NOTE_KEY_TO_MIDI.S, 0] });
    expect(noteEvents[8]).toEqual({ tick: 2160, type: "noteOn", data: [NOTE_KEY_TO_MIDI.D, 96] });
    expect(noteEvents[9]).toEqual({ tick: 2400, type: "noteOff", data: [NOTE_KEY_TO_MIDI.D, 0] });

    // 跳过 1 拍休止符 0（2400..2880），最后是 L（2880..3360）
    expect(noteEvents[10]).toEqual({ tick: 2880, type: "noteOn", data: [NOTE_KEY_TO_MIDI.L, 96] });
    expect(noteEvents[11]).toEqual({ tick: 3360, type: "noteOff", data: [NOTE_KEY_TO_MIDI.L, 0] });

    expect(events.at(-1)?.type).toBe("meta:2f");
  });

  it("支持全休止谱面且不写入空标题", () => {
    const bytes = buildMidiFile(parseSheet("0 0"), { bpm: 90 });
    const events = parseTrackEvents(bytes);
    expect(events.some((e) => e.type === "meta:3")).toBe(false);
    expect(events.some((e) => e.type === "noteOn")).toBe(false);
    expect(events.at(-1)?.type).toBe("meta:2f");
  });

  it("地砖 MIDI 区分普通和高音 do，分拍按音符数均分", () => {
    const events = parseTrackEvents(
      exportSongToMidi({ title: "T", instrument: "music_tiles", bpm: 144, sheet: "(15) [7(31')]" }),
    );
    expect(events.filter((e) => e.type === "noteOn").map((e) => [e.tick, e.data[0]])).toEqual([
      [0, 60],
      [0, 67],
      [480, 71],
      [720, 64],
      [720, 72],
    ]);
  });
  it("吉他乐器导出吉他音色与多音和弦扫弦", () => {
    const bytes = exportSongToMidi({
      title: "吉他示例",
      bpm: 100,
      instrument: "guitar",
      sheet: "| A - L - |",
    });
    const events = parseTrackEvents(bytes);
    expect(events.find((e) => e.type === "program")?.data).toEqual([MIDI_GUITAR_PROGRAM]);

    const noteOns = events.filter((e) => e.type === "noteOn");
    // A = C (3 音) + L = G7 (4 音) = 7 个 noteOn
    expect(noteOns.map((e) => e.data[0])).toEqual([
      ...GUITAR_CHORD_TO_MIDI.A,
      ...GUITAR_CHORD_TO_MIDI.L,
    ]);
    // 同一和弦带轻微扫弦错开
    expect(noteOns[1].tick).toBeGreaterThan(noteOns[0].tick);
  });

  it("清理下载文件名中的非法字符", () => {
    expect(sanitizeMidiFilename("千本樱 / 初音:未来?")).toBe("千本樱 初音 未来.mid");
    expect(sanitizeMidiFilename("   ***   ")).toBe("bugu-tunes.mid");
  });
});
