import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addSongsToCollection,
  createFavoriteCollection,
  deleteFavoriteCollection,
  exportFavoritesBackup,
  importFavoritesBackup,
  pinFavoriteSong,
  pinSongInCollection,
  readFavoriteCollections,
  readFavorites,
  removeFavorites,
  removeSongsFromCollection,
  renameFavoriteCollection,
  type SongSummary,
  toggleFavorite,
  toggleSongInCollection,
} from "./saved-songs";

const SONG_A: SongSummary = { id: "aaaa1111", title: "小星星", bpm: 90, difficulty: 1 };
const SONG_B: SongSummary = { id: "bbbb2222", title: "千本樱", bpm: 154, difficulty: 3 };
const SONG_C: SongSummary = { id: "cccc3333", title: "晴天", bpm: 108, difficulty: 2 };

function installStorageMock() {
  const store = new Map<string, string>();
  const listeners = new Map<string, Set<() => void>>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  });
  vi.stubGlobal("window", {
    addEventListener: (type: string, fn: () => void) => {
      const set = listeners.get(type) ?? new Set();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, fn: () => void) => {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent: (event: Event) => {
      for (const fn of listeners.get(event.type) ?? []) {
        fn();
      }
      return true;
    },
  });
}

describe("本地收藏与歌单管理", () => {
  beforeEach(() => {
    installStorageMock();
  });

  it("支持创建/重命名/删除歌单、添加移出歌曲与置顶，取消收藏时自动从歌单清理", () => {
    toggleFavorite(SONG_A);
    toggleFavorite(SONG_B);
    toggleFavorite(SONG_C);
    expect(readFavorites().map((s) => s.id)).toEqual(["cccc3333", "bbbb2222", "aaaa1111"]);

    pinFavoriteSong("aaaa1111");
    expect(readFavorites().map((s) => s.id)).toEqual(["aaaa1111", "cccc3333", "bbbb2222"]);

    const list = createFavoriteCollection("正在练");
    expect(list).not.toBeNull();
    // 禁止重复歌单名
    expect(createFavoriteCollection(" 正在练 ")).toBeNull();

    addSongsToCollection(list!.id, ["aaaa1111", "bbbb2222"]);
    expect(readFavoriteCollections()[0].songIds).toEqual(["aaaa1111", "bbbb2222"]);

    pinSongInCollection(list!.id, "bbbb2222");
    expect(readFavoriteCollections()[0].songIds).toEqual(["bbbb2222", "aaaa1111"]);

    expect(renameFavoriteCollection(list!.id, "拿手曲")).toBe(true);
    expect(readFavoriteCollections()[0].name).toBe("拿手曲");

    // 取消收藏 bbbb2222 后，歌单里也自动清除
    toggleFavorite(SONG_B);
    expect(readFavoriteCollections()[0].songIds).toEqual(["aaaa1111"]);

    toggleSongInCollection(list!.id, "cccc3333");
    expect(readFavoriteCollections()[0].songIds).toEqual(["cccc3333", "aaaa1111"]);

    removeSongsFromCollection(list!.id, ["cccc3333"]);
    expect(readFavoriteCollections()[0].songIds).toEqual(["aaaa1111"]);

    // 删歌单不影响总收藏
    deleteFavoriteCollection(list!.id);
    expect(readFavoriteCollections()).toEqual([]);
    expect(readFavorites().map((s) => s.id)).toEqual(["aaaa1111", "cccc3333"]);

    // 批量取消收藏
    removeFavorites(["aaaa1111"]);
    expect(readFavorites().map((s) => s.id)).toEqual(["cccc3333"]);
  });

  it("支持导出 JSON 备份并增量合并导入", () => {
    toggleFavorite(SONG_A);
    toggleFavorite(SONG_B);
    const list = createFavoriteCollection("二次元")!;
    addSongsToCollection(list.id, ["bbbb2222"]);

    const backup = exportFavoritesBackup();

    // 模拟另一台设备已有 SONG_C 和同名歌单
    localStorage.clear();
    toggleFavorite(SONG_C);
    const localList = createFavoriteCollection("二次元")!;
    addSongsToCollection(localList.id, ["cccc3333"]);

    const result = importFavoritesBackup(backup);
    expect(result).toEqual({ addedSongs: 2, addedCollections: 0 });
    expect(readFavorites().map((s) => s.id)).toEqual(["bbbb2222", "aaaa1111", "cccc3333"]);
    expect(readFavoriteCollections()[0].songIds).toEqual(["cccc3333", "bbbb2222"]);
  });

  it("非法备份文本会抛出错误", () => {
    expect(() => importFavoritesBackup("not-json")).toThrow("INVALID_BACKUP");
    expect(() => importFavoritesBackup("{}")).toThrow("INVALID_BACKUP");
  });
});
