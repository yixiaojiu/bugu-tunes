import type {
  AdminAnalyticsResponse,
  AnalyticsFeedVersion,
  ClientPlatform,
  ClientVersionStat,
  DailyTrafficStat,
} from "@bugu-tunes/shared";
import type { Context } from "hono";
import type { SongsFeedVersion } from "./cache";
import { sha256Hex } from "./crypto";
import type { Env } from "./env";

export const DEFAULT_ANALYTICS_DATASET = "bugu_tunes_metrics";

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const DATASET_NAME_PATTERN = /^[a-zA-Z0-9_]{1,64}$/;
const CLIENT_VERSION_PATTERN = /^[0-9A-Za-z._-]{1,24}$/;

export function beijingDate(iso: string): string {
  const timestamp = Date.parse(iso);
  const safeMs = Number.isFinite(timestamp) ? timestamp : Date.now();
  return new Date(safeMs + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
}

export function resolveDatasetName(raw?: string): string {
  const trimmed = raw?.trim();
  if (trimmed && DATASET_NAME_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_ANALYTICS_DATASET;
}

export function detectClientPlatform(userAgent: string, platformHeader?: string): ClientPlatform {
  const normalizedHeader = platformHeader?.trim().toLowerCase();
  if (normalizedHeader === "windows") {
    return "windows";
  }
  if (normalizedHeader === "android") {
    return "android";
  }
  if (/^Dart\//i.test(userAgent.trim())) {
    return "android";
  }
  return "web";
}

export function resolveClientVersion(
  platform: ClientPlatform,
  feedVersion: SongsFeedVersion,
  versionHeader?: string,
): string {
  const trimmed = versionHeader?.trim();
  if (trimmed && CLIENT_VERSION_PATTERN.test(trimmed)) {
    return trimmed;
  }
  if (platform === "android") {
    return feedVersion === "v1" ? "0.1.x" : "0.2.x";
  }
  if (platform === "windows") {
    return "windows";
  }
  return "web";
}

/**
 * 搭便车记录公开曲库拉取请求到 Cloudflare Workers Analytics Engine：
 * - 不增加额外 Worker 请求与 D1 写入
 * - 使用「北京时间日期 + 盐值 + IP + UA」的单向哈希做当日匿名 UV 去重，不保存原始 IP
 * - 任何异常静默吞掉，绝不影响主接口返回
 */
export async function recordSongsFeedVisit(
  c: Context<{ Bindings: Env }>,
  feedVersion: SongsFeedVersion,
  nowIso: string,
): Promise<void> {
  const dataset = c.env.ANALYTICS;
  if (!dataset) {
    return;
  }
  try {
    const userAgent = c.req.header("User-Agent") ?? "";
    const platform = detectClientPlatform(userAgent, c.req.header("X-Client-Platform"));
    const clientVersion = resolveClientVersion(
      platform,
      feedVersion,
      c.req.header("X-Client-Version"),
    );
    const day = beijingDate(nowIso);
    const ip =
      c.req.header("CF-Connecting-IP")?.trim() ??
      c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ??
      "unknown";
    const salt = c.env.ANALYTICS_SALT?.trim() || c.env.CF_ACCOUNT_ID?.trim() || "bugu-tunes";
    const visitorHash = (await sha256Hex(`${day}|${salt}|${ip}|${userAgent}`)).slice(0, 16);

    dataset.writeDataPoint({
      blobs: [platform, feedVersion, day, visitorHash, clientVersion],
      doubles: [1],
      indexes: [visitorHash],
    });
  } catch {
    // 统计写入失败不影响正常曲库下发
  }
}

interface SqlApiResponse<Row> {
  data?: Row[];
}

interface DailyPlatformRow {
  day?: string;
  platform?: string;
  requests?: number | string;
  uv?: number | string;
}

interface ClientVersionRow {
  day?: string;
  platform?: string;
  feed_version?: string;
  client_version?: string;
  requests?: number | string;
  uv?: number | string;
}

function toCount(value: number | string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

function isMissingDatasetError(status: number, bodyText: string): boolean {
  if (status !== 400 && status !== 404) {
    return false;
  }
  return /unknown table|does not exist|not found/i.test(bodyText);
}

async function runAnalyticsSql<Row>(
  accountId: string,
  token: string,
  sql: string,
  fetchImpl: typeof fetch,
): Promise<{ rows: Row[]; missingDataset: boolean }> {
  const response = await fetchImpl(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/analytics_engine/sql`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "text/plain; charset=utf-8",
      },
      body: sql,
    },
  );
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    if (isMissingDatasetError(response.status, errorText)) {
      return { rows: [], missingDataset: true };
    }
    throw new Error(`Analytics SQL API HTTP ${response.status}`);
  }
  const payload = (await response.json()) as SqlApiResponse<Row>;
  return {
    rows: Array.isArray(payload.data) ? payload.data : [],
    missingDataset: false,
  };
}

export async function queryAdminAnalytics(
  env: Env,
  options: { days?: number; fetchImpl?: typeof fetch } = {},
): Promise<AdminAnalyticsResponse> {
  const rawDays = options.days ?? 14;
  const days = Math.min(30, Math.max(1, Math.trunc(rawDays)));
  const dataset = resolveDatasetName(env.ANALYTICS_DATASET);
  const accountId = env.CF_ACCOUNT_ID?.trim();
  const token = env.CF_ANALYTICS_TOKEN?.trim();

  if (!accountId || !token) {
    return { configured: false, days, dataset, daily: [] };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  // 多查 1 天以覆盖 UTC 与北京时间（UTC+8）的跨日边界，再按北京时间日期截断。
  const lookbackDays = days + 1;

  const platformSql = `
SELECT
  blob3 AS day,
  blob1 AS platform,
  SUM(_sample_interval) AS requests,
  COUNT(DISTINCT blob4) AS uv
FROM ${dataset}
WHERE timestamp >= NOW() - INTERVAL '${lookbackDays}' DAY
  AND blob3 != ''
GROUP BY day, platform
ORDER BY day DESC
`.trim();

  const versionSql = `
SELECT
  blob3 AS day,
  blob1 AS platform,
  MAX(blob2) AS feed_version,
  blob5 AS client_version,
  SUM(_sample_interval) AS requests,
  COUNT(DISTINCT blob4) AS uv
FROM ${dataset}
WHERE timestamp >= NOW() - INTERVAL '${lookbackDays}' DAY
  AND blob1 IN ('android', 'windows')
  AND blob3 != ''
GROUP BY day, platform, client_version
ORDER BY day DESC, uv DESC
`.trim();

  const [platformResult, versionResult] = await Promise.all([
    runAnalyticsSql<DailyPlatformRow>(accountId, token, platformSql, fetchImpl),
    runAnalyticsSql<ClientVersionRow>(accountId, token, versionSql, fetchImpl),
  ]);

  if (platformResult.missingDataset || versionResult.missingDataset) {
    return { configured: true, days, dataset, daily: [] };
  }

  const byDay = new Map<string, DailyTrafficStat>();
  const ensureDay = (day: string): DailyTrafficStat => {
    let entry = byDay.get(day);
    if (!entry) {
      entry = {
        day,
        android_uv: 0,
        android_requests: 0,
        windows_uv: 0,
        windows_requests: 0,
        web_uv: 0,
        web_requests: 0,
        android_versions: [],
        windows_versions: [],
      };
      byDay.set(day, entry);
    }
    return entry;
  };

  for (const row of platformResult.rows) {
    const day = row.day?.trim();
    if (!day) continue;
    const entry = ensureDay(day);
    if (row.platform === "android") {
      entry.android_uv = toCount(row.uv);
      entry.android_requests = toCount(row.requests);
    } else if (row.platform === "windows") {
      entry.windows_uv = toCount(row.uv);
      entry.windows_requests = toCount(row.requests);
    } else if (row.platform === "web") {
      entry.web_uv = toCount(row.uv);
      entry.web_requests = toCount(row.requests);
    }
  }

  const normalizeFeedVersion = (raw?: string): AnalyticsFeedVersion =>
    raw === "v1" || raw === "builtin-v2" || raw === "v3" || raw === "builtin-v3" ? raw : "v2";

  for (const row of versionResult.rows) {
    const day = row.day?.trim();
    if (!day) continue;
    const platform = row.platform === "windows" ? "windows" : "android";
    const feedVersion = normalizeFeedVersion(row.feed_version);
    const clientVersion =
      row.client_version?.trim() ||
      (platform === "windows" ? "windows" : feedVersion === "v1" ? "0.1.x" : "0.2.x");
    const versionStat: ClientVersionStat = {
      feed_version: feedVersion,
      client_version: clientVersion,
      uv: toCount(row.uv),
      requests: toCount(row.requests),
    };
    const target = ensureDay(day);
    if (platform === "windows") {
      target.windows_versions.push(versionStat);
    } else {
      target.android_versions.push(versionStat);
    }
  }

  const sortVersions = (items: ClientVersionStat[]) =>
    items.sort(
      (a, b) =>
        b.uv - a.uv || b.requests - a.requests || a.client_version.localeCompare(b.client_version),
    );

  const daily = [...byDay.values()]
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(0, days)
    .map((entry) => ({
      ...entry,
      android_versions: sortVersions(entry.android_versions),
      windows_versions: sortVersions(entry.windows_versions),
    }));

  return { configured: true, days, dataset, daily };
}
