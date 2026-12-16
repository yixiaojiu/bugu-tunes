import { ValidationError } from "./language";
/** 当前支持的乐器标识，未来游戏上线新乐器时在此扩展。 */
export const INSTRUMENTS = ["recorder", "guitar"] as const;

export type InstrumentId = (typeof INSTRUMENTS)[number];

export const DEFAULT_INSTRUMENT: InstrumentId = "recorder";

/** 游戏乐器的 7 个音，按音高从低到高排列；游戏不能切换八度，也没有半音。 */
export const NOTE_KEYS = [
  { key: "A", degree: 1, solfege: "do" },
  { key: "S", degree: 2, solfege: "re" },
  { key: "D", degree: 3, solfege: "mi" },
  { key: "F", degree: 4, solfege: "fa" },
  { key: "J", degree: 5, solfege: "sol" },
  { key: "K", degree: 6, solfege: "la" },
  { key: "L", degree: 7, solfege: "ti" },
] as const;

export type NoteKey = (typeof NOTE_KEYS)[number]["key"];

/** 吉他 7 键对应的和弦名（与游戏内键位一一对应）。 */
export const GUITAR_CHORDS: Record<NoteKey, string> = {
  A: "C",
  S: "Dm",
  D: "Em",
  F: "F",
  J: "G",
  K: "Am",
  L: "G7",
};

export interface InstrumentKeySpec {
  key: NoteKey;
  degree: number;
  /** 手机端键位大字（竖笛为 1–7，吉他为 C–G7）。 */
  mobileLabel: string;
  /** 竖笛为唱名 do–ti；吉他不需要额外副标题时为空。 */
  mobileSubLabel: string | null;
  /** PC 字母模式下的副标注（竖笛为 1–7，吉他为 C–G7）。 */
  keyboardSubLabel: string;
  /** 语音/提示用名称（do–ti 或 C–G7）。 */
  soundName: string;
}

const INSTRUMENT_KEY_SPECS: Record<InstrumentId, readonly InstrumentKeySpec[]> = {
  recorder: NOTE_KEYS.map((item) => ({
    key: item.key,
    degree: item.degree,
    mobileLabel: String(item.degree),
    mobileSubLabel: item.solfege,
    keyboardSubLabel: String(item.degree),
    soundName: item.solfege,
  })),
  guitar: NOTE_KEYS.map((item) => ({
    key: item.key,
    degree: item.degree,
    mobileLabel: String(item.degree),
    mobileSubLabel: GUITAR_CHORDS[item.key],
    keyboardSubLabel: GUITAR_CHORDS[item.key],
    soundName: GUITAR_CHORDS[item.key],
  })),
};

export function resolveInstrument(instrument?: InstrumentId): InstrumentId {
  return instrument ?? DEFAULT_INSTRUMENT;
}

export function getInstrumentKeys(instrument: InstrumentId): readonly InstrumentKeySpec[] {
  return INSTRUMENT_KEY_SPECS[instrument];
}

export function getInstrumentKeySpec(instrument: InstrumentId, key: NoteKey): InstrumentKeySpec {
  return INSTRUMENT_KEY_SPECS[instrument].find((item) => item.key === key)!;
}

/** 谱面上按键的标注方式：PC 版游戏按键盘字母，手机版游戏点数字或和弦按钮。 */
export type KeyLabel = "keyboard" | "number";

export interface Song {
  /** 谱面的永久标识，8 位小写字母和数字，用在 /song?id= 里；与标题无关，改标题不影响已分享的链接。 */
  id: string;
  /** 适用乐器；缺省视为当前主乐器 "recorder"（竖笛），为未来多乐器与用户上传预留。 */
  instrument?: InstrumentId;
  title: string;
  /* subtitle、author、author_url、notes、tags、difficulty 均为可选，不填时页面上不显示。 */
  /** 原名或出处，例如日文曲名、「原创」。 */
  subtitle?: string;
  /** 谱面整理者；内置谱面为「布谷小调」，玩家导入或投稿的谱面为玩家昵称。 */
  author?: string;
  /** 整理者的个人主页链接（如 GitHub、B 站主页），仅支持 http:// 或 https://。 */
  author_url?: string;
  /** 改编说明、参考来源或演奏备注（可选，展示在谱面页）。 */
  notes?: string;
  tags?: string[];
  difficulty?: 1 | 2 | 3;
  bpm: number;
  /**
   * 谱面文本：空白分隔的每个记号占一拍。
   * `A`–`L` 为音，`-` 延长上一个音（或休止），`0` 休止，`[..]` 把一拍平分给括号内的记号，`|` 为小节线。
   */
  sheet: string;
}

export type StepSymbol = NoteKey | "-" | "0";

export interface SheetStep {
  symbol: StepSymbol;
  /** 这一格发声或延长的音在 notes 中的下标；休止为 null。 */
  noteIndex: number | null;
}

