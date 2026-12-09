import { type KeyLabel, NOTE_KEYS, normalizeSheetToLetters } from "@/features/sheet/notation";

export { normalizeSheetToLetters };

export interface TextSelectionEdit {
  text: string;
  cursor: number;
}

const LETTER_TO_DEGREE: Record<string, string> = Object.fromEntries(
  NOTE_KEYS.map(({ key, degree }) => [key, String(degree)]),
);

/** 按当前标注模式（ASD / 123）转换编辑器文本里的音符显示。 */
export function convertSheetDisplay(text: string, keyLabel: KeyLabel): string {
  const normalized = normalizeSheetToLetters(text);
  if (keyLabel === "keyboard") {
    return normalized;
  }
  return normalized.replace(/[ASDFJKL]/g, (letter) => LETTER_TO_DEGREE[letter]);
}

/** 判断光标是否正处于未闭合的方括号 `[...]` 内部（用于半拍/细分拍录入）。 */
export function isInsideBracket(text: string, cursor: number): boolean {
  const before = text.slice(0, cursor);
  const lastOpen = before.lastIndexOf("[");
  const lastClose = before.lastIndexOf("]");
  return lastOpen !== -1 && lastOpen > lastClose;
}

/**
 * 在光标处插入一个音符/延音/休止记号：
 * - 在 `[...]` 内部时紧密拼接，不加空格；
 * - 在外部时自动与前后相邻记号用空格隔开，保持谱面整洁可读。
 */
export function insertSheetSymbol(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  symbol: string,
): TextSelectionEdit {
  const before = text.slice(0, selectionStart);
  const after = text.slice(selectionEnd);

  if (isInsideBracket(text, selectionStart)) {
    const nextText = `${before}${symbol}${after}`;
    return { text: nextText, cursor: before.length + symbol.length };
  }

  const needLeadingSpace = before.length > 0 && !/[\s[]$/.test(before);
  const needTrailingSpace = after.length > 0 && !/^[\s\]]/.test(after);
  const prefix = needLeadingSpace ? " " : "";
  const suffix = needTrailingSpace ? " " : "";
  const inserted = `${prefix}${symbol}${suffix}`;
  const nextText = `${before}${inserted}${after}`;
  return { text: nextText, cursor: before.length + prefix.length + symbol.length };
}

/**
 * 插入小节线 `|`：若光标仍在未闭合的 `[...]` 内部，先自动跳到 `]` 之后再插入小节线。
 */
export function insertBarLine(
  text: string,
  selectionStart: number,
  selectionEnd: number,
): TextSelectionEdit {
  let start = selectionStart;
  let end = selectionEnd;

  if (isInsideBracket(text, start)) {
    const closeIndex = text.indexOf("]", end);
    if (closeIndex !== -1) {
      start = closeIndex + 1;
      end = closeIndex + 1;
    }
  }

  const before = text.slice(0, start);
  const after = text.slice(end);
  const needLeadingSpace = before.length > 0 && !/\s$/.test(before);
  const prefix = needLeadingSpace ? " " : "";
  const suffix = after.length === 0 || !/^\s/.test(after) ? " " : "";
  const nextText = `${before}${prefix}|${suffix}${after}`;
  return { text: nextText, cursor: before.length + prefix.length + 1 + suffix.length };
}

/**
 * 插入半拍分组 `[ ]`：
 * - 选中文本时：把选中内容去掉空白后包进 `[...]`；
 * - 未选中且在括号内：跳出到 `]` 之后并补空格；
 * - 未选中且在括号外：插入 `[]` 并把光标留在中间，方便紧接着点按音符。
 */
