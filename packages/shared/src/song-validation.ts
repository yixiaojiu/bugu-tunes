import { errorMessage, ValidationError } from "./language";
import {
  INSTRUMENTS,
  type InstrumentId,
  isHttpUrl,
  normalizeSheetToDigits,
  parseSheet,
  type Song,
} from "./notation";

export const SONG_FIELDS = [
  "instrument",
  "title",
  "subtitle",
  "author",
  "author_url",
  "notes",
  "tags",
  "blueprint_codes",
  "ensemble",
  "difficulty",
  "bpm",
  "sheet",
] as const;

const ALLOWED_SONG_FIELDS = new Set<string>(SONG_FIELDS);

const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export const MAX_ENSEMBLE_LINKS = 8;
export const MAX_OFFSET_BEATS = 64;

export function isEnsembleOffset(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isInteger(value * 2) && Math.abs(value) <= MAX_OFFSET_BEATS
  );
}

/** 可选字段写成 null、空字符串或空数组时，都当作没填。 */
function isOmitted(value: unknown) {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** 校验已解析的谱面字段对象（不含 id），供前端 JSON 导入、写谱编辑器与后端投稿接口共用。 */
export function validateSongRecord(record: Record<string, unknown>): Omit<Song, "id"> {
  for (const field of Object.keys(record)) {
    if (!ALLOWED_SONG_FIELDS.has(field)) {
      throw new ValidationError({
        "zh-CN": `多出了字段「${field}」`,
        "zh-TW": `多出了欄位「${field}」`,
        en: `Unknown field “${field}”.`,
        ja: `「${field}」は未対応の項目です。`,
      });
    }
  }

  for (const field of ["title", "sheet"]) {
    const value = record[field];
    if (typeof value !== "string" || value.trim() === "") {
      throw new ValidationError({
        "zh-CN": `字段「${field}」必填，需要是非空字符串`,
        "zh-TW": `欄位「${field}」必填，需要是非空字串`,
        en: `“${field}” is required and must be a nonempty string.`,
        ja: `「${field}」には空でない文字列を入力してください。`,
      });
    }
  }
  if (!Number.isInteger(record.bpm) || (record.bpm as number) <= 0) {
    throw new ValidationError({
      "zh-CN": "字段「bpm」必填，需要是正整数",
      "zh-TW": "欄位「bpm」必填，需要是正整數",
      en: "“bpm” must be a positive integer.",
      ja: "「bpm」には正の整数を入力してください。",
    });
  }
  let resolved: InstrumentId | undefined;
  if (!isOmitted(record.instrument)) {
    const instrument = record.instrument;
    if (
      typeof instrument !== "string" ||
      !INSTRUMENTS.includes(instrument.trim() as InstrumentId)
    ) {
      throw new ValidationError({
        "zh-CN": `字段「instrument」暂仅支持：${INSTRUMENTS.join("、")}`,
        "zh-TW": `欄位「instrument」暫僅支援：${INSTRUMENTS.join("、")}`,
        en: `Supported instruments for “instrument” · ${INSTRUMENTS.join("、")}`,
        ja: `「instrument」で使用できる楽器は ${INSTRUMENTS.join("、")} です。`,
      });
    }
    resolved = instrument.trim() as InstrumentId;
  }

  const rawSheet = (record.sheet as string).trim();
  try {
    if (parseSheet(rawSheet, resolved).notes.length === 0) {
      throw new ValidationError({
        "zh-CN": "谱面里没有任何音",
        "zh-TW": "譜面裡沒有任何音",
        en: "The score contains no notes.",
        ja: "楽譜に音符がありません。",
      });
    }
  } catch (error) {
    throw new ValidationError({
      "zh-CN": `字段「sheet」有误：${errorMessage(error as Error, "zh-CN")}`,
      "zh-TW": `欄位「sheet」有誤：${errorMessage(error as Error, "zh-TW")}`,
      en: `Invalid “sheet” field. ${errorMessage(error as Error, "en")}`,
      ja: `「sheet」の内容に誤りがあります。${errorMessage(error as Error, "ja")}`,
    });
  }
  const sheet = normalizeSheetToDigits(rawSheet);

  const song: Omit<Song, "id"> = {
    title: (record.title as string).trim(),
    bpm: record.bpm as number,
    sheet,
  };

  if (resolved) song.instrument = resolved;

  if (record.ensemble !== undefined) {
    const links = record.ensemble;
    if (resolved === "music_tiles" || !Array.isArray(links) || links.length > MAX_ENSEMBLE_LINKS) {
      throw new ValidationError({
        "zh-CN": `竖笛和吉他可关联最多 ${MAX_ENSEMBLE_LINKS} 份合奏谱面，请用数组填写 ensemble。`,
        "zh-TW": `直笛和吉他可關聯最多 ${MAX_ENSEMBLE_LINKS} 份合奏譜面，請用陣列填寫 ensemble。`,
        en: `Only recorder and guitar scores accept an ensemble array of up to ${MAX_ENSEMBLE_LINKS} scores.`,
        ja: `リコーダーとギターのみ、ensemble に最大${MAX_ENSEMBLE_LINKS}曲の配列を指定できます。`,
      });
    }
    const ids = new Set<string>();
    song.ensemble = links.map((link) => {
      if (
        !link ||
        typeof link !== "object" ||
        Object.keys(link).some((key) => key !== "song_id" && key !== "offset_beats") ||
        typeof link.song_id !== "string" ||
        !/^[a-z0-9]{8}$/.test(link.song_id) ||
        ids.has(link.song_id)
      ) {
        throw new ValidationError({
          "zh-CN": "每份合奏谱面请填写不重复的 8 位 song_id，仅可附加 offset_beats。",
          "zh-TW": "每份合奏譜面請填寫不重複的 8 位 song_id，僅可附加 offset_beats。",
          en: "Each ensemble link needs a unique 8-character song_id and may include offset_beats only.",
          ja: "合奏には重複しない8文字の song_id と、任意の offset_beats のみを指定してください。",
        });
      }
      ids.add(link.song_id);
      if (link.offset_beats !== undefined && !isEnsembleOffset(link.offset_beats)) {
        throw new ValidationError({
          "zh-CN": `合奏最多可提前或延后 ${MAX_OFFSET_BEATS} 拍，请按半拍调整。`,
          "zh-TW": `合奏最多可提前或延後 ${MAX_OFFSET_BEATS} 拍，請按半拍調整。`,
          en: `Use half-beat increments up to ${MAX_OFFSET_BEATS} beats early or late.`,
          ja: `合奏の開始位置は前後${MAX_OFFSET_BEATS}拍以内で、半拍ずつ調整してください。`,
        });
      }
      return link.offset_beats
        ? { song_id: link.song_id, offset_beats: link.offset_beats }
        : { song_id: link.song_id };
    });
  }

  if (record.blueprint_codes !== undefined) {
    const codes = record.blueprint_codes;
    if (
      resolved !== "music_tiles" ||
      !Array.isArray(codes) ||
      !codes.every((code) => typeof code === "string" && code.trim() && !/\s/.test(code.trim()))
    ) {
      throw new ValidationError({
        "zh-CN": "blueprint_codes 仅用于音乐地砖，请传入字符串数组，每项一个不含空格的蓝图码。",
        "zh-TW": "blueprint_codes 僅用於音樂地磚，請傳入字串陣列，每項一個不含空格的藍圖碼。",
        en: "For music tiles only, use an array of non-empty blueprint codes without spaces.",
        ja: "音楽タイルの blueprint_codes は空白を含まないコードの配列にしてください。",
      });
    }
    if (codes.length) song.blueprint_codes = codes.map((code: string) => code.trim());
  }

  for (const field of ["subtitle", "author", "notes"] as const) {
    const value = record[field];
    if (isOmitted(value)) {
      continue;
    }
    if (typeof value !== "string") {
      throw new ValidationError({
        "zh-CN": `字段「${field}」需要是字符串`,
        "zh-TW": `欄位「${field}」需要是字串`,
        en: `“${field}” must be a string.`,
        ja: `「${field}」は文字列で入力してください。`,
      });
    }
    song[field] = value.trim();
  }
  if (!isOmitted(record.author_url)) {
    const authorUrl = record.author_url;
    if (typeof authorUrl !== "string") {
      throw new ValidationError({
        "zh-CN": "字段「author_url」需要是字符串",
        "zh-TW": "欄位「author_url」需要是字串",
        en: "“author_url” must be a string.",
        ja: "「author_url」は文字列で入力してください。",
      });
    }
    const trimmedUrl = authorUrl.trim();
    if (!isHttpUrl(trimmedUrl)) {
      throw new ValidationError({
        "zh-CN": "字段「author_url」需要是 http:// 或 https:// 开头的合法链接",
        "zh-TW": "欄位「author_url」需要是 http:// 或 https:// 開頭的合法連結",
        en: "Enter a valid http:// or https:// link for “author_url”.",
        ja: "「author_url」は http:// または https:// で始まる有効なURLを指定してください。",
      });
    }
    if (song.author === undefined) {
      throw new ValidationError({
        "zh-CN": "填写「author_url」时需要同时填写「author」",
        "zh-TW": "填寫「author_url」時需要同時填寫「author」",
        en: "Include “author” when specifying “author_url”.",
        ja: "「author_url」を指定する場合は「author」も入力してください。",
      });
    }
    song.author_url = trimmedUrl;
  }
  if (!isOmitted(record.tags)) {
    if (
      !Array.isArray(record.tags) ||
      !record.tags.every((tag) => typeof tag === "string" && tag.trim() !== "")
    ) {
      throw new ValidationError({
        "zh-CN": "字段「tags」需要是由非空字符串组成的数组",
        "zh-TW": "欄位「tags」需要是由非空字串組成的陣列",
        en: "“tags” must be an array of nonempty strings.",
        ja: "「tags」は空でない文字列の配列にしてください。",
      });
    }
    song.tags = record.tags.map((tag) => tag.trim());
  }
  if (!isOmitted(record.difficulty)) {
    if (record.difficulty !== 1 && record.difficulty !== 2 && record.difficulty !== 3) {
      throw new ValidationError({
        "zh-CN": "字段「difficulty」只能是 1、2、3",
        "zh-TW": "欄位「difficulty」只能是 1、2、3",
        en: "“difficulty” must be 1, 2 or 3.",
        ja: "「difficulty」は1、2、3のいずれかにしてください。",
      });
    }
    song.difficulty = record.difficulty;
  }

  return song;
}

/**
 * 校验玩家粘贴的谱面 JSON，字段与 Song 一致但不含 id；不符合协议直接报错并指出字段。
 * title、sheet、bpm 必填；subtitle、author、author_url、tags、difficulty 可选，没填的字段不出现在结果里。
 */
export function parseSongJson(text: string): Omit<Song, "id"> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ValidationError({
      "zh-CN": "不是合法的 JSON，请只粘贴 AI 给出的那段 JSON",
      "zh-TW": "不是合法的 JSON，請只貼上 AI 給出的那段 JSON",
      en: "Invalid JSON. Paste only the JSON provided by the AI.",
      ja: "JSONの形式が正しくありません。AIが返したJSONだけを貼り付けてください。",
    });
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new ValidationError({
      "zh-CN": "需要一个 JSON 对象，一次导入一首",
      "zh-TW": "需要一個 JSON 物件，一次匯入一首",
      en: "Import one song at a time as a single JSON object.",
      ja: "1曲ずつ、JSONオブジェクトを1つだけ貼り付けてください。",
    });
  }
  return validateSongRecord(data as Record<string, unknown>);
}

/** 生成 8 位小写字母与数字组成的随机谱面 ID，避开已有集合。 */
export function generateSongId(existingIds: ReadonlySet<string> = new Set()): string {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const id = Array.from(
      crypto.getRandomValues(new Uint8Array(8)),
      (byte) => ID_ALPHABET[byte % ID_ALPHABET.length],
    ).join("");
    if (!existingIds.has(id)) {
      return id;
    }
  }
  throw new ValidationError({
    "zh-CN": "生成谱面 ID 失败，请重试",
    "zh-TW": "生成譜面 ID 失敗，請重試",
    en: "Could not generate a score ID. Please try again.",
    ja: "楽譜IDを生成できませんでした。もう一度お試しください。",
  });
}
