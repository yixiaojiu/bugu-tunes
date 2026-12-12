import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import type { ReactNode } from "react";
import { Bunting, Sparkles } from "@/components/decorations";
import { OG_IMAGE_PATH, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["600", "800", "900"],
  variable: "--font-nunito",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  keywords: [
    "星布谷地",
    "布谷琴谱",
    "星布谷地工具",
    "星布谷地玩家自制工具",
    "星布谷地竖笛",
    "星布谷地琴谱",
    "星布谷地乐器",
    "竖笛按键谱",
    "竖笛简谱",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: SITE_TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE_PATH],
  },
  robots: { index: true, follow: true },
  verification: {
    google: "VdQNdHv1F7TldHMacAzYfIZterxxT5BpyTRXn5U0cjI",
  },
  // iOS「添加到主屏幕」后全屏打开，主屏幕上显示的名字。
  appleWebApp: { capable: true, title: SITE_NAME },
};

export const viewport: Viewport = {
  themeColor: "#ffe9dc",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" className={nunito.variable}>
      <body className="flex flex-col font-sans antialiased">
        <Sparkles />
        <Bunting />
        <div className="grow">{children}</div>
        <footer className="px-3 pt-8 pb-6 text-center text-xs text-balance text-ink/50">
          玩家自制的非官方琴谱站，与星布谷地及米哈游无关。
          <br />
          曲谱为简化改编的旋律，原曲版权归原作者所有，仅供交流学习。
        </footer>
      </body>
    </html>
  );
}
