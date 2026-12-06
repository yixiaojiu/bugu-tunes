import type { Metadata } from "next";
import { ImportForm } from "@/features/import/import-form";

export const metadata: Metadata = {
  title: "导入谱面 · 布谷琴谱",
};

export default function ImportPage() {
  return <ImportForm />;
}
