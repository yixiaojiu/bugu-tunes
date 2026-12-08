import { describe, expect, it } from "vitest";
import { buildSubmitSongIssueUrl } from "@/features/import/contribute";
import { dangoDaikazoku } from "@/songs/dango-daikazoku";

describe("buildSubmitSongIssueUrl", () => {
  it("不传谱面时跳转到投稿模板空白页", () => {
    const url = new URL(buildSubmitSongIssueUrl());

    expect(url.pathname).toBe("/yixiaojiu/bugu-tunes/issues/new");
    expect(url.searchParams.get("template")).toBe("submit-song.yml");
    expect(url.searchParams.get("title")).toBeNull();
    expect(url.searchParams.get("song_json")).toBeNull();
  });

  it("传入谱面时预填标题与不含 id 的 JSON", () => {
    const url = new URL(buildSubmitSongIssueUrl(dangoDaikazoku));

    expect(url.searchParams.get("template")).toBe("submit-song.yml");
    expect(url.searchParams.get("title")).toBe(`[投稿谱面] ${dangoDaikazoku.title}`);

    const parsed = JSON.parse(url.searchParams.get("song_json")!);
    expect(parsed.id).toBeUndefined();
    expect(parsed.title).toBe(dangoDaikazoku.title);
    expect(parsed.bpm).toBe(dangoDaikazoku.bpm);
    expect(parsed.sheet).toBe(dangoDaikazoku.sheet.trim());
  });
});
