import type { NoteKey } from "@/features/sheet/notation";

/** do 到 ti 对应 C4–B4。 */
const NOTE_FREQUENCIES: Record<NoteKey, number> = {
  A: 261.63,
  S: 293.66,
  D: 329.63,
  F: 349.23,
  J: 392.0,
  K: 440.0,
  L: 493.88,
};

let audioContext: AudioContext | null = null;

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

/**
 * 在音频时钟的 `time` 秒处发一个音，音色接近八音盒：三角波打底，叠一点高八度正弦波提亮。
 * @param duration 音符时值，单位：秒；过短的音也至少保留一段余音。
 */
export function playTone(context: AudioContext, key: NoteKey, time: number, duration: number) {
  const frequency = NOTE_FREQUENCIES[key];
  const holdEnd = time + Math.max(duration, 0.25);
  const releaseEnd = holdEnd + 0.35;

  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, time);
  envelope.gain.exponentialRampToValueAtTime(0.28, time + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.12, holdEnd);
  envelope.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);
  envelope.connect(context.destination);

  const body = context.createOscillator();
  body.type = "triangle";
  body.frequency.value = frequency;
  body.connect(envelope);

  const shimmer = context.createOscillator();
  const shimmerGain = context.createGain();
  shimmer.type = "sine";
  shimmer.frequency.value = frequency * 2;
  shimmerGain.gain.value = 0.18;
  shimmer.connect(shimmerGain).connect(envelope);

  body.start(time);
  shimmer.start(time);
  body.stop(releaseEnd);
  shimmer.stop(releaseEnd);
}

/** 玩家按键时立即发声。 */
export async function playKeyNow(key: NoteKey) {
  const context = await prepareAudio();
  playTone(context, key, context.currentTime, 0.3);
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
