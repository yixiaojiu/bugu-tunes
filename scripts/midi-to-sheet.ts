/**
 * 把 MIDI 的一段旋律转换成按键谱文本，输出到终端，由人工粘贴进 src/songs/ 并试听微调。
 *
 * 用法：node scripts/midi-to-sheet.ts <文件.mid> [--track 0] [--from 1] [--to 8] [--grid 2] [--min-pitch 55]
 * - 不传 --from/--to 时按小节列出整首旋律，用来找副歌所在的小节。
 * - --min-pitch 为参与提取旋律的最低 MIDI 音高，用来排除旋律停顿时露出来的左手低音；默认 0 即不排除。
 * - --grid 为每拍切分的格数：2 对齐到八分音符，4 对齐到十六分音符。
 *
 * 转换规则（游戏只有 C4–B4 七个白键）：
 * 1. 每个时间格只保留最高音，钢琴编曲里旋律通常在最上方。
 * 2. 整段移调，在「换白键的音」和「折叠八度的音」之间取代价最小的调。
 * 3. 仍是半音的换成向下最近的白键，超出这个八度的音折叠进来。
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import tonejsMidi from "@tonejs/midi";

const { Midi } = tonejsMidi;

/** 白键音级（C 大调）到游戏按键。 */
const WHITE_KEY_LETTERS: Record<number, string> = {
  0: "A",
  2: "S",
  4: "D",
  5: "F",
  7: "J",
  9: "K",
  11: "L",
};

interface MelodyNote {
  /** 相对选段起点的格子序号。 */
  step: number;
  /** 持续的格数。 */
  length: number;
  pitch: number;
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    track: { type: "string", default: "0" },
    from: { type: "string" },
    to: { type: "string" },
    grid: { type: "string", default: "2" },
    "min-pitch": { type: "string", default: "0" },
  },
});

const midi = new Midi(readFileSync(positionals[0]));
const track = midi.tracks[Number(values.track)];
const grid = Number(values.grid);
const minPitch = Number(values["min-pitch"]);
const stepTicks = midi.header.ppq / grid;
// MIDI 规范：没有拍号事件时按 4/4 处理。
const timeSignature = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4];
const beatsPerBar = (timeSignature[0] * 4) / timeSignature[1];
const stepsPerBar = beatsPerBar * grid;

// 先量化到格子，再在每个格子里取最高音。
const topNoteByStep = new Map<number, { pitch: number; endStep: number }>();
for (const note of track.notes.filter((item) => item.midi >= minPitch)) {
  const step = Math.round(note.ticks / stepTicks);
  const endStep = Math.max(step + 1, Math.round((note.ticks + note.durationTicks) / stepTicks));
  const current = topNoteByStep.get(step);
  if (current === undefined || note.midi > current.pitch) {
    topNoteByStep.set(step, { pitch: note.midi, endStep });
  }
}
const melody = [...topNoteByStep.entries()]
  .sort(([a], [b]) => a - b)
  .map(([step, note]) => ({ step, endStep: note.endStep, pitch: note.pitch }));

if (values.from === undefined || values.to === undefined) {
  printOverview();
} else {
  printSheet(Number(values.from), Number(values.to));
}

/** 按小节列出整首最高音旋律（未移调），附带时间，方便定位副歌。 */
function printOverview() {
  const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const lastBar = Math.ceil((melody.at(-1)!.step + 1) / stepsPerBar);
  for (let bar = 1; bar <= lastBar; bar += 1) {
    const barNotes = melody.filter((note) => Math.floor(note.step / stepsPerBar) === bar - 1);
    const seconds = midi.header.ticksToSeconds((bar - 1) * stepsPerBar * stepTicks);
    const names = barNotes.map(
      (note) => `${noteNames[note.pitch % 12]}${Math.floor(note.pitch / 12) - 1}`,
    );
    console.log(
      `${String(bar).padStart(3)} ${seconds.toFixed(1).padStart(6)}s  ${names.join(" ")}`,
    );
  }
}

