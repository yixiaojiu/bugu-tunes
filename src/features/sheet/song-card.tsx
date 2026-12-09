import Link from "next/link";
import type { ReactNode } from "react";
import { StarIcon } from "@/components/decorations";
import { parseSheet, type Song } from "@/features/sheet/notation";

const CARD_TINTS = [
  "bg-[#fff0de]",
  "bg-[#ffe7ef]",
  "bg-[#e6f3ff]",
  "bg-[#e7f7ee]",
  "bg-[#f0eaff]",
  "bg-[#fff6d6]",
];

/** 曲库卡片：内置曲库与「我的谱面」共用；action 渲染在链接之外，例如编辑与删除按钮。 */
export function SongCard({
  song,
  index,
  action,
  prefetch = false,
}: {
  song: Song;
  index: number;
  action?: ReactNode;
  /** 仅首张卡片开启预加载以提前缓存 /song 页面资源，避免多张不同 ?id= 卡片重复发预取请求。 */
  prefetch?: boolean;
}) {
  return (
    <div
      className={`rounded-[1.75rem] p-4 ring-1 ring-white transition hover:-translate-y-1 hover:shadow-[0_8px_0_rgb(240_217_200/0.8)] ${CARD_TINTS[index % CARD_TINTS.length]}`}
    >
      <Link href={`/song?id=${song.id}`} prefetch={prefetch ? undefined : false} className="block">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-xl font-black">{song.title}</h3>
            {song.subtitle !== undefined && (
              <p className="text-sm font-semibold text-ink/55">{song.subtitle}</p>
            )}
          </div>
          {song.difficulty !== undefined && (
            <span className="flex shrink-0">
              {[1, 2, 3].map((star) => (
                <StarIcon key={star} className="size-4" filled={star <= song.difficulty!} />
              ))}
            </span>
          )}
        </div>
        <div className="mt-3 flex gap-1">
          {parseSheet(song.sheet)
            .notes.slice(0, 8)
            .map((note, noteIndex) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: 开头几个音的顺序固定
                key={noteIndex}
                className="grid size-7 place-items-center rounded-lg bg-white/80 text-xs font-black"
              >
                {note.key}
              </span>
            ))}
          <span className="grid h-7 place-items-center px-1 text-xs font-black text-ink/40">…</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-bold">
          {song.tags?.map((tag) => (
            <span key={tag} className="rounded-full bg-white/70 px-2 py-0.5 text-ink/65">
              {tag}
            </span>
          ))}
          <span className="px-1 py-0.5 text-ink/45">
            {song.bpm} BPM{song.author !== undefined && ` · 整理：${song.author}`}
          </span>
        </div>
      </Link>
      {action}
    </div>
  );
}
