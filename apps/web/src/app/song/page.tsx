import type { Metadata } from "next";
import { Suspense } from "react";
import { SongDetail } from "@/features/sheet/song-detail";

export const metadata: Metadata = {
  title: "竖笛按键谱 · 布谷琴谱",
  description:
    "星布谷地竖笛按键谱在线演奏页：支持试听、慢速选小节循环、等待跟弹、节奏判定与全屏看谱。",
};

/** 谱面页：/song?id=xxx。静态导出下读取查询参数的组件必须包在 Suspense 里。 */
export default function SongPage() {
  return (
    <Suspense>
      <SongDetail />
    </Suspense>
  );
}
