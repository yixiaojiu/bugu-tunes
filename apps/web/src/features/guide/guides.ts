import type { TFunction } from "i18next";
import { DEFAULT_INSTRUMENT, type InstrumentId } from "@/features/sheet/notation";

export { DEFAULT_INSTRUMENT, type InstrumentId };

export interface GuideTipExample {
  label: string;
  keys: string[];
  note: string;
}

export interface GuideTip {
  id: string;
  title: string;
  tag: string;
  summary: string;
  points: string[];
  example?: GuideTipExample;
}

export interface InstrumentGuide {
  id: InstrumentId;
  name: string;
  title: string;
  subtitle: string;
  intro: string;
  tips: GuideTip[];
}

/**
 * 各乐器的弹奏指南数据，按 instrument 查询参数索引。
 * 未来游戏上线新乐器时，在此新增条目即可扩展 /guide?instrument=<id>。
 */
export function instrumentGuides(t: TFunction): Record<InstrumentId, InstrumentGuide> {
  return {
    music_tiles: {
      id: "music_tiles",
      name: t("music_tiles.name"),
      title: t("music_tiles.name"),
      subtitle: t("music_tiles.map"),
      intro: t("music_tiles.intro"),
      tips: [
        {
          id: "tile-path",
          title: t("music_tiles.score"),
          tag: t("music_tiles.name"),
          summary: t("music_tiles.notation"),
          points: [t("music_tiles.seam"), t("music_tiles.hint")],
        },
      ],
    },
    recorder: {
      id: "recorder",
      name: t("recorder.name"),
      title: t("recorder.title"),
      subtitle: t("recorder.subtitle"),
      intro: t("recorder.intro"),
      tips: [
        {
          id: "hand-layout",
          title: t("recorder.hands"),
          tag: t("recorder.basics"),
          summary: t("recorder.handTips"),
          points: [t("recorder.desktop"), t("recorder.mobile")],
          example: {
            label: t("recorder.layout"),
            keys: ["A", "S", "D", "F", "·", "J", "K", "L"],
            note: t("recorder.handNote"),
          },
        },
        {
          id: "key-switching",
          title: t("recorder.legato"),
          tag: t("recorder.advanced"),
          summary: t("recorder.switching"),
          points: [t("recorder.connect"), t("recorder.alternate")],
          example: {
            label: t("recorder.example"),
            keys: [t("recorder.hold"), "→", t("recorder.tap"), "→", t("recorder.release")],
            note: t("recorder.note"),
          },
        },
        {
          id: "sustain-staccato",
          title: t("recorder.sustain"),
          tag: t("recorder.timing"),
          summary: t("recorder.duration"),
          points: [t("recorder.rest"), t("recorder.repeats")],
          example: {
            label: t("recorder.exampleHold"),
            keys: ["A", "A", "J", "—"],
            note: t("recorder.separate"),
          },
        },
        {
          id: "practice-flow",
          title: t("recorder.slow"),
          tag: t("recorder.practice"),
          summary: t("recorder.slowHint"),
          points: [t("recorder.loop"), t("recorder.tempo")],
        },
      ],
    },
    guitar: {
      id: "guitar",
      name: t("guitar.name"),
      title: t("guitar.title"),
      subtitle: t("guitar.subtitle"),
      intro: t("guitar.intro"),
      tips: [
        {
          id: "guitar-chords",
          title: t("guitar.chords"),
          tag: t("guitar.basics"),
          summary: t("guitar.chordTips"),
          points: [t("guitar.desktop"), t("guitar.mobile")],
          example: {
            label: t("guitar.layout"),
            keys: ["C", "Dm", "Em", "F", "·", "G", "Am", "G7"],
            note: t("guitar.chordNote"),
          },
        },
        {
          id: "guitar-strum",
          title: t("guitar.strum"),
          tag: t("guitar.timing"),
          summary: t("guitar.strumTips"),
          points: [t("guitar.tapOnly"), t("guitar.cutOff")],
          example: {
            label: t("guitar.exampleStrum"),
            keys: ["C", "—", "G", "—", "Am", "—", "F", "—"],
            note: t("guitar.strumNote"),
          },
        },
        {
          id: "guitar-practice",
          title: t("recorder.slow"),
          tag: t("recorder.practice"),
          summary: t("recorder.slowHint"),
          points: [t("recorder.loop"), t("recorder.tempo")],
        },
      ],
    },
  };
}

/** 记住最近访问的谱面路径，方便从弹奏指南一键返回正在练习的曲目，且不污染指南 URL。 */
export const LAST_SONG_URL_STORAGE_KEY = "bugu-tunes:last-song-url";

/** 按查询参数查找对应乐器指南；未传参数时默认返回当前主乐器（竖笛）。 */
export function getInstrumentGuide(
  instrument: string | null,
  guides: Record<InstrumentId, InstrumentGuide>,
): InstrumentGuide | undefined {
  if (instrument === null || instrument.trim() === "") {
    return guides[DEFAULT_INSTRUMENT];
  }
  return guides[instrument as InstrumentId];
}
