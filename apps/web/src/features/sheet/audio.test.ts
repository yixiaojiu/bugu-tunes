import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createMonophonicKeyState,
  loadInstrumentSamples,
  loadRecorderSamples,
  playTone,
  pushMonophonicKey,
  releaseMonophonicKey,
  startTileTone,
} from "@/features/sheet/audio";
import { NOTE_KEYS } from "@/features/sheet/notation";

describe("竖笛音色", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("七段单声道采样的顺序、时长与循环接缝符合播放器约定", () => {
    const wav = readFileSync(new URL("../../../public/audio/recorder.wav", import.meta.url));
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt16LE(34)).toBe(16);
    const pcm = wav.subarray(wav.indexOf("data") + 8);
    expect(pcm.length).toBe(7 * 38400 * 2);
    const frequencies = [523, 587, 659, 698, 784, 880, 988];
    for (const [index, hz] of frequencies.entries()) {
      const sample = (frame: number) => pcm.readInt16LE((index * 38400 + frame) * 2);
      // 气声和泛音会在零点附近反复过零，只统计跨过正负阈值的完整周期。
      let crossings = 0;
      let negative = false;
      for (let i = 9600; i < 33600; i++) {
        if (sample(i) < -800) negative = true;
        if (negative && sample(i) > 800) {
          crossings++;
          negative = false;
        }
      }
      expect(Math.abs(crossings - hz)).toBeLessThan(4);
      expect(Math.abs(sample(9600) - sample(37440))).toBeLessThan(10);
    }
  });

  it("首页预加载与曲谱页复用一次下载和解码，各键独立起音、循环、按时收尾", async () => {
    const buffer = {};
    const decode = vi.fn(async () => buffer);
    vi.stubGlobal(
      "OfflineAudioContext",
      class {
        decodeAudioData = decode;
      },
    );
    const request = vi.fn(async () => new Response(new ArrayBuffer(8)));
    vi.stubGlobal("fetch", request);
    const preload = loadRecorderSamples();
    expect(loadRecorderSamples()).toBe(preload);
    await preload;
    expect(request).toHaveBeenCalledWith("/audio/recorder.wav");
    expect(request).toHaveBeenCalledOnce();
    expect(decode).toHaveBeenCalledOnce();
    for (const [index, note] of NOTE_KEYS.entries()) {
      const source = {
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        start: vi.fn(),
        stop: vi.fn(),
        connect: vi.fn((node) => node),
      };
      const gain = { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
      const connect = vi.fn();
      const context = {
        createBufferSource: () => source,
        createGain: () => ({ gain, connect }),
      };
      const channel = {} as AudioNode;
      playTone(context as unknown as AudioContext, note.key, 1, 4, "recorder", 0, channel);
      expect(connect).toHaveBeenCalledWith(channel);
      expect(source.buffer).toBe(buffer);
      expect(source.start).toHaveBeenCalledWith(1, index * 1.6);
      expect(source.loop).toBe(true);
      expect(source.loopStart).toBeCloseTo(index * 1.6 + 0.4);
      expect(source.loopEnd).toBeCloseTo(index * 1.6 + 1.56);
      expect(gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 5.08);
      expect(source.stop).toHaveBeenCalledWith(5.08);
    }
    await loadRecorderSamples();
    expect(request).toHaveBeenCalledOnce();
    expect(decode).toHaveBeenCalledOnce();
  });

  it("下载或解码失败后只在重试时重新请求，重试成功后复用缓存", async () => {
    vi.resetModules();
    const { loadRecorderSamples } = await import("@/features/sheet/audio");
    const decode = vi.fn().mockRejectedValueOnce(new Error("decode")).mockResolvedValue({});
    vi.stubGlobal(
      "OfflineAudioContext",
      class {
        decodeAudioData = decode;
      },
    );
    const request = vi
      .fn(async () => new Response(new ArrayBuffer(8)))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", request);
    await loadRecorderSamples();
    expect(request).toHaveBeenCalledOnce();
    expect(decode).not.toHaveBeenCalled();
    await loadRecorderSamples();
    expect(request).toHaveBeenCalledTimes(2);
    expect(decode).toHaveBeenCalledOnce();
    await Promise.all([loadRecorderSamples(), loadRecorderSamples()]);
    await loadRecorderSamples();
    expect(request).toHaveBeenCalledTimes(3);
    expect(decode).toHaveBeenCalledTimes(2);
  });
});

