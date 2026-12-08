import { isHttpUrl, parseSheet, type Song } from "@/features/sheet/notation";

/** 玩家导入的谱面只保存在本机浏览器里，值为 Song[] 的 JSON，新导入的在前。 */
const IMPORTED_SONGS_STORAGE_KEY = "bugu-tunes:imported-songs";

const SONG_FIELDS = [
  "title",
  "subtitle",
  "author",
  "author_url",
  "tags",
  "difficulty",
  "bpm",
  "sheet",
];

const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** 可选字段写成 null、空字符串或空数组时，都当作没填。 */
function isOmitted(value: unknown) {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * 校验玩家粘贴的谱面 JSON，字段与 Song 一致但不含 id；不符合协议直接报错并指出字段。
 * title、sheet、bpm 必填；subtitle、author、tags、difficulty 可选，没填的字段不出现在结果里。
 */
export function parseSongJson(text: string): Omit<Song, "id"> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("不是合法的 JSON，请只粘贴 AI 给出的那段 JSON");
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error("需要一个 JSON 对象，一次导入一首");
  }

  const record = data as Record<string, unknown>;
  for (const field of Object.keys(record)) {
    if (!SONG_FIELDS.includes(field)) {
      throw new Error(`多出了字段「${field}」`);
    }
  }

  for (const field of ["title", "sheet"]) {
    const value = record[field];
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`字段「${field}」必填，需要是非空字符串`);
    }
  }
  if (!Number.isInteger(record.bpm) || (record.bpm as number) <= 0) {
    throw new Error("字段「bpm」必填，需要是正整数");
  }
  const sheet = record.sheet as string;
  try {
    if (parseSheet(sheet).notes.length === 0) {
      throw new Error("谱面里没有任何音");
    }
  } catch (error) {
    throw new Error(`字段「sheet」有误：${(error as Error).message}`);
  }

  const song: Omit<Song, "id"> = {
    title: record.title as string,
    bpm: record.bpm as number,
    sheet,
  };

  for (const field of ["subtitle", "author"] as const) {
    const value = record[field];
    if (isOmitted(value)) {
      continue;
    }
    if (typeof value !== "string") {
      throw new Error(`字段「${field}」需要是字符串`);
    }
    song[field] = value;
  }
  if (!isOmitted(record.author_url)) {
    const authorUrl = record.author_url;
    if (typeof authorUrl !== "string") {
      throw new Error("字段「author_url」需要是字符串");
    }
    const trimmedUrl = authorUrl.trim();
    if (!isHttpUrl(trimmedUrl)) {
      throw new Error("字段「author_url」需要是 http:// 或 https:// 开头的合法链接");
    }
    if (song.author === undefined) {
      throw new Error("填写「author_url」时需要同时填写「author」");
    }
    song.author_url = trimmedUrl;
  }
  if (!isOmitted(record.tags)) {
    if (
      !Array.isArray(record.tags) ||
      !record.tags.every((tag) => typeof tag === "string" && tag.trim() !== "")
    ) {
      throw new Error("字段「tags」需要是由非空字符串组成的数组");
    }
    song.tags = record.tags;
  }
  if (!isOmitted(record.difficulty)) {
    if (record.difficulty !== 1 && record.difficulty !== 2 && record.difficulty !== 3) {
      throw new Error("字段「difficulty」只能是 1、2、3");
    }
    song.difficulty = record.difficulty;
  }

  return song;
}

export function loadImportedSongs(): Song[] {
  return JSON.parse(localStorage.getItem(IMPORTED_SONGS_STORAGE_KEY) ?? "[]");
}

/** 校验通过后生成 id 并写入本机，返回导入的谱面。 */
export function importSong(text: string): Song {
  const id = Array.from(
    crypto.getRandomValues(new Uint8Array(8)),
    (byte) => ID_ALPHABET[byte % ID_ALPHABET.length],
  ).join("");
  const song: Song = { id, ...parseSongJson(text) };
  localStorage.setItem(IMPORTED_SONGS_STORAGE_KEY, JSON.stringify([song, ...loadImportedSongs()]));
  return song;
}

/** 从本机删除一份导入的谱面，返回删除后的列表。 */
export function deleteImportedSong(id: string): Song[] {
  const songs = loadImportedSongs().filter((song) => song.id !== id);
  localStorage.setItem(IMPORTED_SONGS_STORAGE_KEY, JSON.stringify(songs));
  return songs;
}
