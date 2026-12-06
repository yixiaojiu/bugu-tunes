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

/** 谱面上按键的标注方式：PC 版游戏按键盘字母，手机版游戏点数字按钮。 */
export type KeyLabel = "keyboard" | "number";

export interface Song {
  /** 谱面的永久标识，8 位小写字母和数字，用在 /song?id= 里；与标题无关，改标题不影响已分享的链接。 */
  id: string;
  title: string;
  /* subtitle、author、tags、difficulty 内置谱面都有；玩家导入的谱面可以不填，不填时页面上不显示。 */
  /** 原名或出处，例如日文曲名、「原创」。 */
  subtitle?: string;
  /** 谱面整理者；内置谱面为「布谷琴谱」，玩家导入的谱面为玩家昵称。 */
  author?: string;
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

export interface ParsedSheet {
  bars: SheetBar[];
  notes: SheetNote[];
  totalBeats: number;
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
        if (symbol === "-") {
          if (heldNoteIndex !== null) {
            notes[heldNoteIndex].duration += stepLength;
          }
        } else if (symbol === "0") {
          heldNoteIndex = null;
        } else if (NOTE_KEYS.some((noteKey) => noteKey.key === symbol)) {
          notes.push({ key: symbol as NoteKey, start: beatCursor, duration: stepLength, barIndex });
          heldNoteIndex = notes.length - 1;
        } else {
          throw new Error(`无法识别的谱面记号「${symbol}」，出现在第 ${barIndex + 1} 小节`);
        }

        beat.push({ symbol: symbol as StepSymbol, noteIndex: heldNoteIndex });
        beatCursor += stepLength;
      }

      bar.push(beat);
    }

    bars.push(bar);
  }

  return { bars, notes, totalBeats: beatCursor };
}
