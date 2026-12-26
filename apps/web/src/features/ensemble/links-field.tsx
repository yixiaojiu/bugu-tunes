import { type EnsembleLink, MAX_ENSEMBLE_LINKS, MAX_OFFSET_BEATS } from "@bugu-tunes/shared";
import { useTranslation } from "react-i18next";
import { pairing, type PickerBase } from "./ensemble";
import { LibraryStatus, SongPicker, SongSummary, useEnsembleLibrary } from "./song-picker";

export function BeatOffset({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  const button =
    "size-9 rounded-full bg-white text-lg font-black text-ink shadow-sm hover:bg-peach/25 disabled:opacity-40";
  return (
    <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink/5 p-1">
      <button
        type="button"
        aria-label={t("ensemble.earlier")}
        className={button}
        disabled={value <= -MAX_OFFSET_BEATS}
        onClick={() => onChange(value - 0.5)}
      >
        −
      </button>
      <button
        type="button"
        className="min-w-21 px-1 text-center text-xs font-black text-ink/80"
        aria-label={t("ensemble.resetOffset")}
        title={t("ensemble.resetOffset")}
        onClick={() => onChange(0)}
      >
        <span aria-live="polite">
          {value === 0
            ? t("ensemble.together")
            : t(value < 0 ? "ensemble.early" : "ensemble.late", { beats: Math.abs(value) })}
        </span>
      </button>
      <button
        type="button"
        aria-label={t("ensemble.later")}
        className={button}
        disabled={value >= MAX_OFFSET_BEATS}
        onClick={() => onChange(value + 0.5)}
      >
        +
      </button>
    </div>
  );
}

export function LinksField({
  base,
  links,
  onChange,
  picking,
  setPicking,
}: {
  base: PickerBase;
  links: EnsembleLink[];
  onChange: (links: EnsembleLink[]) => void;
  picking: boolean;
  setPicking: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const library = useEnsembleLibrary(picking || links.length > 0);
  return (
    <div className="sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink/60">{t("ensemble.links")}</span>
        <button
          type="button"
          className="rounded-full bg-white px-3 py-2 text-xs font-black shadow-sm ring-1 ring-[#f0d9c8] hover:bg-ink hover:text-white disabled:opacity-50"
          disabled={links.length >= MAX_ENSEMBLE_LINKS}
          onClick={() => setPicking(true)}
        >
          {links.length >= MAX_ENSEMBLE_LINKS
            ? t("ensemble.max", { count: MAX_ENSEMBLE_LINKS })
            : t("ensemble.add")}
        </button>
      </div>
      {links.length > 0 && <LibraryStatus library={library} />}
      {links.map((link) => {
        const song = library.songs.find(
          (item) => item.id === link.song_id && item.instrument !== "music_tiles",
        );
        if (!song && library.state !== "ready") return null;
        return (
          <div
            key={link.song_id}
            className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-white/80 p-3"
          >
            <div className="min-w-0 basis-40 grow">
              {song ? (
                <SongSummary song={song} />
              ) : (
                <span className="text-sm font-bold text-[#ae3f61]">
                  {t("ensemble.unavailable")} · {link.song_id}
                </span>
              )}
            </div>
            <button
              type="button"
              className="flex size-9 items-center justify-center rounded-full text-xl text-ink/60 hover:bg-sakura/20 hover:text-ink sm:order-last"
              aria-label={t("ensemble.remove", { title: song?.title ?? link.song_id })}
              onClick={() => onChange(links.filter((entry) => entry !== link))}
            >
              ×
            </button>
            {song && (
              <BeatOffset
                value={link.offset_beats ?? 0}
                onChange={(offset) =>
                  onChange(
                    links.map((item) =>
                      item !== link
                        ? item
                        : { song_id: link.song_id, offset_beats: offset || undefined },
                    ),
                  )
                }
              />
            )}
          </div>
        );
      })}
      {picking && (
        <SongPicker
          library={library}
          base={base}
          multiple
          excluded={links.map((link) => link.song_id)}
          onSelect={(song) => {
            const next = [
              ...links,
              { song_id: song.id, offset_beats: pairing(base, song)?.offset || undefined },
            ];
            onChange(next);
            if (next.length === MAX_ENSEMBLE_LINKS) setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}
