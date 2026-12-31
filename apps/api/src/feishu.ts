import type { Song, SongReportReason, SubmissionRecord } from "@bugu-tunes/shared";

const DIFFICULTIES = { 1: "入门", 2: "进阶", 3: "挑战" } as const;

// 仅在当前 Worker 实例内复用，不把访问令牌写入 D1。
let cachedToken: { appId: string; value: string; expiresAt: number } | undefined;

type Credentials = { appId: string; appSecret: string; chatId: string };

async function sendCard(
  { appId, appSecret, chatId }: Credentials,
  card: object,
  uuid: string,
  fetchImpl: typeof fetch,
): Promise<boolean> {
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
      return false;
    }
    cachedToken = { appId, value: token.access_token, expiresAt: now + token.expires_in * 1000 };
  }

  const response = await fetchImpl(
    "https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${cachedToken.value}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        receive_id: chatId,
        msg_type: "interactive",
        content: JSON.stringify(card),
        uuid,
      }),
    },
  );
  const { code } = await response.json<{ code: number }>();
  if (!response.ok || code !== 0) {
    console.error("飞书通知发送失败", response.status, code);
    return false;
  }
  return true;
}

const reportReasons: Record<SongReportReason, string> = {
  melody: "旋律与原曲不符",
  rhythm: "节奏或音符错误",
  short: "内容过短或不完整",
  invalid: "乱码、无意义谱面",
  other: "其他问题",
};

export function notifySongReport(
  credentials: Credentials,
  song: Pick<Song, "id" | "title" | "author">,
  report:
    | { reason: SongReportReason; description?: string }
    | { reason: SongReportReason; groupId: string },
  siteUrl: string,
  fetchImpl: typeof fetch,
) {
  const overdue = "groupId" in report;
  const details = [
    `《${song.title}》 · ${overdue ? "玩家投稿" : "内置曲谱"}`,
    `ID　${song.id}`,
    ...(song.author ? [`整理　${song.author}`] : []),
    `问题　${reportReasons[report.reason]}`,
  ];
  if (overdue) details.push("至少 3 位玩家反馈，首次反馈已满 7 天，作者尚未处理。");
  else if (report.description?.trim()) details.push(`补充　${report.description.trim()}`);
  const button = (label: string, path: string) => ({
    tag: "button",
    text: { tag: "plain_text", content: label },
    behaviors: [{ type: "open_url", default_url: new URL(path, siteUrl).href }],
  });
  const id = encodeURIComponent(song.id);
  return sendCard(
    credentials,
    {
      schema: "2.0",
      header: { template: "orange", title: { tag: "plain_text", content: "布谷小调 · 曲谱反馈" } },
      body: {
        elements: [
          { tag: "div", text: { tag: "plain_text", content: details.join("\n") } },
          button("查看曲谱", `/song?id=${id}`),
          ...(overdue ? [button("查看反馈", `/admin?song_id=${id}#reports`)] : []),
        ],
      },
    },
    overdue ? report.groupId : crypto.randomUUID(),
    fetchImpl,
  );
}

export async function notifySubmission(
  credentials: Credentials,
  submission: SubmissionRecord,
  siteUrl: string,
  fetchImpl: typeof fetch,
): Promise<void> {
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
          submission.action === "create" ? "布谷小调 · 新投稿待审核" : "布谷小调 · 修订待审核",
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
  await sendCard(credentials, card, submission.id, fetchImpl);
}

export function notifyManualReviews(
  credentials: Credentials,
  items: { id: string; song_id: string; title: string; reason: string }[],
  siteUrl: string,
  fetchImpl: typeof fetch,
) {
  return sendCard(
    credentials,
    {
      schema: "2.0",
      header: {
        template: "orange",
        title: { tag: "plain_text", content: `布谷小调 · ${items.length} 条投稿需复核` },
      },
      body: {
        elements: [
          {
            tag: "div",
            text: {
              tag: "plain_text",
              content: items
                .map((item) => `《${item.title}》 · ${item.song_id}\n${item.reason}`)
                .join("\n\n"),
            },
          },
          {
            tag: "button",
            type: "primary",
            text: { tag: "plain_text", content: "前往审核" },
            behaviors: [{ type: "open_url", default_url: new URL("/admin", siteUrl).href }],
          },
        ],
      },
    },
    `review-${items[0].id}`,
    fetchImpl,
  );
}
