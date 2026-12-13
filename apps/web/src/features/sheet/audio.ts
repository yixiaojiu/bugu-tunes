import { useEffect, useSyncExternalStore } from "react";
import { NOTE_KEYS, type NoteKey } from "@/features/sheet/notation";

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

let audioContext: AudioContext | null = null;
type SampleStatus = "loading" | "ready" | "error";
let sampleStatus: SampleStatus = "loading";
let sampleBuffer: AudioBuffer | null = null;
let sampleRequest: Promise<void> | null = null;
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function setSampleStatus(next: SampleStatus) {
  sampleStatus = next;
  for (const notify of listeners) notify();
}

// 首页预加载与直接进入曲谱共用一次下载、解码。失败后由用户主动重试。
export function loadRecorderSamples(): Promise<void> {
  if (sampleRequest) return sampleRequest;
  setSampleStatus("loading");
  sampleRequest = fetch("/audio/recorder.wav")
    .then(async (response) => {
      if (!response.ok) throw new Error(`recorder.wav: HTTP ${response.status}`);
      const decoder = new OfflineAudioContext(1, 1, 24000);
      sampleBuffer = await decoder.decodeAudioData(await response.arrayBuffer());
      setSampleStatus("ready");
    })
    .catch(() => {
      sampleRequest = null;
      setSampleStatus("error");
    });
  return sampleRequest;
}

export function useRecorderSamples(): SampleStatus {
  useEffect(() => {
    if (sampleStatus === "loading") void loadRecorderSamples();
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => sampleStatus,
    () => "loading" as const,
  );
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

interface FluteVoice {
  /** 在音频时钟的 `time` 秒处开始收尾，收尾结束后释放所有节点。 */
  release: (time: number) => void;
}

// WAV 依照 NOTE_KEYS 排列，每音 1.6 秒。起音只播放一次，循环结束后留 40ms 重采样余量。
function startFluteVoice(context: AudioContext, key: NoteKey, time: number): FluteVoice {
  const offset = NOTE_KEYS.findIndex((note) => note.key === key) * 1.6;
  const source = context.createBufferSource();
  source.buffer = sampleBuffer;
  source.loop = true;
  source.loopStart = offset + 0.4;
  source.loopEnd = offset + 1.56;
  const volume = context.createGain();
  source.connect(volume).connect(context.destination);
  source.start(time, offset);

  return {
    release(releaseTime) {
      volume.gain.setValueAtTime(1, releaseTime);
      volume.gain.linearRampToValueAtTime(0, releaseTime + 0.08);
      source.stop(releaseTime + 0.08);
    },
  };
}

/**
 * 在音频时钟的 `time` 秒处开始吹一个竖笛音，持续到调用 release 为止。
 * 声音由三部分组成：带颤音的基音与泛音、起音瞬间的气声、贯穿全程的轻微气息。
 */
export function startSynthVoice(context: AudioContext, key: NoteKey, time: number): FluteVoice {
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
  };
}

/**
 * 在音频时钟的 `time` 秒处吹一个持续 `duration` 秒的竖笛音，用于试听排程。
 * @param duration 音符时值，单位：秒；到时后柔和收尾。
 */
export function playTone(context: AudioContext, key: NoteKey, time: number, duration: number) {
  startFluteVoice(context, key, time).release(time + duration);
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
let activeVoice: { token: number; voice: FluteVoice } | null = null;

function syncActiveVoice(context: AudioContext) {
  const targetKey = heldKeyState.stack.at(-1) ?? null;
  if (targetKey === null) {
    activeVoice?.voice.release(context.currentTime);
    activeVoice = null;
    return;
  }
  if (activeVoice !== null && activeVoice.token === heldKeyState.token) {
    return;
  }
  activeVoice?.voice.release(context.currentTime);
  activeVoice = {
    token: heldKeyState.token,
    voice: startFluteVoice(context, targetKey, context.currentTime),
  };
}

/** 玩家按下一个键：立即切到该音（单音后按优先，与游戏内竖笛一致）。 */
export async function pressKeyTone(key: NoteKey) {
  pushMonophonicKey(heldKeyState, key);
  const context = await prepareAudio();
  syncActiveVoice(context);
}

/** 玩家松开一个键：若它是当前发声音则停止，并自动切回此前仍按住的最后一个键。 */
export async function releaseKeyTone(key: NoteKey) {
  releaseMonophonicKey(heldKeyState, key);
  const context = await prepareAudio();
  syncActiveVoice(context);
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
