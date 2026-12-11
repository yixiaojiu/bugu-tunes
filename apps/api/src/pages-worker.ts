import type { Env } from "./env";
import app from "./index";

interface PagesEnv extends Env {
  ASSETS?: Fetcher;
}

/**
 * Cloudflare Pages Advanced Mode 入口（构建时打包为 apps/web/out/_worker.js）：
 * 配合 _routes.json 只拦截 /api/*，静态页面与资源直接由 Cloudflare Pages 免费静态 CDN 返回。
 */
export default {
  async fetch(request: Request, env: PagesEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return app.fetch(request, env, ctx);
    }
    if (env.ASSETS !== undefined) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
