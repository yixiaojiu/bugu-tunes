import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteImportedSong } from "@/features/import/imported-songs";
import {
  readFavorites,
  readRecentSongs,
  recordRecentSong,
  subscribeFavorites,
  toggleFavorite,
} from "./saved-songs";

const song = { id: "12345678", title: "小星星", bpm: 90, sheet: "A A J J |", notes: "练习备注" };

describe("本机收藏和最近练习", () => {
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, data: string) => storage.set(key, data),
    });
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("按 ID 收藏与取消，同名版本互不影响，列表只存展示数据，全程不请求接口", () => {
    const update = vi.fn();
    const unsubscribe = subscribeFavorites(update);
    const other = { ...song, id: "abcdefgh", owner_username: "玩家", owner_user_id: "uid" };
    toggleFavorite(song);
    toggleFavorite(other);
    expect(readFavorites().map((item) => item.id)).toEqual([other.id, song.id]);
    toggleFavorite(song);
    expect(readFavorites()).toEqual([
      { id: other.id, title: song.title, bpm: 90, owner_username: "玩家" },
    ]);
    expect(update).toHaveBeenCalledTimes(3);
    unsubscribe();
    toggleFavorite(other);
    expect(update).toHaveBeenCalledTimes(3);
    expect(readFavorites()).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("最近练习去重并保留六首，重新打开更新收藏信息且不改变收藏顺序", () => {
    toggleFavorite(song);
    toggleFavorite({ ...song, id: "abcdefgh" });
    recordRecentSong(song);
    for (let i = 1; i <= 5; i++) recordRecentSong({ ...song, id: String(i) });
    recordRecentSong({ ...song, title: "新版" });
    recordRecentSong({ ...song, id: "6" });
    expect(readRecentSongs().map((item) => item.id)).toEqual(["6", song.id, "5", "4", "3", "2"]);
    expect(readFavorites()[1]).toEqual({ id: song.id, title: "新版", bpm: 90 });
    expect(readRecentSongs()[1]).toEqual(readFavorites()[1]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("删除本机谱面时同时从收藏、最近练习移除", () => {
    localStorage.setItem("bugu-tunes:imported-songs", JSON.stringify([song]));
    recordRecentSong(song);
    toggleFavorite(song);
    expect(deleteImportedSong(song.id)).toEqual([]);
    expect(readFavorites()).toEqual([]);
    expect(readRecentSongs()).toEqual([]);
  });
});
