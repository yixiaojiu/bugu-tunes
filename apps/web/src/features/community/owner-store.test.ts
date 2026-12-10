import { describe, expect, it } from "vitest";
import { formatRecoveryText, parseRecoveryText } from "./owner-store";

describe("community recovery text", () => {
  it("支持格式化和解析 谱面ID:编辑口令", () => {
    const text = formatRecoveryText("a1b2c3d4", "bg_secret_token_12345");
    expect(text).toBe("a1b2c3d4:bg_secret_token_12345");
    expect(parseRecoveryText(`  ${text}  `)).toEqual({
      song_id: "a1b2c3d4",
      edit_token: "bg_secret_token_12345",
    });
  });

  it("格式非法时返回 null", () => {
    expect(parseRecoveryText("invalid")).toBeNull();
    expect(parseRecoveryText("short:bg_secret_token_12345")).toBeNull();
    expect(parseRecoveryText("a1b2c3d4:123")).toBeNull();
  });
});
