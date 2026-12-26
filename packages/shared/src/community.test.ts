import { describe, expect, it } from "vitest";
import {
  normalizeOptionalEmail,
  validatePassword,
  validateSubmissionSong,
  validateUsername,
} from "./community";

describe("validateSubmissionSong", () => {
  it("地砖双音只计一个位置，高低 do 区分音高，分拍按时值计算休止", () => {
    const tile = { title: "测试", instrument: "music_tiles", bpm: 100 };
    expect(() => validateSubmissionSong({ ...tile, sheet: "(15) (15) (15) (15) (15)" })).toThrow(
      "再加 1 处",
    );
    expect(validateSubmissionSong({ ...tile, sheet: "1 1' 1 1' 1 1'" })).toBeDefined();
    expect(() =>
      validateSubmissionSong({
        ...tile,
        sheet: "(15) (15) (15) (15) (15) (15) " + "0 ".repeat(54),
      }),
    ).toThrow("90%");
    const exercise = { title: "测试", bpm: 200, instrument: "guitar", sheet: "[12345] [54321] " };
    expect(
      validateSubmissionSong({ ...exercise, sheet: exercise.sheet + "- " + "0 ".repeat(18) }),
    ).toBeDefined();
    expect(() =>
      validateSubmissionSong({ ...exercise, sheet: exercise.sheet + "0 ".repeat(18) }),
    ).toThrow("90%");
    expect(() => validateSubmissionSong({ ...exercise, sheet: "1 ".repeat(10) })).toThrow(
      "一个音高",
    );
    expect(() =>
      validateSubmissionSong({ ...exercise, sheet: "[1000000000] [2000000000] ".repeat(5) }),
    ).toThrow("90%");
  });

  it("地砖按最密的小节限速，双音前后都要留两格", () => {
    const song = { title: "测试", instrument: "music_tiles", sheet: "1 2 | [(15)(26)(37)(41)]" };
    expect(validateSubmissionSong({ ...song, bpm: 104 }).bpm).toBe(104);
    expect(() => validateSubmissionSong({ ...song, bpm: 105 })).toThrow(/第 2 小节.*104 BPM/);
    for (const sheet of ["[1(25)34]", "[123(45)]", "[1234] | (15)"]) {
      expect(() => validateSubmissionSong({ ...song, sheet, bpm: 105 })).toThrow("104 BPM");
    }
  });

  it("单音错位、休止和延音均按实际起音间隔计算，不影响其他乐器", () => {
    const song = { title: "测试", instrument: "music_tiles", sheet: "1 2 3 4 5 6 [1234]" };
    expect(validateSubmissionSong({ ...song, bpm: 208 }).bpm).toBe(208);
    expect(() => validateSubmissionSong({ ...song, bpm: 209 })).toThrow("208 BPM");
    for (const sheet of ["(15)", "[1020]", "[1-2-]", "1 2 3 4"]) {
      expect(validateSubmissionSong({ ...song, sheet: "1 2 3 4 5 6 " + sheet, bpm: 400 }).bpm).toBe(
        400,
      );
    }
    for (const instrument of ["recorder", "guitar"]) {
      expect(validateSubmissionSong({ ...song, instrument, bpm: 400 }).bpm).toBe(400);
    }
    expect(() => validateSubmissionSong({ ...song, bpm: 19 })).toThrow("20–208");
    expect(() => validateSubmissionSong({ ...song, sheet: "1", bpm: 401 })).toThrow("20–400");
  });

  it("十等分中的 0.3 拍间距允许正好 250 BPM，不受前面小节影响", () => {
    const song = { title: "测试", instrument: "music_tiles", sheet: "1 2 3 4 | [1002000000]" };
    expect(validateSubmissionSong({ ...song, bpm: 250 }).bpm).toBe(250);
    expect(() => validateSubmissionSong({ ...song, bpm: 251 })).toThrow("250 BPM");
  });

  it("最低投稿速度也摆不下时提示拆拍", () => {
    const song = {
      title: "测试",
      instrument: "music_tiles",
      sheet: `[${"1".repeat(42)}]`,
      bpm: 20,
    };
    expect(() => validateSubmissionSong(song)).toThrow(/第 1 小节.*20 BPM.*拆到多拍/);
  });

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
