import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { clearSkyOverLiyue } from "@/songs/clear-sky-over-liyue";
import { UsageGuide } from "./usage-guide";

const title = `曲谱使用说明 · ${SITE_NAME}`;
const description =
  "了解如何在非商业项目中引用布谷小调的公开曲谱，查看署名示例、曲库接口和谱面格式。";

export const metadata: Metadata = {
  description,
  alternates: { canonical: "/usage" },
  openGraph: { title, description, url: "/usage" },
  twitter: { card: "summary", title, description },
};

export default function UsagePage() {
  const { id, title, author, author_url } = clearSkyOverLiyue;
  return <UsageGuide example={{ id, title, author, author_url }} />;
}
