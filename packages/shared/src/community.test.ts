import { describe, expect, it } from "vitest";
import { normalizeOptionalEmail, validateSubmissionSong } from "./community";

describe("validateSubmissionSong", () => {
  it("拒绝超出长度或 BPM 范围的投稿字段", () => {
    const base = { title: "测试", bpm: 100, sheet: "A S D F |" };

    expect(() => validateSubmissionSong({ ...base, title: "a".repeat(81) })).toThrow("title");
    expect(() => validateSubmissionSong({ ...base, bpm: 10 })).toThrow("bpm");
    expect(() => validateSubmissionSong({ ...base, bpm: 500 })).toThrow("bpm");
    expect(() =>
      validateSubmissionSong({ ...base, tags: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] }),
    ).toThrow("tags");
    expect(() => validateSubmissionSong({ ...base, notes: "x".repeat(301) })).toThrow("notes");
  });
});

describe("normalizeOptionalEmail", () => {
  it("空值返回 null，合法邮箱归一化为小写，非法格式报错", () => {
    expect(normalizeOptionalEmail(undefined)).toBeNull();
    expect(normalizeOptionalEmail("  ")).toBeNull();
    expect(normalizeOptionalEmail(" Player@QQ.COM ")).toBe("player@qq.com");
    expect(() => normalizeOptionalEmail("not-an-email")).toThrow("邮箱格式");
  });
});
