import { describe, expect, it } from "vitest";
import { songList } from "@/songs/song-list";
import { type PublishedSongSummary, songSummary } from "./saved-songs";
import { dailySongOrder, mergeSongs, orderLibrary, PREVIEW_SIZE, searchSongs } from "./song-search";

const archive = songList.map(songSummary);
const submission: PublishedSongSummary = {
  id: "online01",
  title: "星夜",
  bpm: 80,
  owner_username: "布谷小调",
  source: "player",
  published_at: "2026-12-12T03:00:00.000Z",
  updated_at: "2026-12-12T03:00:00.000Z",
};

const songs = [
  { id: "1", title: "晨光", author: "星星", bpm: 80 },
  { id: "2", title: "夜空", subtitle: "星星", bpm: 90, instrument: "recorder" as const },
  { id: "3", title: "小星星", tags: ["童谣"], difficulty: 1 as const, bpm: 90 },
  { id: "4", title: "星星", owner_username: "Alice", bpm: 100 },
  { id: "5", title: "小星星", subtitle: "Twinkle Star", owner_username: "Bob", bpm: 110 },
];

describe("公开曲库上架时间", () => {
  it("每首静态曲谱使用与 API 一致的 UTC 时间，更新时间不早于首次上架", () => {
    for (const song of archive) {
      expect(new Date(song.published_at).toISOString()).toBe(song.published_at);
      expect(new Date(song.updated_at).toISOString()).toBe(song.updated_at);
      expect(song.updated_at >= song.published_at).toBe(true);
    }
  });

  it("混排静态曲谱和站内投稿，修订时间不会让旧谱重新进入最新三首", () => {
    const latest = {
      ...archive[0],
      published_at: "2026-12-12T04:00:00.000Z",
      updated_at: "2026-12-12T04:00:00.000Z",
    };
    const earlier = {
      ...archive[1],
      published_at: "2026-12-12T02:00:00.000Z",
      updated_at: "2026-12-12T02:00:00.000Z",
    };
    const revised = {
      ...submission,
      id: "online02",
      published_at: "2026-12-12T01:00:00.000Z",
      updated_at: "2026-12-12T05:00:00.000Z",
    };
    const local = [earlier, latest];
    const library = mergeSongs(local, [submission, revised]);
    expect(dailySongOrder(library, 1).slice(0, 3)).toEqual([latest, submission, earlier]);
    expect(mergeSongs(local, null)).toEqual([latest, earlier]);
    expect(local).toEqual([earlier, latest]);
  });

  it("同时上架按 ID 排序，重复 ID 保留与详情页一致的静态谱面", () => {
    const first = { ...submission, id: "aaaa0001" };
    const duplicate = { ...first, title: "另一版本" };
    expect(mergeSongs([first], [submission, duplicate])).toEqual([first, submission]);
    expect(mergeSongs([submission], [first])).toEqual([first, submission]);
  });
});

describe("首页曲库轮换", () => {
  it("保留最新 3 首，其余每天轮换 9 首", () => {
    const library = mergeSongs(archive, [submission]);
    const original = [...library];
    const today = dailySongOrder(library, 1);
    const tomorrow = dailySongOrder(library, 2);
    expect(PREVIEW_SIZE).toBe(12);
    expect(today.slice(0, 3)).toEqual(original.slice(0, 3));
    expect(tomorrow.slice(0, 3)).toEqual(today.slice(0, 3));
    expect(new Set([...today.slice(3, 12), ...tomorrow.slice(3, 12)]).size).toBe(18);
    expect(dailySongOrder(library, 1)).toEqual(today);
    expect(library).toEqual(original);
  });

  it("轮到末尾时仍展示 12 首，轮换一圈覆盖所有来源，展开后不重不漏", () => {
    const seen = new Set<string>();
    const ids = new Set(archive.map((song) => song.id));
    for (let day = 0; day < Math.ceil((archive.length - 3) / 9); day++) {
      const ordered = dailySongOrder(archive, day);
      expect(ordered).toHaveLength(archive.length);
      expect(new Set(ordered.map((song) => song.id))).toEqual(ids);
      const preview = ordered.slice(0, PREVIEW_SIZE);
      expect(preview).toHaveLength(12);
      for (const song of preview) seen.add(song.id);
    }
    expect(seen).toEqual(ids);
  });

  it("不超过 12 首时按收录顺序展示，空曲库也不重复填充", () => {
    for (let count = 0; count <= 12; count++) {
      const short = archive.slice(0, count);
      expect(dailySongOrder(short, 13)).toEqual(short);
    }
  });
});

describe("曲库搜索", () => {
  it("完整 ID 不区分大小写，部分 ID 不误命中", () => {
    expect(searchSongs([submission], " ONLINE01 ", {})).toEqual([submission]);
    expect(searchSongs([submission], "online", {})).toEqual([]);
  });

  it("主动排序覆盖相关度，同值保留搜索顺序，未定难度放最后", () => {
    const easy = {
      ...submission,
      id: "easy0001",
      title: "星夜短版",
      bpm: 120,
      difficulty: 1 as const,
      published_at: "2026-12-13T00:00:00.000Z",
    };
    const hard = {
      ...submission,
      id: "hard0001",
      bpm: 120,
      difficulty: 3 as const,
      updated_at: "2026-12-14T00:00:00.000Z",
    };
    const matches = searchSongs([easy, submission, hard], "星夜", {});
    const ordered = (sort: Parameters<typeof orderLibrary>[1]) =>
      orderLibrary(matches, sort, "星夜", 1);
    expect(ordered("published")).toEqual([easy, submission, hard]);
    expect(ordered("updated")).toEqual([hard, submission, easy]);
    expect(ordered("difficulty")).toEqual([easy, hard, submission]);
    expect(ordered("bpm")).toEqual([submission, hard, easy]);
    expect(ordered("default")).toEqual([submission, hard, easy]);
  });

  it("地砖摘要只记录是否附蓝图，不携带蓝图码", () => {
    const tile = songList.find((s) => s.instrument === "music_tiles")!;
    const summary = songSummary({ ...tile, blueprint_codes: ["test-code"] });
    expect(summary.hasBlueprint).toBe(true);
    expect(summary).not.toHaveProperty("blueprint_codes");
    expect(songSummary({ ...tile, blueprint_codes: [] }).hasBlueprint).toBe(false);
  });

  it("玩家投稿包括历史投稿和站内投稿，按来源筛选不依赖账号名", () => {
    const library = [submission, ...archive];
    const players = searchSongs(library, "", { source: "player" });
    expect(players).toContain(submission);
    expect(players).toContainEqual(expect.objectContaining({ title: "原神主题曲", author: "界" }));
    expect(searchSongs(library, "原神主题曲", { source: "bugu" })).toEqual([]);
    expect(searchSongs(library, "小星星", { source: "bugu" })).toContainEqual(
      expect.objectContaining({ title: "小星星", author: "布谷小调" }),
    );
    expect(searchSongs(library, "", { source: "bugu" }).length + players.length).toBe(
      library.length,
    );
  });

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

it("切换界面语言不影响中英日难度与乐器关键词搜索", () => {
  for (const query of ["竖笛 入门", "Recorder Easy", "リコーダー 入門"]) {
    expect(searchSongs(songs, query, {}).map((song) => song.id)).toEqual(["3"]);
  }
});
