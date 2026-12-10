import type { Song } from "@/features/sheet/notation";

export const GITHUB_REPO_URL = "https://github.com/yixiaojiu/bugu-tunes";
export const CONTRIBUTING_GUIDE_URL = `${GITHUB_REPO_URL}/blob/main/CONTRIBUTING.md`;

const SUBMIT_SONG_TEMPLATE = "submit-song.yml";
/** 保守控制查询串长度，避免极长谱面触发浏览器或 GitHub 的 URL 长度限制。 */
const MAX_PREFILL_URL_LENGTH = 6000;

/**
 * 构造 GitHub「谱面投稿」Issue 表单链接。
 * 传入谱面时会自动去掉本地 id 并预填标题与完整 JSON，玩家点开即可直接提交。
 */
export function buildSubmitSongIssueUrl(song?: Song): string {
  const baseUrl = `${GITHUB_REPO_URL}/issues/new`;
  const params = new URLSearchParams({ template: SUBMIT_SONG_TEMPLATE });

  if (song !== undefined) {
    const { id: _id, ...songPayload } = song;
    const formattedJson = JSON.stringify(
      { ...songPayload, sheet: songPayload.sheet.trim() },
      null,
      2,
    );
    params.set("title", `[投稿谱面] ${song.title}`);
    params.set("song_json", formattedJson);

    const fullUrl = `${baseUrl}?${params.toString()}`;
    if (fullUrl.length <= MAX_PREFILL_URL_LENGTH) {
      return fullUrl;
    }
    params.delete("song_json");
  }

  return `${baseUrl}?${params.toString()}`;
}
