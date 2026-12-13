import type { Metadata } from "next";
import { GuideDetail } from "@/features/guide/guide-detail";
import { DynamicPage } from "@/i18n/provider";
import { OG_IMAGE_PATH, SITE_NAME } from "@/lib/site";

const GUIDE_TITLE = `竖笛弹奏小技巧 · ${SITE_NAME}`;
const GUIDE_DESCRIPTION =
  "星布谷地 7 音竖笛弹奏指南与实用小技巧，包含左右手分区指法、单音切键、延音断奏与慢速分段练习方法。";

export const metadata: Metadata = {
  description: GUIDE_DESCRIPTION,
  alternates: { canonical: "/guide" },
  openGraph: {
    title: GUIDE_TITLE,
    description: GUIDE_DESCRIPTION,
    url: "/guide",
    images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: GUIDE_TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: GUIDE_TITLE,
    description: GUIDE_DESCRIPTION,
    images: [OG_IMAGE_PATH],
  },
};

/** 弹奏指南页：/guide?instrument=recorder。静态导出下读取查询参数的组件必须包在 Suspense 里。 */
export default function GuidePage() {
  return (
    <DynamicPage title={GUIDE_TITLE}>
      <GuideDetail />
    </DynamicPage>
  );
}
