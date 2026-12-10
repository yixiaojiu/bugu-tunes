import type { OwnerCredential } from "@bugu-tunes/shared";

const OWNER_CREDENTIALS_STORAGE_KEY = "bugu-tunes:community-tokens";

export interface StoredSubmissionCredential extends OwnerCredential {
  title: string;
  saved_at: string;
}

export function loadOwnerCredentials(): StoredSubmissionCredential[] {
  try {
    const raw = localStorage.getItem(OWNER_CREDENTIALS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is StoredSubmissionCredential =>
        typeof item === "object" &&
        item !== null &&
        typeof item.song_id === "string" &&
        typeof item.edit_token === "string" &&
        typeof item.title === "string",
    );
  } catch {
    return [];
  }
}

export function findOwnerCredential(songId: string): StoredSubmissionCredential | undefined {
  return loadOwnerCredentials().find((item) => item.song_id === songId);
}

export function saveOwnerCredential(
  credential: Omit<StoredSubmissionCredential, "saved_at"> & { saved_at?: string },
): StoredSubmissionCredential[] {
  const current = loadOwnerCredentials().filter((item) => item.song_id !== credential.song_id);
  const next: StoredSubmissionCredential = {
    song_id: credential.song_id,
    edit_token: credential.edit_token,
    title: credential.title,
    saved_at: credential.saved_at ?? new Date().toISOString(),
  };
  const updated = [next, ...current];
  localStorage.setItem(OWNER_CREDENTIALS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export function removeOwnerCredential(songId: string): StoredSubmissionCredential[] {
  const updated = loadOwnerCredentials().filter((item) => item.song_id !== songId);
  localStorage.setItem(OWNER_CREDENTIALS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

/** 将谱面 ID 与编辑口令打包为便于复制备份的一行文本。 */
export function formatRecoveryText(songId: string, editToken: string): string {
  return `${songId}:${editToken}`;
}

/** 解析玩家粘贴的「谱面ID:编辑口令」备份字符串。 */
export function parseRecoveryText(input: string): OwnerCredential | null {
  const trimmed = input.trim();
  const colonIndex = trimmed.indexOf(":");
  if (colonIndex <= 0) {
    return null;
  }
  const songId = trimmed.slice(0, colonIndex).trim();
  const editToken = trimmed.slice(colonIndex + 1).trim();
  if (!/^[a-z0-9]{8}$/.test(songId) || editToken.length < 8) {
    return null;
  }
  return { song_id: songId, edit_token: editToken };
}
