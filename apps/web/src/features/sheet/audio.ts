import { useEffect, useSyncExternalStore } from "react";
import {
  DEFAULT_INSTRUMENT,
  type InstrumentId,
  NOTE_KEYS,
  type NoteKey,
} from "@/features/sheet/notation";

/** do 到 ti 对应 C5–B5，即高音竖笛最低的一个八度；再低的音区在电脑扬声器上会发闷。 */
const NOTE_FREQUENCIES: Record<NoteKey, number> = {
  A: 523.25,
  S: 587.33,
  D: 659.26,
  F: 698.46,
  J: 783.99,
  K: 880.0,
  L: 987.77,
};

const INSTRUMENT_AUDIO_CONFIG: Record<
  Exclude<InstrumentId, "music_tiles">,
  { url: string; slotSeconds: number }
> = {
  recorder: { url: "/audio/recorder.wav", slotSeconds: 1.6 },
  guitar: { url: "/audio/guitar.wav", slotSeconds: 2.8 },
};

let audioContext: AudioContext | null = null;
export type SampleStatus = "loading" | "ready" | "error";

interface SampleSlot {
  status: SampleStatus;
  buffer: AudioBuffer | null;
  request: Promise<void> | null;
  listeners: Set<() => void>;
}

const sampleSlots: Record<InstrumentId, SampleSlot> = {
  music_tiles: { status: "ready", buffer: null, request: null, listeners: new Set() },
  recorder: { status: "loading", buffer: null, request: null, listeners: new Set() },
  guitar: { status: "loading", buffer: null, request: null, listeners: new Set() },
};

function setSampleStatus(instrument: InstrumentId, next: SampleStatus) {
  const slot = sampleSlots[instrument];
  slot.status = next;
  for (const notify of slot.listeners) notify();
}

/** 按乐器按需下载并解码采样 WAV；多次并发调用共享同一份请求，失败后允许重试。 */
export function loadInstrumentSamples(
  instrument: InstrumentId = DEFAULT_INSTRUMENT,
): Promise<void> {
  const slot = sampleSlots[instrument];
  if (slot.request) return slot.request;
  if (instrument === "music_tiles") return Promise.resolve();
  const { url } = INSTRUMENT_AUDIO_CONFIG[instrument];
  setSampleStatus(instrument, "loading");
  slot.request = fetch(url)
    .then(async (response) => {
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      const decoder = new OfflineAudioContext(1, 1, 24000);
      slot.buffer = await decoder.decodeAudioData(await response.arrayBuffer());
      setSampleStatus(instrument, "ready");
    })
    .catch(() => {
      slot.request = null;
      setSampleStatus(instrument, "error");
    });
  return slot.request;
}

export function loadRecorderSamples(): Promise<void> {
  return loadInstrumentSamples("recorder");
}

export function useInstrumentSamples(instrument: InstrumentId = DEFAULT_INSTRUMENT): SampleStatus {
  useEffect(() => {
    if (sampleSlots[instrument].status === "loading") {
      void loadInstrumentSamples(instrument);
    }
  }, [instrument]);

  return useSyncExternalStore(
    (onChange) => {
      const slot = sampleSlots[instrument];
      slot.listeners.add(onChange);
      return () => slot.listeners.delete(onChange);
    },
    () => sampleSlots[instrument].status,
    () => "loading" as const,
  );
}

export function useRecorderSamples(): SampleStatus {
  return useInstrumentSamples("recorder");
}

/**
 * 取得全站共用的 AudioContext。
 * 浏览器要求在用户手势里创建或恢复音频，所以只能在点击、按键的处理函数里调用。
 */
export async function prepareAudio(): Promise<AudioContext> {
  if (audioContext === null) {
    audioContext = new AudioContext();
  }
  if (audioContext.state !== "running") {
    await audioContext.resume();
  }
  return audioContext;
}

/** 起音时长，单位：秒；笛子靠吹气起音，比拨弦慢。 */
const ATTACK_SECONDS = 0.06;
/** 收尾的衰减时间常数，单位：秒；停止后约 5 倍时间内声音消失。 */
const RELEASE_TIME_CONSTANT = 0.04;

/** 竖笛的泛音构成：[倍频, 相对音量]；以基音为主，奇次泛音略强于偶次，听起来更空灵；泛音太弱会发闷。 */
const RECORDER_HARMONICS: [number, number][] = [
  [1, 1],
  [2, 0.22],
  [3, 0.3],
  [4, 0.08],
  [5, 0.1],
];

