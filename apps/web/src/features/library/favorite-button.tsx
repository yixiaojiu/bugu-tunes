"use client";

import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import {
  type FavoriteCollection,
  readFavoriteCollections,
  readFavorites,
  type SongSummary,
  subscribeFavoriteCollections,
  subscribeFavorites,
  toggleFavorite,
} from "./saved-songs";

const empty: SongSummary[] = [];
const emptyCollections: FavoriteCollection[] = [];

export function useFavorites() {
  return useSyncExternalStore(subscribeFavorites, readFavorites, () => empty);
}

export function useFavoriteCollections() {
  return useSyncExternalStore(
    subscribeFavoriteCollections,
    readFavoriteCollections,
    () => emptyCollections,
  );
}

export function FavoriteButton({ song }: { song: SongSummary }) {
  const { t } = useTranslation();
  const saved = useFavorites().some((item) => item.id === song.id);
  const label = saved ? t("library.unfavorite") : t("library.favorite");
  return (
    <button
      type="button"
      aria-label={t(saved ? "library.remove" : "library.add", { title: song.title })}
      aria-pressed={saved}
      title={label}
      onClick={() => toggleFavorite(song)}
      className={`grid size-10 shrink-0 place-items-center rounded-full bg-white/80 transition hover:scale-110 hover:bg-white hover:text-[#df4774] active:scale-95 ${saved ? "text-[#e94e7e]" : "text-ink/50"}`}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5"
        fill={saved ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      >
        <path d="M12 20.5C9.1 18.2 2.5 13.8 2.5 8.4a5.3 5.3 0 0 1 9.5-3.1 5.3 5.3 0 0 1 9.5 3.1c0 5.4-6.6 9.8-9.5 12.1Z" />
      </svg>
    </button>
  );
}
