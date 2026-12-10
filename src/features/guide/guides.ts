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
export const INSTRUMENT_GUIDES: Record<InstrumentId, InstrumentGuide> = {
  recorder: {
    id: "recorder",
    name: "竖笛",
    title: "竖笛弹奏小技巧",
    subtitle: "星布谷地 7 音竖笛 · 指法、切键与练习建议",
    intro:
      "游戏里的竖笛只有 7 个音，上手很快，但想把旋律吹得连贯、不卡顿，掌握指法分工、切键和延音控制会轻松很多。",
    tips: [
      {
        id: "hand-layout",
        title: "左右手分区指法",
        tag: "基础",
        summary: "把 7 个音分成左右两组固定放好手指，尽量减少单指来回找键。",
        points: [
          "PC 版建议左手四指固定轻放在 A S D F（1–4），右手三指放在 J K L（5–7），看谱时靠肌肉记忆直接落指。",
          "手机版建议左右手分工：左手负责 1 2 3 4，右手负责 5 6 7，遇到 1 跳 5、2 跳 6 这类大跨度音程会稳很多。",
        ],
        example: {
          label: "双手键位",
          keys: ["A", "S", "D", "F", "·", "J", "K", "L"],
          note: "左手 4 键 + 右手 3 键，刚好各司其职",
        },
      },
      {
        id: "key-switching",
        title: "切键（单音无缝切换）",
        tag: "进阶",
        summary: "游戏里的竖笛一次只发最后按下的那个音，可以放心提前落指无缝换音。",
        points: [
          "按住前一个键不松时直接按下一个键，声音会立刻切到新音，不会两音混在一起；接着再松开前一个键也不会打断当前音，旋律听起来非常连贯。",
          "如果按住 1 不松、再按下 2 后松开 2，声音会自动切回 1——遇到两个音快速来回交替（如 [AS] [AS]）时，可以按住底音不松，只反复点按另一个键来轻松连吹。",
        ],
        example: {
          label: "按住切音",
          keys: ["A（按住）", "→", "点按 S", "→", "松开 S 回 A"],
          note: "单音后按优先，快速交替音不用两只手指反复抬落",
        },
      },
      {
        id: "sustain-staccato",
        title: "长按延音与同音断奏",
        tag: "手感",
        summary: "竖笛按住持续发声、松开即停，控制好「按多久」和「何时抬手」最有韵味。",
        points: [
          "看到延长记号（-）时按住键不松，把长音拍子吹满；看到休止记号（0）时及时抬手留白，句子才会有呼吸感。",
          "遇到连续相同的音（如 A A J J）时，每次按下后要利落抬指再敲第二下，避免粘连成一个长音。",
        ],
        example: {
          label: "延音与断奏",
          keys: ["A", "A", "J", "—"],
          note: "同音干脆分开按，长音按住不提前松手",
        },
      },
      {
        id: "practice-flow",
        title: "配合慢速与选小节攻克难段",
        tag: "练歌",
        summary: "不要每次卡壳都从第 1 小节重头弹，把难段拆开慢练进步最快。",
        points: [
          "在谱面页直接点击小节即可选中单小节或连续区间，切到试听模式勾选「循环播放」，先把这段旋律听熟。",
          "把速度切到 0.5x 或 0.75x，在「跟弹」和「节奏」模式下反复练稳，再逐步提回原速，最后恢复全曲串联整首。",
        ],
      },
    ],
  },
};

export const INSTRUMENT_GUIDE_LIST: InstrumentGuide[] = Object.values(INSTRUMENT_GUIDES);

/** 记住最近访问的谱面路径，方便从弹奏指南一键返回正在练习的曲目，且不污染指南 URL。 */
export const LAST_SONG_URL_STORAGE_KEY = "bugu-tunes:last-song-url";

/** 按查询参数查找对应乐器指南；未传参数时默认返回当前主乐器（竖笛）。 */
export function getInstrumentGuide(instrument: string | null): InstrumentGuide | undefined {
  if (instrument === null || instrument.trim() === "") {
    return INSTRUMENT_GUIDES[DEFAULT_INSTRUMENT];
  }
  return INSTRUMENT_GUIDES[instrument as InstrumentId];
}
