import type { Metadata } from "next";
import { DownloadPage } from "@/features/download/download-page";
import { OG_IMAGE_PATH, SITE_NAME } from "@/lib/site";
import manifest from "../../../public/client/version.json";

const title = `客户端下载 · ${SITE_NAME}`;
const description =
  "查看布谷小调 Android 与 Windows 客户端的下载信息与新手安装运行教程，支持离线看谱、写谱、跟弹、节奏练习与游戏内自动演奏。";

export const metadata: Metadata = {
  description,
  alternates: { canonical: "/download" },
  openGraph: {
    title,
    description,
    url: "/download",
    images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: title }],
  },
  twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE_PATH] },
};

export default function Download() {
  return <DownloadPage android={manifest.android} windows={manifest.windows} />;
}
