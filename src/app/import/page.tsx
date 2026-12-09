import type { Metadata } from "next";
import { ImportForm } from "@/features/import/import-form";
import { OG_IMAGE_PATH } from "@/lib/site";

const IMPORT_TITLE = "导入谱面 · 布谷琴谱";
const IMPORT_DESCRIPTION =
  "复制提示词让 AI 把任意歌曲改编成星布谷地竖笛按键谱 JSON，一键导入在线试听、跟弹、节奏练习并投稿到官方曲库。";

export const metadata: Metadata = {
  title: IMPORT_TITLE,
  description: IMPORT_DESCRIPTION,
  alternates: { canonical: "/import" },
  openGraph: {
    title: IMPORT_TITLE,
    description: IMPORT_DESCRIPTION,
    url: "/import",
    images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: IMPORT_TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: IMPORT_TITLE,
    description: IMPORT_DESCRIPTION,
    images: [OG_IMAGE_PATH],
  },
};

export default function ImportPage() {
  return <ImportForm />;
}
