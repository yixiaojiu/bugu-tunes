import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** 静态导出要求显式声明，构建时生成 /robots.txt。 */
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: "/admin",
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
