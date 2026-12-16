"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SongCard } from "@/features/sheet/song-card";
import { useFavoriteCollections, useFavorites } from "./favorite-button";
import {
  addSongsToCollection,
  createFavoriteCollection,
  deleteFavoriteCollection,
  exportFavoritesBackup,
  type FavoriteCollection,
  importFavoritesBackup,
  pinFavoriteSong,
  pinSongInCollection,
  removeFavorites,
  removeSongsFromCollection,
  renameFavoriteCollection,
  type SongSummary,
  toggleSongInCollection,
} from "./saved-songs";

type FavoriteSort = "saved" | "title" | "difficulty";

const PILL_BUTTON =
  "inline-flex items-center gap-1 rounded-full bg-white/75 px-3 py-1.5 text-xs font-black text-ink/75 ring-1 ring-white transition hover:bg-white hover:text-ink";

function BackupDialog({ hasSongs, onClose }: { hasSongs: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialogRef.current!.showModal();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, [onClose]);

  function handleExport() {
    setError(null);
    const json = exportFavoritesBackup();
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "bugu-tunes-favorites.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(t("favorites.backupExported"));
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const text = await file.text();
      const result = importFavoritesBackup(text);
      setNotice(
        t("favorites.backupImported", {
          songs: result.addedSongs,
          collections: result.addedCollections,
        }),
      );
    } catch {
      setError(t("favorites.backupInvalid"));
    }
  }

  return (
    <Dialog ref={dialogRef}>
      <h3 className="text-lg font-black">{t("favorites.backupTitle")}</h3>
      <p className="mt-1 text-xs font-semibold text-ink/60">{t("favorites.backupHint")}</p>

      <div className="mt-4 flex flex-col gap-2.5">
        <button
          type="button"
          disabled={!hasSongs}
          onClick={handleExport}
          className="w-full rounded-full bg-peach px-4 py-2.5 text-sm font-black text-white shadow-[0_3px_0_#e07f4a] transition hover:brightness-105 active:translate-y-0.5 disabled:opacity-45"
        >
          {t("favorites.exportBackup")}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(event) => void handleFileChange(event)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full rounded-full bg-white px-4 py-2.5 text-sm font-black text-ink ring-1 ring-[#f0d9c8] transition hover:bg-cream"
        >
          {t("favorites.importBackup")}
        </button>
      </div>

      {notice !== null && <p className="mt-3 text-xs font-bold text-[#1f7a4c]">{notice}</p>}
      {error !== null && <p className="mt-3 text-xs font-bold text-[#c0446b]">{error}</p>}

      <button
        type="button"
        onClick={onClose}
        className="mt-4 rounded-full bg-white/80 px-5 py-1.5 text-xs font-bold text-ink/65 ring-1 ring-[#f0d9c8] hover:bg-white hover:text-ink"
      >
        {t("common.close")}
      </button>
    </Dialog>
  );
}

