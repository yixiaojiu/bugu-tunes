import type { Metadata } from "next";
import { numericSong } from "@/features/sheet/notation";
import { SITE_NAME } from "@/lib/site";
import { clearSkyOverLiyue } from "@/songs/clear-sky-over-liyue";
import { songList } from "@/songs/song-list";
import { UsageGuide } from "./usage-guide";

const title = `曲谱使用说明 · ${SITE_NAME}`;
const description =
  "将你的应用接入布谷小调，按 ID 读取公开曲谱或同步完整曲库。查看署名规范、记谱规则和接口示例。";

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