let noiseBuffer: AudioBuffer | null = null;

/** 一秒白噪音，循环播放后经滤波模拟吹气声；每个 AudioContext 只生成一次。 */
function getNoiseBuffer(context: AudioContext) {
  if (noiseBuffer === null) {
    noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.random() * 2 - 1;
    }
  }
  return noiseBuffer;
}

interface InstrumentVoice {
  /** 在音频时钟的 `time` 秒处开始收尾，收尾结束后释放所有节点。 */
  release: (time: number) => void;
  /** 立即淡出并停止（用于暂停、切弦或切换曲目时及时切断声音）。 */
  cancel: (now: number) => void;
}

// 竖笛 WAV 依照 NOTE_KEYS 排列，每音 1.6 秒。起音只播放一次，循环结束后留 40ms 重采样余量。
function startRecorderVoice(
  context: AudioContext,
  key: NoteKey,
  time: number,
  output: AudioNode = context.destination,
): InstrumentVoice {
  const offset = NOTE_KEYS.findIndex((note) => note.key === key) * 1.6;
  const source = context.createBufferSource();
  source.buffer = sampleSlots.recorder.buffer;
  source.loop = true;
  source.loopStart = offset + 0.4;
  source.loopEnd = offset + 1.56;
  const volume = context.createGain();
  source.connect(volume).connect(output);
  source.start(time, offset);

  return {
    release(releaseTime) {
      volume.gain.setValueAtTime(1, releaseTime);
      volume.gain.linearRampToValueAtTime(0, releaseTime + 0.08);
      source.stop(releaseTime + 0.08);
    },
    cancel(now) {
      try {
        volume.gain.cancelScheduledValues(now);
        if (now < time) {
          volume.gain.setValueAtTime(0, now);
          source.stop(now);
        } else {
          volume.gain.setValueAtTime(volume.gain.value, now);
          volume.gain.linearRampToValueAtTime(0, now + 0.02);
          source.stop(now + 0.025);
        }
      } catch {
        // 已经结束的音源忽略停止异常。
      }
    },
  };
}

// 吉他 WAV 依照 NOTE_KEYS（C–G7）排列，每和弦 2.8 秒，单次拨弦自然衰减，不循环。
function startGuitarVoice(
  context: AudioContext,
  key: NoteKey,
  time: number,
  output: AudioNode = context.destination,
): InstrumentVoice {
  const { slotSeconds } = INSTRUMENT_AUDIO_CONFIG.guitar;
  const offset = NOTE_KEYS.findIndex((note) => note.key === key) * slotSeconds;
  const source = context.createBufferSource();
  source.buffer = sampleSlots.guitar.buffer;
  source.loop = false;
  const volume = context.createGain();
  source.connect(volume).connect(output);
  source.start(time, offset, slotSeconds);

  return {
    release(releaseTime) {
      // 吉他新和弦切音或排程到达边界时做 15ms 顺滑切音，避免爆音。
      if (releaseTime >= time + slotSeconds) {
        return;
      }
      volume.gain.setValueAtTime(1, releaseTime);
      volume.gain.linearRampToValueAtTime(0, releaseTime + 0.015);
      source.stop(releaseTime + 0.02);
    },
    cancel(now) {
      try {
        volume.gain.cancelScheduledValues(now);
        if (now < time) {
          volume.gain.setValueAtTime(0, now);
          source.stop(now);
        } else {
          volume.gain.setValueAtTime(volume.gain.value, now);
          volume.gain.linearRampToValueAtTime(0, now + 0.015);
          source.stop(now + 0.02);
        }
      } catch {
        // 已经结束的音源忽略停止异常。
      }
    },
  };
}

export function startTileTone(context: AudioContext, key: NoteKey, octave: number, time: number) {
  const tone = context.createOscillator();
  const hz = NOTE_FREQUENCIES[key] * 2 ** (octave - 1);
  const attack = 0.004;
  // 起音略低，随后稳定在目标音高。踩住时维持响度，离开后独立收尾。
  tone.frequency.setValueAtTime(hz * 0.975, time);
  tone.frequency.exponentialRampToValueAtTime(hz, time + 0.018);
  tone.setPeriodicWave(
    context.createPeriodicWave(new Float32Array(4), new Float32Array([0, 1, 0.21, 0.025])),
  );
  const env = context.createGain();
  env.gain.setValueAtTime(0, time);
  env.gain.linearRampToValueAtTime(0.26, time + attack);
  env.gain.setTargetAtTime(0.14, time + attack, 0.016);
  tone.connect(env).connect(context.destination);
  tone.start(time);

  return {
    release(end: number) {
      env.gain.setTargetAtTime(0, end, 0.024);
      tone.stop(end + 0.1);
    },
    cancel: (now: number) => tone.stop(now),
  };
}

