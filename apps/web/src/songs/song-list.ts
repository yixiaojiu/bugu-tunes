import type { Song } from "@/features/sheet/notation";
import { badApple } from "@/songs/bad-apple";
import { buMianZhiYe } from "@/songs/bu-mian-zhi-ye";
import { butterfly } from "@/songs/butterfly";
import { clearSkyOverLiyue } from "@/songs/clear-sky-over-liyue";
import { cruelAngelThesis } from "@/songs/cruel-angel-thesis";
import { daDongBei } from "@/songs/da-dong-bei";
import { dangoDaikazoku } from "@/songs/dango-daikazoku";
import { duskPath } from "@/songs/dusk-path";
import { fairyTailTheme } from "@/songs/fairy-tail-theme";
import { fengKuangGuoBao } from "@/songs/feng-kuang-guo-bao";
import { floralLife } from "@/songs/floral-life";
import { frogSong } from "@/songs/frog-song";
import { genshinMainTheme } from "@/songs/genshin-main-theme";
import { gouZhiQiShi } from "@/songs/gou-zhi-qi-shi";
import { gurenNoYumiya } from "@/songs/guren-no-yumiya";
import { happyBirthday } from "@/songs/happy-birthday";
import { haruhikage } from "@/songs/haruhikage";
import { huaHai } from "@/songs/hua-hai";
import { jingleBells } from "@/songs/jingle-bells";
import { jueBieShu } from "@/songs/jue-bie-shu";
import { kangdingLoveSong } from "@/songs/kangding-love-song";
import { kawaikuteGomen } from "@/songs/kawaikute-gomen";
import { lostWoods } from "@/songs/lost-woods";
import { maryLamb } from "@/songs/mary-lamb";
import { odeToJoy } from "@/songs/ode-to-joy";
import { ohSusanna } from "@/songs/oh-susanna";
import { onlyMyRailgun } from "@/songs/only-my-railgun";
import { outerWildsTheme } from "@/songs/outer-wilds-theme";
import { pengYouDeJiu } from "@/songs/peng-you-de-jiu";
import { senbonzakura } from "@/songs/senbonzakura";
import { senbonzakuraFull } from "@/songs/senbonzakura-full";
import { sparkle } from "@/songs/sparkle";
import { summerFestival } from "@/songs/summer-festival";
import { summerKikujiro } from "@/songs/summer-kikujiro";
import { swayToMyBeat } from "@/songs/sway-to-my-beat";
import { tianTian } from "@/songs/tian-tian";
import { travelersEncore } from "@/songs/travelers-encore";
import { twinkleStar } from "@/songs/twinkle-star";
import { twoTigers } from "@/songs/two-tigers";
import { woBuCengWangJi } from "@/songs/wo-bu-ceng-wang-ji";
import { xiLian } from "@/songs/xi-lian";
import { xiangYangLu } from "@/songs/xiang-yang-lu";
import { xiangYunDuan } from "@/songs/xiang-yun-duan";
import { yunYuanShen } from "@/songs/yun-yuan-shen";

/** 曲库展示顺序：小星星入门，热门游戏/动漫曲靠前，其后为流行/纯音乐、童谣民谣与原创。 */
export const songList: Song[] = [
  twinkleStar,
  dangoDaikazoku,
  genshinMainTheme,
  yunYuanShen,
  clearSkyOverLiyue,
  swayToMyBeat,
  xiLian,
  sparkle,
  fairyTailTheme,
  haruhikage,
  xiangYangLu,
  floralLife,
  outerWildsTheme,
  travelersEncore,
  lostWoods,
  tianTian,
  cruelAngelThesis,
  onlyMyRailgun,
  gurenNoYumiya,
  senbonzakura,
  senbonzakuraFull,
  gouZhiQiShi,
  badApple,
  fengKuangGuoBao,
  summerKikujiro,
  jueBieShu,
  huaHai,
  xiangYunDuan,
  buMianZhiYe,
  kawaikuteGomen,
  pengYouDeJiu,
  woBuCengWangJi,
  daDongBei,
  happyBirthday,
  odeToJoy,
  jingleBells,
  twoTigers,
  frogSong,
  maryLamb,
  kangdingLoveSong,
  ohSusanna,
  butterfly,
  summerFestival,
  duskPath,
];
