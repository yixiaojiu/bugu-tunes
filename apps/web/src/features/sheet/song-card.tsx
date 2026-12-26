import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StarIcon } from "@/components/decorations";
import { FavoriteButton } from "@/features/library/favorite-button";
import type { SongSummary } from "@/features/library/saved-songs";
import { type InstrumentId, resolveInstrument } from "@/features/sheet/notation";

export const INSTRUMENT_BADGE_CLASSES: Record<InstrumentId, string> = {
  recorder: "bg-[#e3f2ff] text-[#286399]",
  music_tiles: "bg-[#dcf5e8] text-[#226959]",
  guitar: "bg-[#ffefd6] text-[#9b5518]",
};

const CARD_TINTS = [
  "bg-[#fff0de]",
  "bg-[#ffe7ef]",
  "bg-[#e6f3ff]",
  "bg-[#e7f7ee]",
  "bg-[#f0eaff]",
  "bg-[#fff6d6]",
];

/** 收藏、编辑和删除均在谱面链接外，点击操作不会打开谱面。 */
export function SongCard({
  song,
  index,
  action,
  paired,
  latest = false,
  prefetch = false,
  onTag,
}: {
  song: SongSummary;
  index: number;
  action?: ReactNode;
  paired?: boolean;
  latest?: boolean;
  prefetch?: boolean;
  onTag?: (tag: string) => void;
}) {
  const { t } = useTranslation();
  const instrument = resolveInstrument(song.instrument);
  // 历史投稿只有原署名，站内投稿的整理者和投稿账号可能不同。
  const submitter =
    song.source === "player" && song.owner_username === undefined
      ? song.author
      : song.owner_username;
  return (
    <div
      className={`relative flex flex-col rounded-[1.5rem] ring-1 ring-white shadow-[0_3px_0_#624f6810] transition hover:-translate-y-1 hover:shadow-[0_6px_0_#624f6815] ${CARD_TINTS[index % CARD_TINTS.length]}`}
    >
      <div className="flex flex-1 flex-col rounded-[1.5rem] p-5">
        <div className="mb-4 flex-1 pr-9">
          <h3 className="text-xl leading-snug font-black wrap-anywhere">
            <Link
              href={`/song?id=${song.id}`}
              prefetch={prefetch ? undefined : false}
              className="after:absolute after:inset-0 after:rounded-[1.5rem]"
            >
              {song.title}
            </Link>
          </h3>
          {song.subtitle !== undefined && (
            <p
              className="mt-1 line-clamp-2 text-sm font-semibold text-ink/65 wrap-anywhere"
              title={song.subtitle}
            >
              {song.subtitle}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          {latest && (
            <span className="rounded-full bg-[#ffddc7] px-2 py-0.5 text-[#963c15]">
              {t("sheet.latest")}
            </span>
          )}
          <span className={`rounded-full px-2 py-0.5 ${INSTRUMENT_BADGE_CLASSES[instrument]}`}>
            {t(`${instrument}.name`)}
          </span>
          {paired && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#eee5ff] px-2 py-0.5 text-[#6e479e]">
              <span aria-hidden="true">♫</span>
              {t("ensemble.title")}
            </span>
          )}
          {song.difficulty !== undefined && (
            <span className="mr-1 flex">
              <span className="sr-only">{t("sheet.level", { level: song.difficulty })}</span>
              {[1, 2, 3].map((star) => (
                <StarIcon key={star} className="size-4" filled={star <= song.difficulty!} />
              ))}
            </span>
          )}
          {song.tags?.map((tag) =>
            onTag ? (
              <button
                key={tag}
                type="button"
                onClick={() => onTag(tag)}
                className="relative rounded-full bg-white/80 px-2 py-0.5 text-ink/70 wrap-anywhere hover:bg-white hover:text-ink"
              >
                {tag}
              </button>
            ) : (
              <span
                key={tag}
                className="rounded-full bg-white/80 px-2 py-0.5 text-ink/70 wrap-anywhere"
              >
                {tag}
              </span>
            ),
          )}
        </div>
        <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs font-bold text-ink/65">
          <span>{song.bpm} BPM</span>
          {song.tileCount !== undefined && (
            <span>{t("music_tiles.count", { count: song.tileCount })}</span>
          )}
          {song.author !== undefined && song.author !== submitter && (
            <span className="wrap-anywhere">
              {t("sheet.arranged")} {song.author}
            </span>
          )}
          {submitter !== undefined && (
            <span className="text-[#267155] wrap-anywhere">
              {t("sheet.submitted")} {submitter}
            </span>
          )}
        </div>
      </div>
      <div className="absolute top-3 right-3">
        <FavoriteButton song={song} />
      </div>
      {action && <div className="relative px-5 pb-4">{action}</div>}
    </div>
  );
}