/**
 * 在音频时钟的 `time` 秒处开始吹一个竖笛音，持续到调用 release 为止。
 * 声音由三部分组成：带颤音的基音与泛音、起音瞬间的气声、贯穿全程的轻微气息。
 */
export function startSynthVoice(
  context: AudioContext,
  key: NoteKey,
  time: number,
): InstrumentVoice {
  const frequency = NOTE_FREQUENCIES[key];

  const output = context.createGain();
  output.gain.setValueAtTime(0.0001, time);
  output.gain.exponentialRampToValueAtTime(0.2, time + ATTACK_SECONDS);
  output.connect(context.destination);

  // 只压掉最刺耳的高频；截止频率太低会发闷。
  const toneFilter = context.createBiquadFilter();
  toneFilter.type = "lowpass";
  toneFilter.frequency.value = frequency * 8;
  toneFilter.connect(output);

  // 起音稳定后才渐入颤音，像吹奏者稳住气息后再揉音。
  const vibrato = context.createOscillator();
  vibrato.frequency.value = 5.2;
  const vibratoDepth = context.createGain();
  vibratoDepth.gain.setValueAtTime(0, time);
  vibratoDepth.gain.setValueAtTime(0, time + 0.2);
  vibratoDepth.gain.linearRampToValueAtTime(frequency * 0.006, time + 0.5);
  vibrato.connect(vibratoDepth);

  const sources: AudioScheduledSourceNode[] = [vibrato];
  for (const [multiple, level] of RECORDER_HARMONICS) {
    const partial = context.createOscillator();
    partial.type = "sine";
    partial.frequency.value = frequency * multiple;
    vibratoDepth.connect(partial.frequency);
    const partialGain = context.createGain();
    partialGain.gain.value = level;
    partial.connect(partialGain).connect(toneFilter);
    sources.push(partial);
  }

  // 气声：起音瞬间较明显的「噗」，随后降为很轻的持续气息。
  const breath = context.createBufferSource();
  breath.buffer = getNoiseBuffer(context);
  breath.loop = true;
  const breathFilter = context.createBiquadFilter();
  breathFilter.type = "bandpass";
  breathFilter.frequency.value = frequency * 3;
  breathFilter.Q.value = 0.6;
  const breathGain = context.createGain();
  breathGain.gain.setValueAtTime(0.0001, time);
  breathGain.gain.exponentialRampToValueAtTime(0.35, time + 0.02);
  breathGain.gain.exponentialRampToValueAtTime(0.1, time + 0.15);
  breath.connect(breathFilter).connect(breathGain).connect(output);
  sources.push(breath);

  for (const source of sources) {
    source.start(time);
  }

  return {
    release(releaseTime) {
      output.gain.cancelScheduledValues(releaseTime);
      output.gain.setTargetAtTime(0.0001, releaseTime, RELEASE_TIME_CONSTANT);
      for (const source of sources) {
        source.stop(releaseTime + RELEASE_TIME_CONSTANT * 6);
      }
    },
    cancel(now) {
      try {
        output.gain.cancelScheduledValues(now);
        if (now < time) {
          output.gain.setValueAtTime(0.0001, now);
          for (const source of sources) {
            source.stop(now);
          }
        } else {
          output.gain.setValueAtTime(Math.max(0.0001, output.gain.value), now);
          output.gain.linearRampToValueAtTime(0.0001, now + 0.02);
          for (const source of sources) {
            source.stop(now + 0.025);
          }
        }
      } catch {
        // 已经结束的音源忽略停止异常。
      }
    },
  };
}

/**
 * 在音频时钟的 `time` 秒处播放一个音符或和弦，用于试听排程。
 * @param duration 竖笛为音符持续秒数；吉他为直到下一和弦切音前的最大发声窗口（自然余音最长 2.8s）。
 * @returns 可立即取消该音符的清理函数。
 */
