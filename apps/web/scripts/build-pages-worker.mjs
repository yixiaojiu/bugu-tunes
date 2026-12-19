import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";

const webDir = resolve(import.meta.dirname, "..");
const outDir = resolve(webDir, "out");
const entryPoint = resolve(webDir, "../api/src/pages-worker.ts");

await build({
  entryPoints: [entryPoint],
  outfile: resolve(outDir, "_worker.js"),
  tsconfig: resolve(webDir, "tsconfig.json"),
  bundle: true,
  format: "esm",
  target: "es2022",
  platform: "browser",
  conditions: ["workerd", "worker", "browser"],
  minify: true,
  logLevel: "info",
});

/**
 * 仅把 /api/* 路由给 _worker.js，所有 HTML / JS / CSS / 图片绕过 Worker
 * 直接走 Cloudflare Pages 免费静态 CDN，不消耗每日 10 万次 Function 额度。
 */
const routes = {
  version: 1,
  include: ["/api/*"],
  exclude: [],
};

writeFileSync(resolve(outDir, "_routes.json"), `${JSON.stringify(routes, null, 2)}\n`, "utf8");
console.log("Generated Cloudflare Pages _worker.js and _routes.json in apps/web/out/");
