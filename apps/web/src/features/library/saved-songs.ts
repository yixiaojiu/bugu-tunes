import type { PublishedSong, Song } from "@/features/sheet/notation";
import type { SongSource } from "@/songs/song-list";

export type SongSummary = Pick<
  Song,
  "id" | "title" | "subtitle" | "author" | "instrument" | "difficulty" | "tags" | "bpm"
> & { tileCount?: number; owner_username?: string; source?: SongSource };

export type PublishedSongSummary = SongSummary &
  Pick<PublishedSong, "published_at" | "updated_at" | "ensemble"> & { hasBlueprint?: boolean };

export interface FavoriteCollection {
  id: string;
  name: string;
  songIds: string[];
}

export interface FavoritesBackup {
  version: 1;
  exportedAt: string;
  favorites: SongSummary[];
  collections: FavoriteCollection[];
}

export function songSummary(
  song: PublishedSong & { owner_username?: string; source?: SongSource },
): PublishedSongSummary {
  return {
    ...cardSummary(song),
    published_at: song.published_at,
    updated_at: song.updated_at,
    ensemble: song.ensemble,
    hasBlueprint: Boolean(song.blueprint_codes?.length),
  };
}

// 收藏和最近练习只存卡片字段，打开谱面时仍按 id 查找。
function cardSummary(song: SongSummary): SongSummary {
  const { id, title, subtitle, author, instrument, difficulty, tags, bpm, owner_username, source } =
    song;
  const tileCount =
    instrument === "music_tiles" && "sheet" in song
      ? (song.sheet as string).match(/[1-7ASDFJKL]/gi)?.length
      : song.tileCount;
  return {
    id,
    title,
    subtitle,
    author,
    instrument,
    difficulty,
    tags,
    bpm,
    owner_username,
    source,
    tileCount,
  };
}

const FAVORITES_KEY = "bugu-tunes:favorites";
const COLLECTIONS_KEY = "bugu-tunes:favorite-collections";
const RECENT_KEY = "bugu-tunes:recent-songs";
const MAX_COLLECTION_NAME_LENGTH = 24;

// 同一批数据共享一次解析，数据不变时为 useSyncExternalStore 返回同一份快照。
let favoritesJson = "[]";
let favorites: SongSummary[] = [];

let collectionsJson = "[]";
let collections: FavoriteCollection[] = [];

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function readFavorites(): SongSummary[] {
  const json = localStorage.getItem(FAVORITES_KEY) ?? "[]";
  if (json !== favoritesJson) {
    const parsed = safeParseJson<unknown>(json, []);
    favorites = Array.isArray(parsed) ? (parsed as SongSummary[]) : [];
    favoritesJson = json;
  }
  return favorites;
}

export function subscribeFavorites(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(FAVORITES_KEY, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(FAVORITES_KEY, onChange);
  };
}

function writeFavorites(songs: SongSummary[]) {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(songs));
  window.dispatchEvent(new Event(FAVORITES_KEY));
}

export function readFavoriteCollections(): FavoriteCollection[] {
  const json = localStorage.getItem(COLLECTIONS_KEY) ?? "[]";
  if (json !== collectionsJson) {
    const parsed = safeParseJson<unknown>(json, []);
    collections = Array.isArray(parsed)
      ? parsed.filter(
          (item): item is FavoriteCollection =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as FavoriteCollection).id === "string" &&
            typeof (item as FavoriteCollection).name === "string" &&
            Array.isArray((item as FavoriteCollection).songIds),
        )
      : [];
    collectionsJson = json;
  }
  return collections;
}

export function subscribeFavoriteCollections(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(COLLECTIONS_KEY, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLLECTIONS_KEY, onChange);
  };
}

function writeFavoriteCollections(next: FavoriteCollection[]) {
  localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(COLLECTIONS_KEY));
}

function pruneSongIdsFromCollections(removedIds: Set<string>) {
  if (removedIds.size === 0) return;
  const current = readFavoriteCollections();
  let changed = false;
  const next = current.map((collection) => {
    const filtered = collection.songIds.filter((id) => !removedIds.has(id));
    if (filtered.length !== collection.songIds.length) {
      changed = true;
      return { ...collection, songIds: filtered };
    }
    return collection;
  });
  if (changed) {
    writeFavoriteCollections(next);
  }
}

function normalizeCollectionName(raw: string): string | null {
  const trimmed = raw.trim().slice(0, MAX_COLLECTION_NAME_LENGTH);
  return trimmed === "" ? null : trimmed;
}

function generateCollectionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

