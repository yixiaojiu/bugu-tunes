export interface Env {
  DB: D1Database;
  ADMIN_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  /** 逗号分隔的允许跨域来源，例如 "https://bugu-tunes.yixiaojiu.top,http://localhost:3000"。 */
  CORS_ORIGINS?: string;
}
