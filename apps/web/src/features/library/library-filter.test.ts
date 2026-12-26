import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIBRARY_FILTER,
  parseLibraryFilter,
  serializeLibraryFilter,
} from "./library-filter";

describe("首页筛选状态序列化", () => {
  it("空筛选序列化为空字符串并解析回默认值", () => {
    expect(serializeLibraryFilter(DEFAULT_LIBRARY_FILTER)).toBe("");
    expect(parseLibraryFilter("")).toEqual(DEFAULT_LIBRARY_FILTER);
  });

  it("完整往返保留搜索词、来源、难度、标签和乐器", () => {
    const state = {
      ...DEFAULT_LIBRARY_FILTER,
      query: "千本樱 ",
      source: "player" as const,
      difficulty: 3 as const,
      tag: "动漫",
      instrument: "recorder" as const,
      ensemble: true,
      favorites: true,
      sort: "difficulty" as const,
      page: 3,
    };
    const search = serializeLibraryFilter(state);
    expect(search).toContain("q=");
    expect(search).toContain("ensemble=1");
    expect(parseLibraryFilter(search)).toEqual(state);
  });

  it("地砖只显示蓝图条件，其余乐器只显示合奏条件", () => {
    const tiles = parseLibraryFilter("?instrument=music_tiles&ensemble=1&blueprint=1");
    expect(tiles.ensemble).toBe(false);
    expect(serializeLibraryFilter(tiles)).toEqual("?instrument=music_tiles&blueprint=1");
    expect(parseLibraryFilter("?blueprint=1&sort=other&page=-1")).toEqual(DEFAULT_LIBRARY_FILTER);
  });

  it("忽略非法参数值，未筛选时保留展开状态", () => {
    expect(parseLibraryFilter("?source=unknown&difficulty=9&instrument=piano&expanded=1")).toEqual({
      ...DEFAULT_LIBRARY_FILTER,
      expanded: true,
    });
    expect(
      serializeLibraryFilter({
        ...DEFAULT_LIBRARY_FILTER,
        expanded: true,
      }),
    ).toBe("?expanded=1");
  });
});