export function toggleFavorite(song: SongSummary) {
  const saved = readFavorites();
  const others = saved.filter((item) => item.id !== song.id);
  if (others.length === saved.length) {
    writeFavorites([cardSummary(song), ...saved]);
  } else {
    writeFavorites(others);
    pruneSongIdsFromCollections(new Set([song.id]));
  }
}

export function removeFavorites(songIds: string[]) {
  const toRemove = new Set(songIds);
  if (toRemove.size === 0) return;
  const saved = readFavorites();
  const remaining = saved.filter((item) => !toRemove.has(item.id));
  if (remaining.length !== saved.length) {
    writeFavorites(remaining);
  }
  pruneSongIdsFromCollections(toRemove);
}

export function pinFavoriteSong(songId: string) {
  const saved = readFavorites();
  const index = saved.findIndex((item) => item.id === songId);
  if (index <= 0) return;
  writeFavorites([saved[index], ...saved.slice(0, index), ...saved.slice(index + 1)]);
}

export function createFavoriteCollection(name: string): FavoriteCollection | null {
  const normalized = normalizeCollectionName(name);
  if (normalized === null) return null;
  const current = readFavoriteCollections();
  if (current.some((item) => item.name.toLowerCase() === normalized.toLowerCase())) {
    return null;
  }
  const created: FavoriteCollection = {
    id: generateCollectionId(),
    name: normalized,
    songIds: [],
  };
  writeFavoriteCollections([...current, created]);
  return created;
}

export function renameFavoriteCollection(collectionId: string, name: string): boolean {
  const normalized = normalizeCollectionName(name);
  if (normalized === null) return false;
  const current = readFavoriteCollections();
  if (
    current.some(
      (item) => item.id !== collectionId && item.name.toLowerCase() === normalized.toLowerCase(),
    )
  ) {
    return false;
  }
  let updated = false;
  const next = current.map((item) => {
    if (item.id !== collectionId) return item;
    updated = true;
    return { ...item, name: normalized };
  });
  if (updated) {
    writeFavoriteCollections(next);
  }
  return updated;
}

export function deleteFavoriteCollection(collectionId: string) {
  const current = readFavoriteCollections();
  const next = current.filter((item) => item.id !== collectionId);
  if (next.length !== current.length) {
    writeFavoriteCollections(next);
  }
}

export function toggleSongInCollection(collectionId: string, songId: string) {
  const favoritesSet = new Set(readFavorites().map((item) => item.id));
  if (!favoritesSet.has(songId)) return;
  const current = readFavoriteCollections();
  let changed = false;
  const next = current.map((collection) => {
    if (collection.id !== collectionId) return collection;
    changed = true;
    const exists = collection.songIds.includes(songId);
    return {
      ...collection,
      songIds: exists
        ? collection.songIds.filter((id) => id !== songId)
        : [songId, ...collection.songIds],
    };
  });
  if (changed) {
    writeFavoriteCollections(next);
  }
}

export function addSongsToCollection(collectionId: string, songIds: string[]) {
  if (songIds.length === 0) return;
  const favoritesSet = new Set(readFavorites().map((item) => item.id));
  const validIds = songIds.filter((id) => favoritesSet.has(id));
  if (validIds.length === 0) return;
  const current = readFavoriteCollections();
  let changed = false;
  const next = current.map((collection) => {
    if (collection.id !== collectionId) return collection;
    const existing = new Set(collection.songIds);
    const additions = validIds.filter((id) => !existing.has(id));
    if (additions.length === 0) return collection;
    changed = true;
    return { ...collection, songIds: [...additions, ...collection.songIds] };
  });
  if (changed) {
    writeFavoriteCollections(next);
  }
}

export function removeSongsFromCollection(collectionId: string, songIds: string[]) {
  const toRemove = new Set(songIds);
  if (toRemove.size === 0) return;
  const current = readFavoriteCollections();
  let changed = false;
  const next = current.map((collection) => {
    if (collection.id !== collectionId) return collection;
    const remaining = collection.songIds.filter((id) => !toRemove.has(id));
    if (remaining.length === collection.songIds.length) return collection;
    changed = true;
    return { ...collection, songIds: remaining };
  });
  if (changed) {
    writeFavoriteCollections(next);
  }
}

