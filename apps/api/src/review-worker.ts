import { SUBMISSION_LIMITS } from "@bugu-tunes/shared";
import { type ReviewScore, reviewScores } from "./ai-review";
import { buildSongsListCacheKey, getDefaultEdgeCache } from "./cache";
import { notifyManualReviews } from "./feishu";
import { CommunityRepository } from "./repository";

interface ReviewEnv {
  DB: D1Database;
  AI_REVIEW_BASE_URL: string;
  AI_REVIEW_MODEL: string;
  AI_REVIEW_API_KEY: string;
  FEISHU_APP_ID: string;
  FEISHU_APP_SECRET: string;
  FEISHU_CHAT_ID: string;
}

const site = "https://bugu-tunes.yixiaojiu.top";

export async function runReview(
  env: ReviewEnv,
  fetchImpl: typeof fetch = fetch,
  cache = getDefaultEdgeCache(),
) {
  const {
    AI_REVIEW_BASE_URL: baseUrl,
    AI_REVIEW_MODEL: model,
    AI_REVIEW_API_KEY: apiKey,
    FEISHU_APP_ID: appId,
    FEISHU_APP_SECRET: appSecret,
    FEISHU_CHAT_ID: chatId,
  } = env;
  if (!baseUrl || !model || !apiKey || !appId || !appSecret || !chatId)
    throw new Error("请先配置审核 Worker 的 AI 和飞书变量");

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
    const review = await reviewScores(batch, { baseUrl, model, apiKey }, fetchImpl).catch(() => ({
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
      } else if (result.decision === "manual") {
        manual.set(score.id, result.reason);
      } else {
        const reviewed = await repo.reviewSubmission({
          submissionId: score.id,
          decision: result.decision,
          reviewNote: result.decision === "reject" ? `AI 审核 · ${result.reason}` : null,
          now: new Date().toISOString(),
        });
        if (reviewed.ok && result.decision === "approve") published = true;
      }
    }
  }

  if (published && cache) {
    await Promise.all(
      (["v1", "v2", "v3"] as const).map((v) => cache.delete(buildSongsListCacheKey(site, v))),
    );
  }

  const alerts = await repo.pendingReviewAlerts(
    [...manual.keys()],
    new Date(started - 15 * 60_000).toISOString(),
  );
  if (!alerts.length) return;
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

export default {
  async scheduled(_controller, env) {
    await runReview(env);
  },
} satisfies ExportedHandler<ReviewEnv>;