describe("monophonic key stack", () => {
  it("后按覆盖前按，松开后按的键时切回前一个仍按住的键", () => {
    const state = createMonophonicKeyState();

    expect(pushMonophonicKey(state, "A")).toBe("A");
    const firstToken = state.token;

    expect(pushMonophonicKey(state, "S")).toBe("S");
    expect(state.token).toBeGreaterThan(firstToken);
    const secondToken = state.token;

    expect(releaseMonophonicKey(state, "S")).toBe("A");
    expect(state.token).toBeGreaterThan(secondToken);

    expect(releaseMonophonicKey(state, "A")).toBeNull();
  });

  it("先松开前一个键时，当前发声的后按键不受打断", () => {
    const state = createMonophonicKeyState();

    pushMonophonicKey(state, "A");
    pushMonophonicKey(state, "S");
    const activeToken = state.token;

    expect(releaseMonophonicKey(state, "A")).toBe("S");
    expect(state.token).toBe(activeToken);
  });
});

describe("吉他音色", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("七段单声道和弦采样的格式、时长符合 2.8s 槽位约定", () => {
    const wav = readFileSync(new URL("../../../public/audio/guitar.wav", import.meta.url));
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt16LE(34)).toBe(16);
    const pcm = wav.subarray(wav.indexOf("data") + 8);
    expect(pcm.length).toBe(7 * 67200 * 2);
  });

  it("按需加载 guitar.wav，单次拨弦不循环并在下一和弦前平滑切音", async () => {
    const buffer = {};
    const decode = vi.fn(async () => buffer);
    vi.stubGlobal(
      "OfflineAudioContext",
      class {
        decodeAudioData = decode;
      },
    );
    const request = vi.fn(async () => new Response(new ArrayBuffer(8)));
    vi.stubGlobal("fetch", request);

    await loadInstrumentSamples("guitar");
    expect(request).toHaveBeenCalledWith("/audio/guitar.wav");

    const source = {
      buffer: null,
      loop: true,
      start: vi.fn(),
      stop: vi.fn(),
      connect: vi.fn((node) => node),
    };
    const gain = { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
    const connect = vi.fn();
    const context = {
      createBufferSource: () => source,
      createGain: () => ({ gain, connect }),
    };

    // 第 5 个和弦（J = G），持续 1.2 秒后被下一个和弦切断
    const channel = {} as AudioNode;
    playTone(context as unknown as AudioContext, "J", 2, 1.2, "guitar", 0, channel);
    expect(connect).toHaveBeenCalledWith(channel);
    expect(source.buffer).toBe(buffer);
    expect(source.loop).toBe(false);
    expect(source.start).toHaveBeenCalledWith(2, 4 * 2.8, 2.8);
    expect(gain.linearRampToValueAtTime.mock.calls[0][0]).toBe(0);
    expect(gain.linearRampToValueAtTime.mock.calls[0][1]).toBeCloseTo(3.215);
    expect(source.stop.mock.calls[0][0]).toBeCloseTo(3.22);
  });
});

it("地砖长按等待松手才收尾，谱面试听仍按时值结束", () => {
  const stop = vi.fn(),
    target = vi.fn();
  const ctx = {
    createOscillator: () => ({
      frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      setPeriodicWave: vi.fn(),
      connect: () => ({ connect: vi.fn() }),
      start: vi.fn(),
      stop,
    }),
    createGain: () => ({
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), setTargetAtTime: target },
    }),
    createPeriodicWave: vi.fn(),
  } as unknown as AudioContext;
  const held = startTileTone(ctx, "A", 1, 1);
  expect(stop).not.toHaveBeenCalled();
  held.release(4);
  expect(target).toHaveBeenLastCalledWith(0, 4, 0.024);
  expect(stop).toHaveBeenLastCalledWith(4.1);
  playTone(ctx, "J", 5, 0.5, "music_tiles");
  expect(stop).toHaveBeenLastCalledWith(5.6);
});
