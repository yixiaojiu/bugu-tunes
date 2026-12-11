export interface Env {
  DB: D1Database;
  /** 逗号分隔的管理员用户名列表（不区分大小写），例如 "yixiaojiu"。 */
  ADMIN_USERNAMES?: string;
  TURNSTILE_SECRET_KEY?: string;
  /** 逗号分隔的允许跨域来源，例如 "https://bugu-tunes.yixiaojiu.top,http://localhost:3000"。 */
  CORS_ORIGINS?: string;
}
