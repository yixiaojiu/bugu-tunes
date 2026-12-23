import type { Metadata } from "next";
import { numericSong } from "@/features/sheet/notation";
import { SITE_NAME } from "@/lib/site";
import { clearSkyOverLiyue } from "@/songs/clear-sky-over-liyue";
import { songList } from "@/songs/song-list";
import { UsageGuide } from "./usage-guide";

const title = `曲谱使用说明 · ${SITE_NAME}`;
const description =
  "查看布谷小调公开曲谱的署名要求、v3 曲库接口、三种乐器的记谱规则和 Node.js 同步示例。";

export const metadata: Metadata = {
  description,
  alternates: { canonical: "/usage" },
  openGraph: { title, description, url: "/usage" },
  twitter: { card: "summary", title, description },
};

export default function UsagePage() {
  const example = songList.find((song) => song.id === clearSkyOverLiyue.id)!;
  return <UsageGuide example={numericSong(example)} />;
}
