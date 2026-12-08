import type { MetadataRoute } from "next";

/** 静态导出要求路由处理器显式声明为静态，构建时生成 /manifest.webmanifest。 */
export const dynamic = "force-static";

/** 网页清单：让手机浏览器能把布谷琴谱「安装」到主屏幕，像 App 一样全屏打开。 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "布谷琴谱 · 星布谷地竖笛按键谱",
    short_name: "布谷琴谱",
    description: "星布谷地竖笛演奏的按键谱，零基础也能跟着弹：在线试听、等待跟弹、节奏练习。",
    start_url: "/",
    display: "standalone",
    theme_color: "#ffe9dc",
    background_color: "#fff8ef",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
