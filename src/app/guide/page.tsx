import type { Metadata } from "next";
import { Suspense } from "react";
import { GuideDetail } from "@/features/guide/guide-detail";

export const metadata: Metadata = {
  title: "弹奏小技巧 · 布谷琴谱",
  description: "星布谷地乐器弹奏指南与实用小技巧，包含指法分工、切键、延音控制与分段练习方法。",
};

/** 弹奏指南页：/guide?instrument=recorder。静态导出下读取查询参数的组件必须包在 Suspense 里。 */
export default function GuidePage() {
  return (
    <Suspense>
      <GuideDetail />
    </Suspense>
  );
}
