import { describe, expect, it } from "vitest";
import {
  normalizeOptionalEmail,
  validatePassword,
  validateSubmissionSong,
  validateUsername,
} from "./community";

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

describe("auth validation", () => {
  it("校验用户名支持中英文数字下划线连字符，拒绝过短或非法字符", () => {
    expect(validateUsername("  布谷_player-1 ")).toBe("布谷_player-1");
    expect(() => validateUsername("a")).toThrow("用户名长度");
    expect(() => validateUsername("bad name")).toThrow("用户名仅支持");
    expect(() => validateUsername("bad@name")).toThrow("用户名仅支持");
  });

  it("校验密码长度", () => {
    expect(validatePassword("123456")).toBe("123456");
    expect(() => validatePassword("12345")).toThrow("密码长度");
  });

  it("空邮箱返回 null，合法邮箱归一化为小写，非法格式报错", () => {
    expect(normalizeOptionalEmail(undefined)).toBeNull();
    expect(normalizeOptionalEmail("")).toBeNull();
    expect(normalizeOptionalEmail("  ")).toBeNull();
    expect(normalizeOptionalEmail(" Player@QQ.COM ")).toBe("player@qq.com");
    expect(() => normalizeOptionalEmail("not-an-email")).toThrow("邮箱格式");
    expect(() => normalizeOptionalEmail(123)).toThrow("需要是字符串");
  });
});
