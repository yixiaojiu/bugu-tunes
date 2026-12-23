import { describe, expect, it } from "vitest";
import {
  convertSheetDisplay,
  deleteBackward,
  insertBarLine,
  insertBracketGroup,
  insertNewLine,
  insertSheetSymbol,
  isInsideBracket,
  normalizeSheetToLetters,
  parseTagInput,
} from "@/features/editor/sheet-editor-utils";

describe("sheet-editor-utils", () => {
  it("普通位置插入音符自动用空格分隔", () => {
    const step1 = insertSheetSymbol("", 0, 0, "A");
    expect(step1).toEqual({ text: "A", cursor: 1 });

    const step2 = insertSheetSymbol(step1.text, step1.cursor, step1.cursor, "S");
    expect(step2).toEqual({ text: "A S", cursor: 3 });

    const step3 = insertSheetSymbol(step2.text, step2.cursor, step2.cursor, "-");
    expect(step3).toEqual({ text: "A S -", cursor: 5 });
  });

  it("在半拍分组 […] 内连续插入不加空格，再点可自动退出括号", () => {
    const opened = insertBracketGroup("A", 1, 1);
    expect(opened).toEqual({ text: "A []", cursor: 3 });
    expect(isInsideBracket(opened.text, opened.cursor)).toBe(true);

    const first = insertSheetSymbol(opened.text, opened.cursor, opened.cursor, "S");
    expect(first).toEqual({ text: "A [S]", cursor: 4 });

    const second = insertSheetSymbol(first.text, first.cursor, first.cursor, "D");
    expect(second).toEqual({ text: "A [SD]", cursor: 5 });

    const exited = insertBracketGroup(second.text, second.cursor, second.cursor);
    expect(exited).toEqual({ text: "A [SD] ", cursor: 7 });
    expect(isInsideBracket(exited.text, exited.cursor)).toBe(false);
  });

  it("选中文本点半拍分组会把选中音符去空格包进方括号", () => {
    const wrapped = insertBracketGroup("A S D F", 2, 5);
    expect(wrapped).toEqual({ text: "A [SD] F", cursor: 6 });
  });

  it("在括号内点小节线会自动跳出括号再插小节线", () => {
    const withBar = insertBarLine("A [SD]", 5, 5);
    expect(withBar).toEqual({ text: "A [SD] | ", cursor: 9 });
  });

  it("换行时若行尾尚未写小节线会自动补上 |", () => {
    const nextLine = insertNewLine("A S D F", 7, 7);
    expect(nextLine).toEqual({ text: "A S D F |\n", cursor: 10 });

    const alreadyBar = insertNewLine("A S D F |", 9, 9);
    expect(alreadyBar).toEqual({ text: "A S D F |\n", cursor: 10 });
  });

  it("退格可删除光标前字符或整对空括号", () => {
    expect(deleteBackward("A []", 3, 3)).toEqual({ text: "A ", cursor: 2 });
    expect(deleteBackward("A S", 3, 3)).toEqual({ text: "A ", cursor: 2 });
  });

  it("parseTagInput 支持中英文逗号、顿号和空格分隔并去重", () => {
    expect(parseTagInput("民谣, 治愈、动漫 民谣，入门")).toEqual(["民谣", "治愈", "动漫", "入门"]);
  });

  it("支持数字简谱 1–7、小写字母与标准字母 A–L 双向转换，且不误改休止 0 与非法字符", () => {
    expect(normalizeSheetToLetters("1 1 5 5 | [67] 5 0 - | a s d f")).toBe(
      "A A J J | [KL] J 0 - | A S D F",
    );
    expect(convertSheetDisplay("A A J J | K K J - | [AS] 0", "number")).toBe(
      "1 1 5 5 | 6 6 5 - | [12] 0",
    );
    expect(convertSheetDisplay("1 1 5 5 | [67] 0 -", "keyboard")).toBe("A A J J | [KL] 0 -");
    // 8、9 或未知字母保持原样，让后续解析器准确报错
    expect(normalizeSheetToLetters("1 8 q")).toBe("A 8 q");
  });
});

it("双音录完自动跳出圆括号，可在分拍内继续录下一组", () => {
  let edit = { text: "[]", cursor: 1 };
  for (const symbol of ["()", "1", "5", "()", "3", "1'"]) {
    edit = insertSheetSymbol(edit.text, edit.cursor, edit.cursor, symbol);
  }
  expect(edit).toEqual({ text: "[(15)(31')]", cursor: 10 });
  expect(insertSheetSymbol("1 5", 0, 3, "()")).toEqual({ text: "(15)", cursor: 4 });
  expect(deleteBackward("(31')", 5, 5)).toEqual({ text: "(3)", cursor: 2 });
  expect(deleteBackward("()", 1, 1)).toEqual({ text: "", cursor: 0 });
});