/** 一拍内平分的格子，普通一拍只有一格。 */
export type SheetBeat = SheetStep[];

export type SheetBar = SheetBeat[];

export interface SheetNote {
  key: NoteKey;
  /** 起始位置，单位：拍。 */
  start: number;
  /** 时值，单位：拍。 */
  duration: number;
  barIndex: number;
}

/** 校验是否为合法的 http:// 或 https:// 链接，避免外部数据注入危险协议。 */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export interface ParsedSheet {
  bars: SheetBar[];
  notes: SheetNote[];
  totalBeats: number;
}

/** 选中的连续小节区间（0-based，包含两端）。 */
export type BarRange = readonly [startBar: number, endBar: number];

export interface SlicedNote extends SheetNote {
  /** 在整首谱面 sheet.notes 中的下标，用于高亮与判定回显。 */
  originalIndex: number;
}

export interface SheetSlice {
  notes: SlicedNote[];
  totalBeats: number;
}

/**
 * 截取指定小节区间内的音符和总拍数，供试听、跟弹和节奏模式局部练习使用。
 * barRange 为 null 时返回整首谱面；音符起始拍归一化为相对区间开头的拍数，
 * 跨出区间末尾的延音时值会被截断到区间边界，避免循环播放时与下一轮重叠。
 */
export function sliceSheetByBars(sheet: ParsedSheet, barRange: BarRange | null): SheetSlice {
  const startBar = barRange === null ? 0 : barRange[0];
  const endBar = barRange === null ? sheet.bars.length - 1 : barRange[1];

  let startBeat = 0;
  for (let index = 0; index < startBar; index += 1) {
    startBeat += sheet.bars[index].length;
  }

  let endBeat = startBeat;
  for (let index = startBar; index <= endBar; index += 1) {
    endBeat += sheet.bars[index].length;
  }

  const notes: SlicedNote[] = [];
  sheet.notes.forEach((note, originalIndex) => {
    if (note.barIndex >= startBar && note.barIndex <= endBar) {
      notes.push({
        ...note,
        originalIndex,
        start: note.start - startBeat,
        duration: Math.min(note.duration, endBeat - note.start),
      });
    }
  });

  return { notes, totalBeats: endBeat - startBeat };
}

const SYMBOL_TO_NOTE_KEY: Record<string, NoteKey> = Object.fromEntries(
  NOTE_KEYS.flatMap(({ key, degree }) => [
    [key, key],
    [key.toLowerCase(), key],
    [String(degree), key],
  ]),
);

/**
 * 将谱面文本中的数字简谱（1–7）与小写字母（a–l）统一归一化为标准大写按键（A S D F J K L）。
 * 休止 0、延音 -、小节线 |、方括号与无法识别的非法字符保持原样。
 */
export function normalizeSheetToLetters(sheet: string): string {
  return sheet.replace(/[1-7a-z]/g, (char) => SYMBOL_TO_NOTE_KEY[char] ?? char);
}

const BRACKET_PATTERN = /^\[([^\]]+)\]$/;

export function parseSheet(sheet: string): ParsedSheet {
  const bars: SheetBar[] = [];
  const notes: SheetNote[] = [];
  let beatCursor = 0;
  let heldNoteIndex: number | null = null;

  const barTexts = sheet
    .split("|")
    .map((text) => text.trim())
    .filter((text) => text !== "");

  for (const barText of barTexts) {
    const barIndex = bars.length;
    const bar: SheetBar = [];

    for (const token of barText.split(/\s+/)) {
      const bracket = token.match(BRACKET_PATTERN);
      const symbols = bracket ? [...bracket[1]] : [token];
      const stepLength = 1 / symbols.length;
      const beat: SheetBeat = [];

      for (const symbol of symbols) {
        let normalizedSymbol: StepSymbol;
        if (symbol === "-") {
          if (heldNoteIndex !== null) {
            notes[heldNoteIndex].duration += stepLength;
          }
          normalizedSymbol = "-";
        } else if (symbol === "0") {
          heldNoteIndex = null;
          normalizedSymbol = "0";
        } else {
          const noteKey = SYMBOL_TO_NOTE_KEY[symbol];
          if (noteKey === undefined) {
            throw new ValidationError({
              "zh-CN": `无法识别的谱面记号「${symbol}」，出现在第 ${barIndex + 1} 小节`,
              en: `Unknown symbol “${symbol}” in bar ${barIndex + 1}.`,
              ja: `第${barIndex + 1}小節の「${symbol}」は使えない記号です。`,
            });
          }
          notes.push({ key: noteKey, start: beatCursor, duration: stepLength, barIndex });
          heldNoteIndex = notes.length - 1;
          normalizedSymbol = noteKey;
        }

        beat.push({ symbol: normalizedSymbol, noteIndex: heldNoteIndex });
        beatCursor += stepLength;
      }

      bar.push(beat);
    }

    bars.push(bar);
  }

  return { bars, notes, totalBeats: beatCursor };
}
