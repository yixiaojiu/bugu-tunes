import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Bunting, Sparkles } from "@/components/decorations";
import { LanguageProvider } from "@/i18n/provider";
import { OG_IMAGE_PATH, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";

const nunito = localFont({
  src: "./fonts/nunito-latin.woff2",
  weight: "200 1000",
  style: "normal",
  display: "swap",
  variable: "--font-nunito",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  description: SITE_DESCRIPTION,
  keywords: [
    "星布谷地",
    SITE_NAME,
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
        <LanguageProvider>
          <div className="grow">{children}</div>
        </LanguageProvider>
      </body>
    </html>
  );
}
