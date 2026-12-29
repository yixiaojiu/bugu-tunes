export interface Env {
  DB: D1Database;
  SONGS_CACHE: KVNamespace;
  SUPPORT_CACHE?: KVNamespace;
  AFDIAN_USER_ID?: string;
  AFDIAN_API_TOKEN?: string;
  ANALYTICS?: AnalyticsEngineDataset;
  CF_ACCOUNT_ID?: string;
  CF_ANALYTICS_TOKEN?: string;
  ANALYTICS_DATASET?: string;
  ANALYTICS_SALT?: string;
  TURNSTILE_SECRET_KEY?: string;
  AI_REVIEW_ENABLED?: string;
  FEISHU_APP_ID?: string;
  FEISHU_APP_SECRET?: string;
  FEISHU_CHAT_ID?: string;
  /** 逗号分隔的允许跨域来源，例如 "https://bugu-tunes.yixiaojiu.top,http://localhost:3721"。 */
  CORS_ORIGINS?: string;
}
