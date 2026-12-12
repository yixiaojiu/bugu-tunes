import { describe, expect, it } from "vitest";
import { searchSongs } from "./song-search";

const songs = [
  { id: "1", title: "晨光", author: "星星", bpm: 80 },
  { id: "2", title: "夜空", subtitle: "星星", bpm: 90, instrument: "recorder" as const },
  { id: "3", title: "小星星", tags: ["童谣"], difficulty: 1 as const, bpm: 90 },
  { id: "4", title: "星星", owner_username: "Alice", bpm: 100 },
  { id: "5", title: "小星星", subtitle: "Twinkle Star", owner_username: "Bob", bpm: 110 },
];

describe("曲库搜索", () => {
  it("精确曲名、曲名包含、出处、作者依次排列，同名不同版本都保留", () => {
    expect(searchSongs(songs, "星星", {}).map((song) => song.id)).toEqual([
      "4",
      "3",
      "5",
      "2",
      "1",
    ]);
  });

  it("多个词可跨字段匹配，忽略大小写、连续空白和两端空白", () => {
    expect(searchSongs(songs, "  star   BOB 小星  ", {})).toEqual([songs[4]]);
    expect(searchSongs(songs, "star Alice", {})).toEqual([]);
  });

  it("可搜标签、难度及乐器，未标注难度的曲目只在不限难度时出现", () => {
    expect(searchSongs(songs, "竖笛 童谣 入门", {})).toEqual([songs[2]]);
    expect(searchSongs(songs, "星星", { difficulty: 1, tag: "童谣" })).toEqual([songs[2]]);
    expect(searchSongs(songs, "星星", { difficulty: 2 })).toEqual([]);
    expect(searchSongs(songs, "Alice", { tag: "童谣" })).toEqual([]);
  });

  it("空关键词沿用曲库顺序，省略乐器时按竖笛处理", () => {
    expect(searchSongs(songs, "   ", { instrument: "recorder" })).toEqual(songs);
  });
});
