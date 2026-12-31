import { SUBMISSION_LIMITS } from "@bugu-tunes/shared";
import { type ReviewProvider, type ReviewScore, reviewScores } from "./ai-review";
import { builtInSongs } from "./builtin-songs";
import { notifyManualReviews, notifySongReport } from "./feishu";
import { CommunityRepository } from "./repository";
import { buildSongsFeed, saveSongsFeed } from "./songs-feed";

interface ReviewEnv {
  DB: D1Database;
  SONGS_CACHE: KVNamespace;
  AI_REVIEW_PROVIDERS: string;
  FEISHU_APP_ID: string;
  FEISHU_APP_SECRET: string;
  FEISHU_CHAT_ID: string;
}

const site = "https://bugu-tunes.yixiaojiu.top";

export async function runReview(env: ReviewEnv, fetchImpl: typeof fetch = fetch) {
  // 领取投稿前检查整个列表，解析异常可能包含密钥原文。
  let providers: ReviewProvider[];
  try {
    providers = JSON.parse(env.AI_REVIEW_PROVIDERS);
  } catch {
    throw new Error("AI_REVIEW_PROVIDERS 不是有效的 JSON");
  }
  if (!Array.isArray(providers) || !providers.length)
    throw new Error("AI_REVIEW_PROVIDERS 至少需要一个模型");
  for (const [index, p] of providers.entries()) {
    const invalid = `AI_REVIEW_PROVIDERS 第 ${index + 1} 项配置无效`;
    let url: URL;
    try {
      url = new URL(p.baseUrl);
    } catch {
      throw new Error(invalid);
    }
    if (
      typeof p.baseUrl !== "string" ||
      url.protocol !== "https:" ||
      p.baseUrl.endsWith("/") ||
      typeof p.model !== "string" ||
      !p.model.trim() ||
      typeof p.apiKey !== "string" ||
      !p.apiKey.trim() ||
      !Number.isSafeInteger(p.timeoutMs) ||
      p.timeoutMs <= 0
    ) {
      throw new Error(invalid);
    }
  }
  const { FEISHU_APP_ID: appId, FEISHU_APP_SECRET: appSecret, FEISHU_CHAT_ID: chatId } = env;
  if (!appId || !appSecret || !chatId) throw new Error("请先配置审核 Worker 的飞书变量");

  const repo = new CommunityRepository(env.DB);
  const started = Date.now();
  const scores = await repo.claimAiReviews(new Date(started).toISOString());
  // 每批最多使用一份最长合法谱面的字符预算，不截断长谱。
  const batches: ReviewScore[][] = [];
  let length = 0;
  for (const score of scores) {
    if (!batches.length || length + score.sheet.length > SUBMISSION_LIMITS.sheetMaxLength) {
      batches.push([]);
      length = 0;
    }
    batches[batches.length - 1].push(score);
    length += score.sheet.length;
  }

  const manual = new Map<string, string>();
  let published = false;
  for (const batch of batches) {
    // JSON 解析错误可能包含原文，不写入日志或飞书。
    const review = await reviewScores(batch, providers, fetchImpl).catch(() => ({
      error: "AI 响应异常",
    }));
    if ("error" in review) {
      console.error(review.error, batch.length);
      for (const score of batch) manual.set(score.id, review.error);
      continue;
    }
    for (const score of batch) {
      const result = review.decisions.get(score.id);
      if (!result) {
        manual.set(score.id, "模型未提供唯一有效的结论");
      } else if (result.decision !== "approve") {
        // 驳回只能由管理员决定，模型的理由仅用于飞书复核通知。
        manual.set(score.id, result.reason);
      } else {
        const reviewed = await repo.reviewSubmission({
          submissionId: score.id,
          decision: "approve",
          reviewNote: null,
          now: new Date().toISOString(),
        });
        if (reviewed.ok) published = true;
      }
    }
  }

  if (published) {
    const feeds = await buildSongsFeed(repo, builtInSongs, new Date().toISOString());
    await saveSongsFeed(env.SONGS_CACHE, feeds);
  }

  const alerts = await repo.pendingReviewAlerts(
    [...manual.keys()],
    new Date(started - 15 * 60_000).toISOString(),
  );
  if (alerts.length) {
    const sent = await notifyManualReviews(
      { appId, appSecret, chatId },
      alerts.map((item) => ({
        ...item,
        reason: manual.get(item.id) ?? "上轮未完成自动处理，请人工复核",
      })),
      site,
      fetchImpl,
    );
    if (!sent) throw new Error("飞书复核通知未送达");
    await repo.markReviewAlertsSent(alerts.map((item) => item.id));
  }

  const now = Date.now();
  const overdue = await repo.claimReportAlerts(
    new Date(now).toISOString(),
    new Date(now - 7 * 24 * 60 * 60_000).toISOString(),
    new Date(now - 15 * 60_000).toISOString(),
  );
  for (const report of overdue) {
    const sent = await notifySongReport(
      { appId, appSecret, chatId },
      { id: report.song_id, title: report.title },
      { reason: report.reason, groupId: report.id },
      site,
      fetchImpl,
    );
    if (sent) await repo.markReportAlertSent(report.id, new Date().toISOString());
  }
}

export default {
  async scheduled(_controller, env) {
    await runReview(env);
  },
} satisfies ExportedHandler<ReviewEnv>;
