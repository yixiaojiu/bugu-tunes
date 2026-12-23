import { describe, expect, it } from "vitest";
import { isHttpUrl, parseSheet } from "@/features/sheet/notation";
import { songList } from "@/songs/song-list";

describe("songList", () => {
  it("曲库里的谱面 id 格式正确且不重复", () => {
    const ids = songList.map((song) => song.id);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]{8}$/);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("曲库里所有谱面都能解析，author_url 合法且同时有 author", () => {
    for (const song of songList) {
      expect(parseSheet(song.sheet, song.instrument).notes.length).toBeGreaterThan(0);
      if (song.author_url !== undefined) {
        expect(song.author).toBeTruthy();
        expect(isHttpUrl(song.author_url)).toBe(true);
      }
    }
  });
});
