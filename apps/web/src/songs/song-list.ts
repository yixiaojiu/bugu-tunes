import {starPath} from '@/songs/star-path';
import type { PublishedSong } from '@/features/sheet/notation';
import { badApple } from '@/songs/bad-apple';
import { borderOfLife } from '@/songs/border-of-life';
import { buMianZhiYe } from '@/songs/bu-mian-zhi-ye';
import { butterfly } from '@/songs/butterfly';
import { clearSkyOverLiyue } from '@/songs/clear-sky-over-liyue';
import { cruelAngelThesis } from '@/songs/cruel-angel-thesis';
import { cruelAngelThesisTiles } from '@/songs/cruel-angel-thesis-tiles';
import { daDongBei } from '@/songs/da-dong-bei';
import { dangoDaikazoku } from '@/songs/dango-daikazoku';
import { dangoDaikazokuTiles } from '@/songs/dango-daikazoku-tiles';
import { dangoDaikazokuGuitar } from '@/songs/dango-daikazoku-guitar';
import { duskPath } from '@/songs/dusk-path';
import { fairyTailTheme } from '@/songs/fairy-tail-theme';
import { fairyTailThemeTiles } from '@/songs/fairy-tail-theme-tiles';
import { fengKuangGuoBao } from '@/songs/feng-kuang-guo-bao';
import { floralLife } from '@/songs/floral-life';
import { frogSong } from '@/songs/frog-song';
import { genshinMainTheme } from '@/songs/genshin-main-theme';
import { gouZhiQiShi } from '@/songs/gou-zhi-qi-shi';
import { gurenNoYumiya } from '@/songs/guren-no-yumiya';
import { gurenNoYumiyaTiles } from '@/songs/guren-no-yumiya-tiles';
import { happyBirthday } from '@/songs/happy-birthday';
import { haruhikage } from '@/songs/haruhikage';
import { huaHai } from '@/songs/hua-hai';
import { interstellarJourney } from '@/songs/interstellar-journey';
import { jingleBells } from '@/songs/jingle-bells';
import { jingleBellsTiles } from '@/songs/jingle-bells-tiles';
import { jueBieShu } from '@/songs/jue-bie-shu';
import { kangdingLoveSong } from '@/songs/kangding-love-song';
import { kawaikuteGomen } from '@/songs/kawaikute-gomen';
import { lostWoods } from '@/songs/lost-woods';
import { maryLamb } from '@/songs/mary-lamb';
import { mixueTheme } from '@/songs/mixue-theme';
import { natsukage } from '@/songs/natsukage';
import { odeToJoy } from '@/songs/ode-to-joy';
import { odeToJoyGuitar } from '@/songs/ode-to-joy-guitar';
import { ohSusanna } from '@/songs/oh-susanna';
import { onlyMyRailgun } from '@/songs/only-my-railgun';
import { onlyMyRailgunTiles } from '@/songs/only-my-railgun-tiles';
import { outerWildsTheme } from '@/songs/outer-wilds-theme';
import { pengYouDeJiu } from '@/songs/peng-you-de-jiu';
import { pingFanZhiLuGuitar } from '@/songs/ping-fan-zhi-lu-guitar';
import { qiFengLeGuitar } from '@/songs/qi-feng-le-guitar';
import { qingTianGuitar } from '@/songs/qing-tian-guitar';
import { sakuraAnataNiDeaeteYokatta } from '@/songs/sakura-anata-ni-deaete-yokatta';
import { senbonzakura } from '@/songs/senbonzakura';
import { senbonzakuraFull } from '@/songs/senbonzakura-full';
import { shionari } from '@/songs/shionari';
import { sparkle } from '@/songs/sparkle';
import { summerFestival } from '@/songs/summer-festival';
import { summerKikujiro } from '@/songs/summer-kikujiro';
import { swayToMyBeat } from '@/songs/sway-to-my-beat';
import { tianTian } from '@/songs/tian-tian';
import { tokiWoKizamuUta } from '@/songs/toki-wo-kizamu-uta';
import { tokiWoKizamuUtaTiles } from '@/songs/toki-wo-kizamu-uta-tiles';
import { tongNianGuitar } from '@/songs/tong-nian-guitar';
import { toriNoUta } from '@/songs/tori-no-uta';
import { travelersEncore } from '@/songs/travelers-encore';
import { twinkleStar } from '@/songs/twinkle-star';
import { twinkleStarGuitar } from '@/songs/twinkle-star-guitar';
import { twinkleStarTiles } from '@/songs/twinkle-star-tiles';
import { twoTigers } from '@/songs/two-tigers';
import { woBuCengWangJi } from '@/songs/wo-bu-ceng-wang-ji';
import { xiLian } from '@/songs/xi-lian';
import { xiangYangLu } from '@/songs/xiang-yang-lu';
import { xiangYunDuan } from '@/songs/xiang-yun-duan';
import { xiaoShouLaDaShouGuitar } from '@/songs/xiao-shou-la-da-shou-guitar';
import { yunYuanShen } from '@/songs/yun-yuan-shen';

