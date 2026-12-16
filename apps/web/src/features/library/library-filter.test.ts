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
      query: "千本樱 ",
      source: "player" as const,
      difficulty: 3 as const,
      tag: "动漫",
      instrument: "recorder" as const,
      expanded: false,
    };
    const search = serializeLibraryFilter(state);
    expect(search).toContain("q=");
    expect(parseLibraryFilter(search)).toEqual(state);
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
