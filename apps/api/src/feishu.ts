import type { SubmissionRecord } from "@bugu-tunes/shared";

const DIFFICULTIES = { 1: "入门", 2: "进阶", 3: "挑战" } as const;

// 仅在当前 Worker 实例内复用，不把访问令牌写入 D1。
let cachedToken: { appId: string; value: string; expiresAt: number } | undefined;

export async function notifySubmission(
  { appId, appSecret, chatId }: { appId: string; appSecret: string; chatId: string },
  submission: SubmissionRecord,
  siteUrl: string,
  fetchImpl: typeof fetch,
): Promise<void> {
  const now = Date.now();
  if (cachedToken?.appId !== appId || cachedToken.expiresAt <= now + 60_000) {
    const response = await fetchImpl("https://accounts.feishu.cn/oauth/v3/token", {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: appId,
        client_secret: appSecret,
        scope: "im:message:send_as_bot",
      }),
    });
    const token = await response.json<{ code: number; access_token: string; expires_in: number }>();
    if (!response.ok || token.code !== 0) {
      console.error("飞书获取令牌失败", response.status, token.code);
      return;
    }
    cachedToken = { appId, value: token.access_token, expiresAt: now + token.expires_in * 1000 };
  }

  const { title, difficulty } = submission.payload;
  const submittedAt = new Date(submission.created_at).toLocaleString("zh-CN", {
    timeZone: "Asia/Singapore",
    hour12: false,
  });
  const details = [`《${title}》`];
  if (difficulty) details.push(`难度　${DIFFICULTIES[difficulty]}`);
  details.push(`提交时间　${submittedAt}`);
  const card = {
    schema: "2.0",
    header: {
      template: "purple",
      title: {
        tag: "plain_text",
        content:
          submission.action === "create" ? "布谷琴谱 · 新投稿待审核" : "布谷琴谱 · 修订待审核",
      },
    },
    body: {
      elements: [
        { tag: "div", text: { tag: "plain_text", content: details.join("\n") } },
        {
          tag: "button",
          type: "primary",
          text: { tag: "plain_text", content: "前往审核" },
          behaviors: [{ type: "open_url", default_url: new URL("/admin", siteUrl).href }],
        },
      ],
    },
  };
  const response = await fetchImpl(
    "https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${cachedToken.value}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        receive_id: chatId,
        msg_type: "interactive",
        content: JSON.stringify(card),
        uuid: submission.id,
      }),
    },
  );
  const { code } = await response.json<{ code: number }>();
  if (!response.ok || code !== 0) {
    console.error("飞书投稿通知发送失败", response.status, code);
  }
}