function matchesFavoriteQuery(song: SongSummary, rawQuery: string): boolean {
  const tokens = rawQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = [
    song.title,
    song.subtitle ?? "",
    song.author ?? "",
    song.owner_username ?? "",
    ...(song.tags ?? []),
  ]
    .join(" ")
    .toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export function FavoritesManager() {
  const { t, i18n } = useTranslation();
  const songs = useFavorites();
  const collections = useFavoriteCollections();

  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<FavoriteSort>("saved");
  const [managing, setManaging] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creatingList, setCreatingList] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [listError, setListError] = useState<string | null>(null);
  const [renamingList, setRenamingList] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [backupOpen, setBackupOpen] = useState(false);

  const activeCollection: FavoriteCollection | null =
    activeCollectionId === null
      ? null
      : (collections.find((item) => item.id === activeCollectionId) ?? null);

  // 当前选中的歌单被删除时自动回到「全部」。
  useEffect(() => {
    if (activeCollectionId !== null && activeCollection === null) {
      setActiveCollectionId(null);
      setRenamingList(false);
    }
  }, [activeCollection, activeCollectionId]);

  const songMap = useMemo(() => new Map(songs.map((song) => [song.id, song])), [songs]);

  const collectionSongs = useMemo(() => {
    if (activeCollection === null) {
      return songs;
    }
    return activeCollection.songIds
      .map((id) => songMap.get(id))
      .filter((song): song is SongSummary => song !== undefined);
  }, [activeCollection, songMap, songs]);

  const visibleSongs = useMemo(() => {
    const filtered = collectionSongs.filter((song) => matchesFavoriteQuery(song, query));
    if (sort === "saved") {
      return filtered;
    }
    const copy = [...filtered];
    if (sort === "title") {
      copy.sort((a, b) => a.title.localeCompare(b.title, i18n.language));
    } else if (sort === "difficulty") {
      copy.sort((a, b) => (a.difficulty ?? 99) - (b.difficulty ?? 99));
    }
    return copy;
  }, [collectionSongs, i18n.language, query, sort]);

  // 过滤掉已不在当前列表中的勾选 ID。
  const visibleIdSet = useMemo(() => new Set(visibleSongs.map((s) => s.id)), [visibleSongs]);
  const effectiveSelected = useMemo(
    () => selectedIds.filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet],
  );
  const selectedSet = useMemo(() => new Set(effectiveSelected), [effectiveSelected]);

  function toggleSelect(songId: string) {
    setSelectedIds((prev) =>
      prev.includes(songId) ? prev.filter((id) => id !== songId) : [...prev, songId],
    );
  }

  function handleCreateList(event: React.FormEvent) {
    event.preventDefault();
    setListError(null);
    const created = createFavoriteCollection(newListName);
    if (created === null) {
      setListError(t("favorites.listNameInvalid"));
      return;
    }
    setNewListName("");
    setCreatingList(false);
    setActiveCollectionId(created.id);
  }

  function handleRenameList(event: React.FormEvent) {
    event.preventDefault();
    if (activeCollection === null) return;
    setListError(null);
    if (!renameFavoriteCollection(activeCollection.id, renameValue)) {
      setListError(t("favorites.listNameInvalid"));
      return;
    }
    setRenamingList(false);
  }

  function handleDeleteList() {
    if (activeCollection === null) return;
    if (!window.confirm(t("favorites.deleteListConfirm", { name: activeCollection.name }))) {
      return;
    }
    deleteFavoriteCollection(activeCollection.id);
    setActiveCollectionId(null);
    setRenamingList(false);
  }

  const SORT_LABELS: Record<FavoriteSort, string> = {
    saved: t("favorites.sortSaved"),
    title: t("favorites.sortTitle"),
    difficulty: t("favorites.sortDifficulty"),
  };

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-black">
            {t("my.favorites")} · {t("library.count", { count: songs.length })}
          </h2>
          <p className="mt-1 text-sm font-semibold text-ink/65">{t("my.saved")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {songs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setManaging((prev) => !prev);
                setSelectedIds([]);
              }}
              className={
                managing
                  ? "inline-flex items-center rounded-full bg-ink px-3.5 py-1.5 text-xs font-black text-white transition hover:brightness-110"
                  : PILL_BUTTON
              }
            >
              {managing ? t("favorites.done") : t("favorites.manage")}
            </button>
          )}
          <button type="button" onClick={() => setBackupOpen(true)} className={PILL_BUTTON}>
            {t("favorites.backup")}
          </button>
        </div>
      </div>

      {/* 歌单分组胶囊栏 */}
      {(songs.length > 0 || collections.length > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={activeCollectionId === null}
            onClick={() => {
              setActiveCollectionId(null);
              setSelectedIds([]);
              setRenamingList(false);
              setListError(null);
            }}
            className="rounded-full bg-white/65 px-3 py-1.5 text-xs font-black text-ink/75 ring-1 ring-white transition hover:bg-white aria-pressed:bg-ink aria-pressed:text-white aria-pressed:ring-ink"
          >
            {t("common.all")} ({songs.length})
          </button>
          {collections.map((collection) => {
            const count = collection.songIds.filter((id) => songMap.has(id)).length;
            const active = activeCollectionId === collection.id;
            return (
              <button
                key={collection.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setActiveCollectionId(collection.id);
                  setSelectedIds([]);
                  setRenamingList(false);
                  setListError(null);
                }}
                className="rounded-full bg-white/65 px-3 py-1.5 text-xs font-black text-ink/75 ring-1 ring-white transition hover:bg-white aria-pressed:bg-ink aria-pressed:text-white aria-pressed:ring-ink"
              >
                {collection.name} ({count})
              </button>
            );
          })}
          {creatingList ? (
            <form onSubmit={handleCreateList} className="inline-flex items-center gap-1.5">
              <input
                type="text"
                maxLength={24}
                value={newListName}
                onChange={(event) => {
                  setNewListName(event.target.value);
                  setListError(null);
                }}
                placeholder={t("favorites.newListPlaceholder")}
                className="w-36 rounded-full bg-white px-3 py-1 text-xs font-bold text-ink ring-1 ring-peach outline-none"
              />
              <button
                type="submit"
                className="rounded-full bg-peach px-3 py-1 text-xs font-black text-white"
              >
                {t("common.create")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatingList(false);
                  setNewListName("");
                  setListError(null);
                }}
                className="text-xs font-bold text-ink/55 hover:text-ink"
              >
                {t("common.cancel")}
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCreatingList(true);
                setListError(null);
              }}
              className="rounded-full border border-dashed border-ink/25 px-3 py-1.5 text-xs font-bold text-ink/60 transition hover:border-ink/50 hover:bg-white/60 hover:text-ink"
            >
              {t("favorites.newList")}
            </button>
          )}
        </div>
      )}

      {/* 当前歌单操作（重命名 / 删除） */}
      {activeCollection !== null && (
        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-bold text-ink/60">
          {renamingList ? (
            <form onSubmit={handleRenameList} className="inline-flex items-center gap-1.5">
              <input
                type="text"
                maxLength={24}
                value={renameValue}
                onChange={(event) => {
                  setRenameValue(event.target.value);
                  setListError(null);
                }}
                className="w-40 rounded-full bg-white px-3 py-1 text-xs font-bold text-ink ring-1 ring-peach outline-none"
              />
              <button
                type="submit"
                className="rounded-full bg-peach px-3 py-1 text-xs font-black text-white"
              >
                {t("common.save")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRenamingList(false);
                  setListError(null);
                }}
                className="text-ink/55 hover:text-ink"
              >
                {t("common.cancel")}
              </button>
            </form>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setRenameValue(activeCollection.name);
                  setRenamingList(true);
                  setListError(null);
                }}
                className="underline decoration-ink/25 underline-offset-4 hover:text-ink"
              >
                {t("favorites.renameList")}
              </button>
              <button
                type="button"
                onClick={handleDeleteList}
                className="text-[#b83e63] underline decoration-[#b83e63]/30 underline-offset-4 hover:text-[#96294b]"
              >
                {t("favorites.deleteList")}
              </button>
            </>
          )}
        </div>
      )}

      {listError !== null && <p className="mt-2 text-xs font-bold text-[#c0446b]">{listError}</p>}

      {/* 搜索与排序工具条 */}
      {songs.length > 0 && (
        <div className="mt-4 mb-4 flex flex-wrap items-center gap-2">
          <div className="flex min-w-44 flex-1 items-center rounded-full bg-white/80 px-3.5 py-1.5 ring-1 ring-white focus-within:bg-white focus-within:ring-peach">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="size-4 shrink-0 text-ink/50"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("favorites.searchPlaceholder")}
              aria-label={t("favorites.searchPlaceholder")}
              className="min-w-0 flex-1 bg-transparent px-2 py-0.5 text-sm font-bold text-ink placeholder:text-ink/45 focus-visible:outline-none!"
            />
          </div>
          <Select value={sort} onValueChange={(value) => setSort(value as FavoriteSort)}>
            <SelectTrigger
              aria-label={t("favorites.sortLabel")}
              className="bg-white/80 text-xs font-bold ring-1 ring-white hover:bg-white"
            >
              <SelectValue>{SORT_LABELS[sort]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="saved">{SORT_LABELS.saved}</SelectItem>
              <SelectItem value="title">{SORT_LABELS.title}</SelectItem>
              <SelectItem value="difficulty">{SORT_LABELS.difficulty}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {/* 批量管理操作栏 */}
      {managing && visibleSongs.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/80 px-4 py-2.5 text-xs font-bold ring-1 ring-white">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (effectiveSelected.length === visibleSongs.length) {
                  setSelectedIds([]);
                } else {
                  setSelectedIds(visibleSongs.map((s) => s.id));
                }
              }}
              className="font-black text-ink/75 underline decoration-ink/25 underline-offset-4 hover:text-ink"
            >
              {effectiveSelected.length === visibleSongs.length
                ? t("favorites.unselectAll")
                : t("favorites.selectAll")}
            </button>
            <span className="text-ink/55">
              {t("favorites.selectedCount", { count: effectiveSelected.length })}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {collections.length > 0 && (
              <Select
                value=""
                onValueChange={(targetId) => {
                  if (targetId && effectiveSelected.length > 0) {
                    addSongsToCollection(targetId, effectiveSelected);
                    setSelectedIds([]);
                  }
                }}
              >
                <SelectTrigger
                  disabled={effectiveSelected.length === 0}
                  aria-label={t("favorites.addToList")}
                  className="h-8 bg-cream text-xs font-black text-ink disabled:opacity-45"
                >
                  <SelectValue placeholder={t("favorites.addToList")} />
                </SelectTrigger>
                <SelectContent>
                  {collections.map((collection) => (
                    <SelectItem key={collection.id} value={collection.id}>
                      {collection.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {activeCollection !== null ? (
              <button
                type="button"
                disabled={effectiveSelected.length === 0}
                onClick={() => {
                  removeSongsFromCollection(activeCollection.id, effectiveSelected);
                  setSelectedIds([]);
                }}
                className="rounded-full bg-[#ffe8ef] px-3 py-1.5 font-black text-[#b83e63] transition hover:bg-[#ffd6e3] disabled:opacity-45"
              >
                {t("favorites.removeFromList")}
              </button>
            ) : (
              <button
                type="button"
                disabled={effectiveSelected.length === 0}
                onClick={() => {
                  removeFavorites(effectiveSelected);
                  setSelectedIds([]);
                }}
                className="rounded-full bg-[#ffe8ef] px-3 py-1.5 font-black text-[#b83e63] transition hover:bg-[#ffd6e3] disabled:opacity-45"
              >
                {t("favorites.batchUnfavorite")}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 列表内容 */}
      {songs.length === 0 ? (
        <div className="mt-4 rounded-3xl bg-white/60 px-5 py-6 text-center">
          <Image
            src="/yuno/heart.webp"
            alt=""
            width={112}
            height={112}
            unoptimized
            className="mx-auto mb-3"
          />
          <p className="font-bold text-ink/70">{t("my.empty")}</p>
          <Link
            className="mt-4 inline-block rounded-full bg-ink px-5 py-2 font-black text-white"
            href="/"
          >
            {t("my.browse")}
          </Link>
        </div>
      ) : visibleSongs.length === 0 ? (
        <div className="rounded-3xl bg-white/60 px-5 py-8 text-center text-sm font-bold text-ink/65">
          {query.trim() !== ""
            ? t("library.noMatches")
            : t("favorites.emptyList", { name: activeCollection?.name ?? "" })}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleSongs.map((song, index) => {
            const isSelected = selectedSet.has(song.id);
            const manageAction = managing ? (
              <div className="flex flex-col gap-2 border-t border-white/70 pt-3">
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink/80">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(song.id)}
                      className="size-4 accent-peach"
                    />
                    <span>{t("favorites.select")}</span>
                  </label>
                  <div className="flex items-center gap-2">
                    {sort === "saved" && index > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          activeCollection !== null
                            ? pinSongInCollection(activeCollection.id, song.id)
                            : pinFavoriteSong(song.id)
                        }
                        className="rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-black text-ink/75 transition hover:bg-white hover:text-ink"
                      >
                        {t("favorites.pin")}
                      </button>
                    )}
                    {activeCollection !== null && (
                      <button
                        type="button"
                        onClick={() => removeSongsFromCollection(activeCollection.id, [song.id])}
                        className="rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-black text-[#b83e63] transition hover:bg-white"
                      >
                        {t("favorites.removeOne")}
                      </button>
                    )}
                  </div>
                </div>
                {collections.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {collections.map((collection) => {
                      const inList = collection.songIds.includes(song.id);
                      return (
                        <button
                          key={collection.id}
                          type="button"
                          aria-pressed={inList}
                          onClick={() => toggleSongInCollection(collection.id, song.id)}
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition ${
                            inList
                              ? "bg-ink text-white"
                              : "bg-white/75 text-ink/60 hover:bg-white hover:text-ink"
                          }`}
                        >
                          {inList ? "✓ " : "+ "}
                          {collection.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : undefined;

            return (
              <div
                key={song.id}
                className={
                  managing && isSelected ? "rounded-[1.5rem] ring-2 ring-peach" : undefined
                }
              >
                <SongCard song={song} index={index} action={manageAction} />
              </div>
            );
          })}
        </div>
      )}

      {backupOpen && (
        <BackupDialog hasSongs={songs.length > 0} onClose={() => setBackupOpen(false)} />
      )}
    </section>
  );
}