export function insertBracketGroup(
  text: string,
  selectionStart: number,
  selectionEnd: number,
): TextSelectionEdit {
  if (selectionEnd > selectionStart) {
    const before = text.slice(0, selectionStart);
    const selected = text.slice(selectionStart, selectionEnd).replace(/\s+/g, "");
    const after = text.slice(selectionEnd);
    const needLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const needTrailingSpace = after.length > 0 && !/^\s/.test(after);
    const prefix = needLeadingSpace ? " " : "";
    const suffix = needTrailingSpace ? " " : "";
    const wrapped = `[${selected}]`;
    const nextText = `${before}${prefix}${wrapped}${suffix}${after}`;
    return { text: nextText, cursor: before.length + prefix.length + wrapped.length };
  }

  if (isInsideBracket(text, selectionStart)) {
    const closeIndex = text.indexOf("]", selectionStart);
    if (closeIndex !== -1) {
      const afterClose = text.slice(closeIndex + 1);
      if (afterClose.length === 0 || !/^\s/.test(afterClose)) {
        const nextText = `${text.slice(0, closeIndex + 1)} ${afterClose}`;
        return { text: nextText, cursor: closeIndex + 2 };
      }
      return { text, cursor: closeIndex + 2 };
    }
  }

  const before = text.slice(0, selectionStart);
  const after = text.slice(selectionEnd);
  const needLeadingSpace = before.length > 0 && !/\s$/.test(before);
  const needTrailingSpace = after.length > 0 && !/^\s/.test(after);
  const prefix = needLeadingSpace ? " " : "";
  const suffix = needTrailingSpace ? " " : "";
  const nextText = `${before}${prefix}[]${suffix}${after}`;
  return { text: nextText, cursor: before.length + prefix.length + 1 };
}

/** 插入换行：若光标前尚未写小节线且该行非空，顺手补上 `|` 再换行。 */
export function insertNewLine(
  text: string,
  selectionStart: number,
  selectionEnd: number,
): TextSelectionEdit {
  let start = selectionStart;
  let end = selectionEnd;
  if (isInsideBracket(text, start)) {
    const closeIndex = text.indexOf("]", end);
    if (closeIndex !== -1) {
      start = closeIndex + 1;
      end = closeIndex + 1;
    }
  }

  const before = text.slice(0, start).replace(/[ \t]+$/, "");
  const after = text.slice(end).replace(/^[ \t]+/, "");
  const currentLine = before.slice(before.lastIndexOf("\n") + 1);
  const barSuffix = currentLine.length > 0 && !currentLine.endsWith("|") ? " |" : "";
  const nextText = `${before}${barSuffix}\n${after}`;
  return { text: nextText, cursor: before.length + barSuffix.length + 1 };
}

/** 快捷退格：删掉选区或光标前一个字符（若刚好删空了 `[]` 则一并清掉空括号）。 */
export function deleteBackward(
  text: string,
  selectionStart: number,
  selectionEnd: number,
): TextSelectionEdit {
  if (selectionEnd > selectionStart) {
    return {
      text: `${text.slice(0, selectionStart)}${text.slice(selectionEnd)}`,
      cursor: selectionStart,
    };
  }
  if (selectionStart === 0) {
    return { text, cursor: 0 };
  }
  // 光标在空括号 `[]` 中间时一次删除整对括号。
  if (text[selectionStart - 1] === "[" && text[selectionStart] === "]") {
    return {
      text: `${text.slice(0, selectionStart - 1)}${text.slice(selectionStart + 1)}`,
      cursor: selectionStart - 1,
    };
  }
  // 光标紧跟在空格后面的一个字符或普通字符前，直接删掉光标前一个有效符号及紧随空格。
  let removeFrom = selectionStart - 1;
  while (removeFrom > 0 && text[removeFrom] === " " && text[removeFrom - 1] === " ") {
    removeFrom -= 1;
  }
  return {
    text: `${text.slice(0, removeFrom)}${text.slice(selectionStart)}`,
    cursor: removeFrom,
  };
}

/** 解析逗号或空白分隔的标签输入，去重并过滤空值。 */
export function parseTagInput(raw: string): string[] {
  const tags = raw
    .split(/[,，、\s]+/)
    .map((item) => item.trim())
    .filter((item) => item !== "");
  return [...new Set(tags)];
}
