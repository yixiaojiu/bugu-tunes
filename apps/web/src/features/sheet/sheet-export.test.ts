import { describe, expect, it } from "vitest";
import {
  buildSongExportJson,
  formatSheetForKeyLabel,
  sanitizeExportFilename,
} from "./sheet-export";

describe("谱面复制与导出格式化", () => {
  it("按 ASD 与 123 标注正确转换谱面文本并保留结构", () => {
    const raw = "| A S D F | [JKL] - 0 |\n| a s |";
    expect(formatSheetForKeyLabel(raw, "number")).toBe("| 1 2 3 4 | [567] - 0 |\n| 1 2 |");
    expect(formatSheetForKeyLabel("| 1 2 3 4 | [567] - 0 |", "keyboard")).toBe(
      "| A S D F | [JKL] - 0 |",
    );
  });

  it("导出单谱 JSON 时剥离站内 ID 和合奏关联", () => {
    const json = buildSongExportJson({
      id: "abcd1234",
      ensemble: [{ song_id: "other123", offset_beats: -1 }],
      title: "小星星",
      bpm: 90,
      sheet: "| A A J J |",
      subtitle: "法国民谣",
      difficulty: 1,
      tags: ["童谣"],
      // 模拟社区曲目携带的额外字段
      ...({
        owner_user_id: "usr_1",
        owner_username: "alice",
        published_at: "2026-01-01",
      } as object),
    });
    const parsed = JSON.parse(json);
    expect(parsed).toEqual({
      title: "小星星",
      bpm: 90,
      sheet: "| 1 1 5 5 |",
      subtitle: "法国民谣",
      tags: ["童谣"],
      difficulty: 1,
    });
  });

  it("音乐地砖保留高音和按顺序分享的蓝图码", () => {
    const song = {
      id: "tile1234",
      title: "T",
      bpm: 144,
      instrument: "music_tiles" as const,
      sheet: "1 [71']",
      blueprint_codes: ["codeA", "codeB"],
    };
    expect(JSON.parse(buildSongExportJson(song))).toEqual({
      title: "T",
      bpm: 144,
      instrument: "music_tiles",
      sheet: "1 [71']",
      blueprint_codes: ["codeA", "codeB"],
    });
  });

  it("清理非法文件名字符并附加扩展名", () => {
    expect(sanitizeExportFilename("千本樱:初音/未来", "png")).toBe("千本樱 初音 未来.png");
    expect(sanitizeExportFilename("   ", "json")).toBe("bugu-tunes.json");
  });
});
