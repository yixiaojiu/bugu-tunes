import type { Metadata } from "next";
import { Suspense } from "react";
import { SongDetail } from "@/features/sheet/song-detail";

export const metadata: Metadata = {
  title: "竖笛按键谱 · 布谷琴谱",
};

/** 谱面页：/song?id=xxx。静态导出下读取查询参数的组件必须包在 Suspense 里。 */
export default function SongPage() {
  return (
    <Suspense>
      <SongDetail />
    </Suspense>
  );
}
