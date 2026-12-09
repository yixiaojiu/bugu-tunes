import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import type { ReactNode } from "react";
import { Bunting, Sparkles } from "@/components/decorations";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["600", "800", "900"],
  variable: "--font-nunito",
});

export const metadata: Metadata = {
  title: "布谷琴谱 · 星布谷地竖笛按键谱",
  description: "星布谷地竖笛演奏的按键谱，零基础也能跟着弹：在线试听、等待跟弹、节奏练习。",
  // iOS「添加到主屏幕」后全屏打开，主屏幕上显示的名字。
  appleWebApp: { capable: true, title: "布谷琴谱" },
};

export const viewport: Viewport = {
  themeColor: "#ffe9dc",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" className={nunito.variable}>
      <body className="font-sans antialiased">
        <Sparkles />
        <Bunting />
        {children}
        <footer className="px-4 pt-6 pb-10 text-center text-xs text-ink/50">
          玩家自制的非官方琴谱站，与星布谷地及米哈游无关。
          <br />
          曲谱为简化改编的旋律，原曲版权归原作者所有，仅供交流学习。
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