export type SongSource = 'bugu' | 'player';

/** 来源只用于展示和筛选。首页合并站内投稿后按 published_at 排序。 */
export const songList: (PublishedSong & { source: SongSource })[] = [
  { ...fairyTailThemeTiles, source: 'bugu' },
  { ...dangoDaikazokuTiles, source: 'bugu' },
  { ...gurenNoYumiyaTiles, source: 'bugu' },
  { ...tokiWoKizamuUtaTiles, source: 'bugu' },
  { ...cruelAngelThesisTiles, source: 'bugu' },
  { ...onlyMyRailgunTiles, source: 'bugu' },
  { ...twinkleStarTiles, source: 'bugu' },
  { ...odeToJoyGuitar, source: 'bugu' },
  { ...jingleBellsTiles, source: 'bugu' },
  { ...twinkleStarGuitar, source: 'bugu' },
  { ...starPath, source:'bugu' },
  { ...sakuraAnataNiDeaeteYokatta, source: 'bugu' },
  { ...borderOfLife, source: 'bugu' },
  { ...xiaoShouLaDaShouGuitar, source: 'bugu' },
  { ...pingFanZhiLuGuitar, source: 'bugu' },
  { ...tongNianGuitar, source: 'bugu' },
  { ...qingTianGuitar, source: 'bugu' },
  { ...qiFengLeGuitar, source: 'bugu' },
  { ...dangoDaikazokuGuitar, source: 'bugu' },
  { ...natsukage, source: 'bugu' },
  { ...toriNoUta, source: 'bugu' },
  { ...shionari, source: 'bugu' },
  { ...tokiWoKizamuUta, source: 'bugu' },
  { ...mixueTheme, source: 'player' },
  { ...interstellarJourney, source: 'player' },
  { ...clearSkyOverLiyue, source: 'player' },
  { ...travelersEncore, source: 'player' },
  { ...tianTian, source: 'player' },
  { ...yunYuanShen, source: 'player' },
  { ...lostWoods, source: 'player' },
  { ...happyBirthday, source: 'player' },
  { ...fengKuangGuoBao, source: 'player' },
  { ...jueBieShu, source: 'player' },
  { ...buMianZhiYe, source: 'player' },
  { ...gouZhiQiShi, source: 'player' },
  { ...senbonzakuraFull, source: 'player' },
  { ...outerWildsTheme, source: 'player' },
  { ...daDongBei, source: 'player' },
  { ...badApple, source: 'player' },
  { ...summerKikujiro, source: 'player' },
  { ...huaHai, source: 'player' },
  { ...kawaikuteGomen, source: 'player' },
  { ...xiLian, source: 'player' },
  { ...senbonzakura, source: 'player' },
  { ...twoTigers, source: 'player' },
  { ...haruhikage, source: 'player' },
  { ...floralLife, source: 'player' },
  { ...xiangYangLu, source: 'player' },
  { ...xiangYunDuan, source: 'player' },
  { ...pengYouDeJiu, source: 'player' },
  { ...swayToMyBeat, source: 'player' },
  { ...woBuCengWangJi, source: 'player' },
  { ...fairyTailTheme, source: 'bugu' },
  { ...gurenNoYumiya, source: 'bugu' },
  { ...jingleBells, source: 'bugu' },
  { ...kangdingLoveSong, source: 'bugu' },
  { ...odeToJoy, source: 'bugu' },
  { ...ohSusanna, source: 'bugu' },
  { ...sparkle, source: 'bugu' },
  { ...genshinMainTheme, source: 'player' },
  { ...dangoDaikazoku, source: 'bugu' },
  { ...twinkleStar, source: 'bugu' },
  { ...cruelAngelThesis, source: 'bugu' },
  { ...onlyMyRailgun, source: 'bugu' },
  { ...frogSong, source: 'bugu' },
  { ...maryLamb, source: 'bugu' },
  { ...butterfly, source: 'bugu' },
  { ...summerFestival, source: 'bugu' },
  { ...duskPath, source: 'bugu' },
];