function printSheet(fromBar: number, toBar: number) {
  const startStep = (fromBar - 1) * stepsPerBar;
  const endStep = toBar * stepsPerBar;
  const notes: MelodyNote[] = melody
    .filter((note) => note.step >= startStep && note.step < endStep)
    .map((note, index, list) => {
      const nextStep = list[index + 1]?.step ?? endStep;
      // 游戏里的音按下就会自然衰减，所以音一直延续到下一个音；只有空出一拍以上才记休止。
      const soundingEnd = nextStep - note.endStep >= grid ? note.endStep : nextStep;
      return { step: note.step - startStep, length: soundingEnd - note.step, pitch: note.pitch };
    });

  // 移调和所在八度一起选，代价 = 换白键的音 × 3 + 折叠八度的音：
  // 换白键只错一个半音；折叠会让旋律走向反过来，但连续多个音换错比偶尔折叠更难听出原曲。
  let bestShift = 0;
  let homeOctave = 0;
  let bestCost = Number.POSITIVE_INFINITY;
  for (const shift of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
    const snapCount = notes.filter(
      (note) => WHITE_KEY_LETTERS[(((note.pitch + shift) % 12) + 12) % 12] === undefined,
    ).length;
    const octaveCounts = new Map<number, number>();
    for (const note of notes) {
      const octave = Math.floor((note.pitch + shift) / 12);
      octaveCounts.set(octave, (octaveCounts.get(octave) ?? 0) + 1);
    }
    const [octave, inOctaveCount] = [...octaveCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    const cost = snapCount * 3 + (notes.length - inOctaveCount);
    if (cost < bestCost) {
      bestShift = shift;
      homeOctave = octave;
      bestCost = cost;
    }
  }

  let snappedCount = 0;
  let foldedCount = 0;
  const cells: string[] = Array.from({ length: endStep - startStep }, () => "-");
  let restStart = 0;
  for (const note of notes) {
    const shifted = note.pitch + bestShift;
    let pitchClass = ((shifted % 12) + 12) % 12;
    if (WHITE_KEY_LETTERS[pitchClass] === undefined) {
      pitchClass -= 1;
      snappedCount += 1;
    }
    if (Math.floor(shifted / 12) !== homeOctave) {
      foldedCount += 1;
    }
    if (restStart < note.step) {
      cells[restStart] = "0";
    }
    cells[note.step] = WHITE_KEY_LETTERS[pitchClass];
    restStart = note.step + note.length;
  }
  if (restStart < cells.length) {
    cells[restStart] = "0";
  }

  const bars: string[] = [];
  for (let bar = 0; bar < cells.length / stepsPerBar; bar += 1) {
    const beats: string[] = [];
    for (let beat = 0; beat < beatsPerBar; beat += 1) {
      const offset = bar * stepsPerBar + beat * grid;
      let beatCells = cells.slice(offset, offset + grid);
      // 偶数位以外全是延长时，可以把一拍的切分减半，例如 [K-J-] 写成 [KJ]。
      while (beatCells.length > 1 && beatCells.every((cell, i) => i % 2 === 0 || cell === "-")) {
        beatCells = beatCells.filter((_, i) => i % 2 === 0);
      }
      beats.push(beatCells.length === 1 ? beatCells[0] : `[${beatCells.join("")}]`);
    }
    bars.push(beats.join(" "));
  }

  // MIDI 规范：没有速度事件时按 120 BPM 处理。
  const bpm = Math.round(
    midi.header.tempos.findLast((tempo) => tempo.ticks <= startStep * stepTicks)?.bpm ?? 120,
  );
  console.log(
    `bpm: ${bpm}，移调 ${bestShift} 个半音，换成白键 ${snappedCount} 个音，折叠八度 ${foldedCount} 个音，共 ${notes.length} 个音`,
  );
  console.log("");
  for (let i = 0; i < bars.length; i += 2) {
    console.log(`${bars.slice(i, i + 2).join(" | ")} |`);
  }
}