export function playTone(
  context: AudioContext,
  key: NoteKey,
  time: number,
  duration: number,
  instrument: InstrumentId = DEFAULT_INSTRUMENT,
  octave = 0,
  output: AudioNode = context.destination,
): (now: number) => void {
  if (instrument === "music_tiles") {
    const voice = startTileTone(context, key, octave, time);
    voice.release(time + duration);
    return voice.cancel;
  }
  const voice =
    instrument === "guitar"
      ? startGuitarVoice(context, key, time, output)
      : startRecorderVoice(context, key, time, output);
  voice.release(time + duration);
  return (now) => voice.cancel(now);
}

/**
 * 单音后按优先按键栈：按按下顺序保存当前按住的键，栈顶（最后一个）即为当前发声音。
 * 与游戏内竖笛手感一致：后按覆盖前按，松开后键自动切回前键，先松前键不打断后键。
 */
export interface MonophonicKeyState {
  stack: NoteKey[];
  /** 每次目标发声音变化时递增，用于区分需要重新发声的切换与无需变动的松键。 */
  token: number;
}

export function createMonophonicKeyState(): MonophonicKeyState {
  return { stack: [], token: 0 };
}

export function pushMonophonicKey(state: MonophonicKeyState, key: NoteKey): NoteKey {
  const existingIndex = state.stack.indexOf(key);
  if (existingIndex !== -1) {
    state.stack.splice(existingIndex, 1);
  }
  state.stack.push(key);
  state.token += 1;
  return key;
}

export function releaseMonophonicKey(state: MonophonicKeyState, key: NoteKey): NoteKey | null {
  const existingIndex = state.stack.indexOf(key);
  if (existingIndex === -1) {
    return state.stack.at(-1) ?? null;
  }
  const wasTop = existingIndex === state.stack.length - 1;
  state.stack.splice(existingIndex, 1);
  if (wasTop) {
    state.token += 1;
  }
  return state.stack.at(-1) ?? null;
}

const heldKeyState = createMonophonicKeyState();
let activeRecorderVoice: { token: number; voice: InstrumentVoice } | null = null;
let activeGuitarVoice: InstrumentVoice | null = null;

function syncActiveRecorderVoice(context: AudioContext) {
  const targetKey = heldKeyState.stack.at(-1) ?? null;
  if (targetKey === null) {
    activeRecorderVoice?.voice.release(context.currentTime);
    activeRecorderVoice = null;
    return;
  }
  if (activeRecorderVoice !== null && activeRecorderVoice.token === heldKeyState.token) {
    return;
  }
  activeRecorderVoice?.voice.release(context.currentTime);
  activeRecorderVoice = {
    token: heldKeyState.token,
    voice: startRecorderVoice(context, targetKey, context.currentTime),
  };
}

/**
 * 玩家按下一个键：
 * - 竖笛：立即切到该音（单音后按优先，持续发声直到松键）。
 * - 吉他：立即切断上一和弦的余音并单次拨响新和弦（长按无效、松键不截断）。
 */
export async function pressKeyTone(key: NoteKey, instrument: InstrumentId = DEFAULT_INSTRUMENT) {
  if (instrument === "guitar") {
    const context = await prepareAudio();
    activeGuitarVoice?.cancel(context.currentTime);
    activeGuitarVoice = startGuitarVoice(context, key, context.currentTime);
    return;
  }
  pushMonophonicKey(heldKeyState, key);
  const context = await prepareAudio();
  syncActiveRecorderVoice(context);
}

/** 玩家松开一个键：竖笛停止或回切到前一个按住的键；吉他单点自然余音不受松键影响。 */
export async function releaseKeyTone(key: NoteKey, instrument: InstrumentId = DEFAULT_INSTRUMENT) {
  if (instrument === "guitar") {
    return;
  }
  releaseMonophonicKey(heldKeyState, key);
  const context = await prepareAudio();
  syncActiveRecorderVoice(context);
}

/** 节奏模式预备拍的提示音，`accent` 为每小节第一拍。 */
export function playClick(context: AudioContext, time: number, accent: boolean) {
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, time);
  envelope.gain.exponentialRampToValueAtTime(accent ? 0.3 : 0.18, time + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);
  envelope.connect(context.destination);

  const click = context.createOscillator();
  click.type = "sine";
  click.frequency.value = accent ? 1320 : 990;
  click.connect(envelope);
  click.start(time);
  click.stop(time + 0.1);
}
