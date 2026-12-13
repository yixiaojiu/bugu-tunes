import type { Metadata } from "next";
import { SongEditor } from "@/features/editor/song-editor";
import { DynamicPage } from "@/i18n/provider";
import { OG_IMAGE_PATH, SITE_NAME } from "@/lib/site";

const CREATE_TITLE = `自己写谱 · ${SITE_NAME}`;
const CREATE_DESCRIPTION =
  "在线编写星布谷地竖笛按键谱：点按发声键盘快捷录入或手敲记号，实时预览谱面、选小节试听，保存至本机并支持投稿进官方曲库。";

export const metadata: Metadata = {
  description: CREATE_DESCRIPTION,
  alternates: { canonical: "/create" },
  openGraph: {
    title: CREATE_TITLE,
    description: CREATE_DESCRIPTION,
    url: "/create",
    images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: CREATE_TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: CREATE_TITLE,
    description: CREATE_DESCRIPTION,
    images: [OG_IMAGE_PATH],
  },
};

/** 自己写谱页：/create（新建）或 /create?id=xxx（编辑已有本机谱面）。静态导出下需包在 Suspense 里。 */
export default function CreatePage() {
  return (
    <DynamicPage title={CREATE_TITLE}>
      <SongEditor />
    </DynamicPage>
  );
}
