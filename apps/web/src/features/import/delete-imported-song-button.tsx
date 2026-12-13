"use client";

import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/dialog";
import { deleteImportedSong } from "@/features/import/imported-songs";
import type { Song } from "@/features/sheet/notation";

const SECONDARY_BUTTON =
  "rounded-full bg-white px-5 py-2.5 font-black text-ink shadow-[0_4px_0_#f0d9c8] transition active:translate-y-0.5 active:shadow-[0_2px_0_#f0d9c8]";
const DANGER_BUTTON =
  "rounded-full bg-sakura px-5 py-2.5 font-black text-white shadow-[0_4px_0_#e06a90] transition active:translate-y-0.5 active:shadow-[0_2px_0_#e06a90]";

/** 删除本机导入谱面的按钮：先弹出站内确认框，确认后删除，onDeleted 收到删除后剩下的导入谱面。 */
export function DeleteImportedSongButton({
  song,
  onDeleted,
}: {
  song: Song;
  onDeleted: (remainingSongs: Song[]) => void;
}) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        onClick={() => dialogRef.current!.showModal()}
        className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-[#d9507c] ring-1 ring-sakura/60 transition hover:bg-sakura hover:text-white"
      >
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.8 6.8v4M9.2 6.8v4" />
        </svg>
        {t("local.delete")}
      </button>
      <Dialog ref={dialogRef}>
        <h2 className="text-xl font-black">{t("local.confirm", { title: song.title })}</h2>
        <p className="mt-2 text-sm font-semibold text-ink/60">{t("local.warning")}</p>
        <div className="mt-5 flex justify-center gap-3">
          <button onClick={() => dialogRef.current!.close()} className={SECONDARY_BUTTON}>
            {t("local.keep")}
          </button>
          <button
            onClick={() => {
              dialogRef.current!.close();
              onDeleted(deleteImportedSong(song.id));
            }}
            className={DANGER_BUTTON}
          >
            {t("local.delete")}
          </button>
        </div>
      </Dialog>
    </>
  );
}