export function pinSongInCollection(collectionId: string, songId: string) {
  const current = readFavoriteCollections();
  let changed = false;
  const next = current.map((collection) => {
    if (collection.id !== collectionId) return collection;
    const index = collection.songIds.indexOf(songId);
    if (index <= 0) return collection;
    changed = true;
    return {
      ...collection,
      songIds: [
        songId,
        ...collection.songIds.slice(0, index),
        ...collection.songIds.slice(index + 1),
      ],
    };
  });
  if (changed) {
    writeFavoriteCollections(next);
  }
}

function isValidSongSummary(raw: unknown): raw is SongSummary {
  if (typeof raw !== "object" || raw === null) return false;
  const item = raw as Partial<SongSummary>;
  return (
    typeof item.id === "string" &&
    item.id.trim() !== "" &&
    typeof item.title === "string" &&
    item.title.trim() !== "" &&
    typeof item.bpm === "number" &&
    Number.isFinite(item.bpm)
  );
}

/** 导出本地收藏与自定义歌单为 JSON 备份文本。 */
export function exportFavoritesBackup(): string {
  const backup: FavoritesBackup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    favorites: readFavorites(),
    collections: readFavoriteCollections(),
  };
  return JSON.stringify(backup, null, 2);
}

/** 增量合并导入的收藏备份，保留已有收藏与歌单不覆盖。 */
export function importFavoritesBackup(raw: string): {
  addedSongs: number;
  addedCollections: number;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("INVALID_BACKUP");
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("INVALID_BACKUP");
  }
  const data = parsed as Partial<FavoritesBackup>;
  if (!Array.isArray(data.favorites)) {
    throw new Error("INVALID_BACKUP");
  }

  const existingFavorites = readFavorites();
  const existingIds = new Set(existingFavorites.map((item) => item.id));
  const additions: SongSummary[] = [];
  for (const item of data.favorites) {
    if (isValidSongSummary(item) && !existingIds.has(item.id)) {
      existingIds.add(item.id);
      additions.push(cardSummary(item));
    }
  }
  if (additions.length > 0) {
    writeFavorites([...additions, ...existingFavorites]);
  }

  const validSongIds = existingIds;
  const existingCollections = readFavoriteCollections();
  const nextCollections = existingCollections.map((item) => ({
    ...item,
    songIds: [...item.songIds],
  }));
  let addedCollections = 0;
  let collectionsChanged = false;

  if (Array.isArray(data.collections)) {
    for (const rawCollection of data.collections) {
      if (
        typeof rawCollection !== "object" ||
        rawCollection === null ||
        typeof rawCollection.name !== "string" ||
        !Array.isArray(rawCollection.songIds)
      ) {
        continue;
      }
      const normalizedName = normalizeCollectionName(rawCollection.name);
      if (normalizedName === null) continue;
      const incomingSongIds = Array.from(
        new Set(
          rawCollection.songIds.filter(
            (id): id is string => typeof id === "string" && validSongIds.has(id),
          ),
        ),
      );
      const match = nextCollections.find(
        (item) => item.name.toLowerCase() === normalizedName.toLowerCase(),
      );
      if (match) {
        const merged = Array.from(new Set([...match.songIds, ...incomingSongIds]));
        if (merged.length !== match.songIds.length) {
          match.songIds = merged;
          collectionsChanged = true;
        }
      } else {
        nextCollections.push({
          id: generateCollectionId(),
          name: normalizedName,
          songIds: incomingSongIds,
        });
        addedCollections += 1;
        collectionsChanged = true;
      }
    }
  }

  if (collectionsChanged) {
    writeFavoriteCollections(nextCollections);
  }

  return { addedSongs: additions.length, addedCollections };
}

export function readRecentSongs(): SongSummary[] {
  const parsed = safeParseJson<unknown>(localStorage.getItem(RECENT_KEY) ?? "[]", []);
  return Array.isArray(parsed) ? (parsed as SongSummary[]) : [];
}

export function recordRecentSong(song: SongSummary) {
  const summary = cardSummary(song);
  const others = readRecentSongs().filter((item) => item.id !== song.id);
  localStorage.setItem(RECENT_KEY, JSON.stringify([summary, ...others.slice(0, 5)]));

  const saved = readFavorites();
  const index = saved.findIndex((item) => item.id === song.id);
  if (index !== -1 && JSON.stringify(saved[index]) !== JSON.stringify(summary)) {
    writeFavorites(saved.with(index, summary));
  }
}

export function removeSavedSong(id: string) {
  const saved = readFavorites();
  if (saved.some((item) => item.id === id)) {
    writeFavorites(saved.filter((item) => item.id !== id));
  }
  pruneSongIdsFromCollections(new Set([id]));
  const recent = readRecentSongs().filter((item) => item.id !== id);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
}
