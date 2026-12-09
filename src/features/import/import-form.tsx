"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buildSubmitSongIssueUrl, CONTRIBUTING_GUIDE_URL } from "@/features/import/contribute";
import { IMPORT_PROMPT } from "@/features/import/import-prompt";
import { importSong } from "@/features/import/imported-songs";

const BACK_LINK_CLASS =
  "inline-flex items-center gap-1 rounded-full bg-white/60 px-3 py-1.5 text-sm font-bold text-ink/70 ring-1 ring-white transition hover:bg-white";
const PRIMARY_BUTTON =
  "rounded-full bg-peach px-6 py-2.5 font-black text-white shadow-[0_4px_0_#e07f4a] transition active:translate-y-0.5 active:shadow-[0_2px_0_#e07f4a]";
const SECONDARY_BUTTON =
  "rounded-full bg-white px-5 py-2.5 font-black text-ink shadow-[0_4px_0_#f0d9c8] transition active:translate-y-0.5 active:shadow-[0_2px_0_#f0d9c8]";
const STEP_CARD = "mb-5 rounded-[2rem] bg-white/65 p-4 ring-1 ring-white sm:p-6";
const STEP_BADGE =
  "grid size-6 shrink-0 place-items-center rounded-full bg-peach text-xs font-black text-white";

/** 导入页：复制提示词给其他 AI 生成谱面 JSON，粘贴回来校验后存到本机并跳到谱面页。 */
export function ImportForm() {
  const router = useRouter();
  const [json, setJson] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function copyPrompt() {
    await navigator.clipboard.writeText(IMPORT_PROMPT);
    setCopied(true);
  }

  function submit() {
    try {
      const song = importSong(json);
      router.push(`/song?id=${song.id}`);
    } catch (importError) {
      setError((importError as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link href="/" prefetch={false} className={BACK_LINK_CLASS}>
          ← 曲库
        </Link>
        <Link href="/create" prefetch={false} className={BACK_LINK_CLASS}>
          想自己写谱？→
        </Link>
      </div>
      <header className="mb-5">
        <h1 className="text-3xl font-black sm:text-4xl">导入谱面</h1>
        <p className="mt-1 font-semibold text-ink/55">
          让 AI 帮你把想弹的歌改编成竖笛按键谱，导入后就能试听、跟弹和节奏练习
        </p>
      </header>

      <section className={STEP_CARD}>
        <div className="mb-3 flex items-center gap-2">
          <span className={STEP_BADGE}>1</span>
          <h2 className="font-black">复制提示词，发给 AI</h2>
        </div>
        <p className="mb-3 text-sm font-semibold text-ink/60">
          复制后发给 ChatGPT、DeepSeek、Claude 等任意 AI，接着告诉它想弹哪首歌就行，例如「小星星」。
          手头有简谱可以一起发过去，弹出来会更准。
        </p>
        <pre className="mb-3 max-h-64 overflow-auto rounded-2xl bg-cream/80 p-3 text-xs leading-relaxed whitespace-pre-wrap text-ink/75">
          {IMPORT_PROMPT}
        </pre>
        <button onClick={copyPrompt} className={copied ? SECONDARY_BUTTON : PRIMARY_BUTTON}>
          {copied ? "已复制 ✓" : "复制提示词"}
        </button>
      </section>

      <section className={STEP_CARD}>
        <div className="mb-3 flex items-center gap-2">
          <span className={STEP_BADGE}>2</span>
          <h2 className="font-black">粘贴 AI 给出的 JSON</h2>
        </div>
        <p className="mb-3 text-sm font-semibold text-ink/60">
          点 AI 回复里代码块的复制按钮，只粘贴 JSON 本身。导入的谱面只保存在这台设备的浏览器里。
        </p>
        <textarea
          value={json}
          onChange={(event) => {
            setJson(event.target.value);
            setError(null);
          }}
          placeholder={'{\n  "title": "…",\n  "sheet": "…"\n}'}
          spellCheck={false}
          className="mb-3 h-56 w-full rounded-2xl bg-white p-3 font-mono text-sm ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
        />
        {error !== null && (
          <p className="mb-3 rounded-2xl bg-[#ffe7ef] px-3 py-2 text-sm font-bold text-[#c0446b]">
            {error}
          </p>
        )}
        <button
          onClick={submit}
          disabled={json.trim() === ""}
          className={`${PRIMARY_BUTTON} disabled:opacity-50`}
        >
          导入并预览
        </button>
      </section>

      <section id="contribute" className={`${STEP_CARD} scroll-mt-6`}>
        <div className="mb-3 flex items-center gap-2">
          <span className={STEP_BADGE}>3</span>
          <h2 className="font-black">把谱面分享进官方曲库（可选）</h2>
        </div>
        <p className="mb-4 text-sm font-semibold text-ink/60">
          导入试听没问题后，欢迎把好听的谱面投稿给所有玩家！你可以在已导入的谱面页右上角点「投稿到曲库」一键带上
          JSON 提交，或直接前往 GitHub 填写投稿表单；熟悉 Git 的开发者也可以直接提 PR。
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={buildSubmitSongIssueUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className={PRIMARY_BUTTON}
          >
            去 GitHub 投稿谱面 ↗
          </a>
          <a
            href={CONTRIBUTING_GUIDE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={SECONDARY_BUTTON}
          >
            开发者 PR 贡献指南 ↗
          </a>
        </div>
      </section>
    </main>
  );
}
