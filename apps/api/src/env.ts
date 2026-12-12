export interface Env {
  DB: D1Database;
  TURNSTILE_SECRET_KEY?: string;
  FEISHU_APP_ID?: string;
  FEISHU_APP_SECRET?: string;
  FEISHU_CHAT_ID?: string;
  /** 逗号分隔的允许跨域来源，例如 "https://bugu-tunes.yixiaojiu.top,http://localhost:3721"。 */
  CORS_ORIGINS?: string;
}
