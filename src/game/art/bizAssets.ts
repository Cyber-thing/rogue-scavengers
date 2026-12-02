/* ======================================================================
   АССЕТЫ УЛИЦЫ БИЗНЕСОВ (сгенерировано скриптами из tools/biz/).
   • BIZ_IMG[lv]  — картинка улицы для уровня здания 0..3 (s1…s4);
   • GLOW[lv]     — свечение, запечённое с этой картинки:
       layers — мягкие слои «bloom» (тёплый / красный неон / холодные экраны), накладываются режимом screen;
       signs  — отдельные слои для каждой вывески (мигают независимо, как неон в хабе);
       lamps  — мелкие лампочки [x, y, размер, тон] — рисуются на canvas и мерцают поодиночке;
   • maskUrl()    — мягкая маска шва между соседними зданиями (подобрана под пару уровней).
   ====================================================================== */
import type { BizId } from "./bizStreet";
import s1 from "../../assets/biz/s1.webp";
import s2 from "../../assets/biz/s2.webp";
import s3 from "../../assets/biz/s3.webp";
import s4 from "../../assets/biz/s4.webp";
import g1_warm from "../../assets/biz/g1_warm.webp";
import g1_red from "../../assets/biz/g1_red.webp";
import g2_warm from "../../assets/biz/g2_warm.webp";
import g2_red from "../../assets/biz/g2_red.webp";
import g2_cool from "../../assets/biz/g2_cool.webp";
import g2_sign0 from "../../assets/biz/g2_sign0.webp";
import g2_sign1 from "../../assets/biz/g2_sign1.webp";
import g2_sign2 from "../../assets/biz/g2_sign2.webp";
import g2_sign3 from "../../assets/biz/g2_sign3.webp";
import g2_sign4 from "../../assets/biz/g2_sign4.webp";
import g3_warm from "../../assets/biz/g3_warm.webp";
import g3_red from "../../assets/biz/g3_red.webp";
import g3_cool from "../../assets/biz/g3_cool.webp";
import g3_sign0 from "../../assets/biz/g3_sign0.webp";
import g3_sign1 from "../../assets/biz/g3_sign1.webp";
import g3_sign2 from "../../assets/biz/g3_sign2.webp";
import g3_sign3 from "../../assets/biz/g3_sign3.webp";
import g3_sign4 from "../../assets/biz/g3_sign4.webp";
import g4_warm from "../../assets/biz/g4_warm.webp";
import g4_red from "../../assets/biz/g4_red.webp";
import g4_cool from "../../assets/biz/g4_cool.webp";
import g4_sign0 from "../../assets/biz/g4_sign0.webp";
import g4_sign1 from "../../assets/biz/g4_sign1.webp";
import g4_sign2 from "../../assets/biz/g4_sign2.webp";
import g4_sign3 from "../../assets/biz/g4_sign3.webp";
import g4_sign4 from "../../assets/biz/g4_sign4.webp";
import g4_sign5 from "../../assets/biz/g4_sign5.webp";

export const BIZ_IMG: string[] = [s1, s2, s3, s4];

export interface GlowLayerDef { src: string; kind: "warm" | "red" | "cool" }
export interface GlowSignDef { src: string; zone: BizId; tone: "red" | "amber" | "cool"; x: number; y: number; w: number; h: number }
export interface GlowSet {
  layers: GlowLayerDef[];
  signs: GlowSignDef[];
  /** [x, y, размер(px), тон: 0 тёплый · 1 красный · 2 холодный] в координатах картинки 1979×794 */
  lamps: number[][];
}

export const GLOW: Record<number, GlowSet> = {
  0: {
    layers: [{ src: g1_warm, kind: "warm" }, { src: g1_red, kind: "red" }],
    signs: [],
    lamps: [[1840,36,20,0],[1813,47,34,0],[1511,49,20,0],[1057,78,20,0],[1108,89,26,0],[1022,97,26,0],[1497,188,24,0],[297,226,22,0],[874,245,20,0],[978,274,20,0],[1285,313,20,0],[1086,314,16,0],[1194,322,16,0],[975,325,22,0],[1816,334,20,0],[349,336,30,0],[194,386,30,0],[255,382,18,0],[54,393,26,0],[1062,422,28,0],[1136,693,32,0]],
  },
  1: {
    layers: [{ src: g2_warm, kind: "warm" }, { src: g2_red, kind: "red" }, { src: g2_cool, kind: "cool" }],
    signs: [{ src: g2_sign0, zone: "clinic", tone: "red", x: 530, y: 80, w: 330, h: 256 },
      { src: g2_sign1, zone: "laundry", tone: "amber", x: 254, y: 270, w: 376, h: 250 },
      { src: g2_sign2, zone: "pawn", tone: "amber", x: 1150, y: 264, w: 410, h: 262 },
      { src: g2_sign3, zone: "noodle", tone: "red", x: 1500, y: 434, w: 380, h: 212 },
      { src: g2_sign4, zone: "noodle", tone: "amber", x: 1784, y: 574, w: 192, h: 186 }],
    lamps: [[676,41,36,0],[1748,42,38,0],[1514,44,20,0],[1063,72,20,0],[252,93,30,0],[1246,102,30,0],[659,115,18,0],[445,133,34,0],[430,159,28,0],[1498,184,24,1],[568,197,34,0],[298,224,24,0],[878,242,22,0],[982,272,22,0],[522,305,24,0],[1092,312,20,0],[1290,311,20,0],[1199,321,18,0],[980,323,24,0],[780,337,34,0],[1811,333,22,0],[257,381,18,0],[194,384,24,0],[53,394,38,0],[1761,392,40,0],[672,408,36,0],[1165,407,30,0],[838,449,40,0],[526,480,32,0],[1845,484,26,1],[556,488,20,0],[1486,487,18,0],[1235,501,38,0],[1284,491,28,0],[747,500,34,0],[1192,528,32,0],[191,556,20,0],[808,598,20,0],[1266,634,16,0],[1351,641,34,0],[445,661,32,0],[640,738,26,0],[1096,744,16,0]],
  },
  2: {
    layers: [{ src: g3_warm, kind: "warm" }, { src: g3_red, kind: "red" }, { src: g3_cool, kind: "cool" }],
    signs: [{ src: g3_sign0, zone: "clinic", tone: "red", x: 524, y: 70, w: 396, h: 240 },
      { src: g3_sign1, zone: "laundry", tone: "amber", x: 224, y: 254, w: 412, h: 256 },
      { src: g3_sign2, zone: "pawn", tone: "amber", x: 1110, y: 284, w: 490, h: 256 },
      { src: g3_sign3, zone: "noodle", tone: "red", x: 1470, y: 430, w: 390, h: 216 },
      { src: g3_sign4, zone: "noodle", tone: "amber", x: 1780, y: 570, w: 200, h: 200 }],
    lamps: [[1835,31,22,0],[1514,44,20,0],[1063,73,20,0],[252,92,30,0],[615,96,34,0],[692,105,38,0],[1244,102,20,0],[1519,115,30,0],[251,159,24,0],[1514,171,18,0],[352,222,20,0],[310,234,36,0],[909,238,18,0],[509,251,28,0],[324,256,18,0],[449,263,36,0],[556,261,36,0],[261,262,24,0],[1259,268,34,0],[983,267,22,0],[1184,278,32,0],[835,290,34,0],[1451,304,38,0],[1094,311,22,0],[1705,315,28,0],[734,316,22,0],[1534,319,22,0],[1161,320,18,0],[599,326,32,0],[1812,331,22,0],[283,344,24,0],[137,355,18,0],[1170,366,24,0],[1120,382,16,0],[54,395,38,0],[195,388,22,0],[678,402,16,0],[762,403,30,0],[1070,416,16,0],[990,424,34,0],[704,436,36,0],[1744,434,20,0],[674,435,18,0],[1717,454,24,0],[1662,463,22,0],[1689,461,18,0],[1250,470,28,0],[563,477,40,0],[1314,476,26,0],[1348,488,30,0],[1247,492,32,0],[660,494,20,0],[1308,503,26,0],[521,517,32,0],[100,523,20,0],[87,549,24,0],[808,598,20,0],[1441,634,32,0],[1266,634,16,0],[1351,642,32,0],[411,664,40,0],[446,660,34,0],[471,662,22,0],[1141,692,34,0],[640,739,26,0],[738,748,28,0],[1095,746,28,0]],
  },
  3: {
    layers: [{ src: g4_warm, kind: "warm" }, { src: g4_red, kind: "red" }, { src: g4_cool, kind: "cool" }],
    signs: [{ src: g4_sign0, zone: "clinic", tone: "red", x: 604, y: 60, w: 406, h: 246 },
      { src: g4_sign1, zone: "laundry", tone: "amber", x: 214, y: 204, w: 502, h: 262 },
      { src: g4_sign2, zone: "laundry", tone: "cool", x: 254, y: 340, w: 312, h: 270 },
      { src: g4_sign3, zone: "pawn", tone: "amber", x: 1140, y: 310, w: 486, h: 250 },
      { src: g4_sign4, zone: "noodle", tone: "red", x: 1460, y: 434, w: 506, h: 222 },
      { src: g4_sign5, zone: "noodle", tone: "amber", x: 1814, y: 570, w: 166, h: 196 }],
    lamps: [[1835,31,22,0],[1512,44,20,0],[1572,70,40,0],[513,70,20,0],[1060,72,20,0],[866,75,20,1],[252,90,30,0],[1246,102,30,0],[290,102,30,0],[413,104,30,0],[913,106,24,0],[744,117,24,0],[314,124,36,0],[379,118,26,0],[1505,153,30,0],[252,163,34,0],[992,227,20,0],[1258,238,28,0],[1112,240,22,0],[855,241,26,0],[886,245,28,0],[1681,255,22,0],[1581,263,24,0],[263,274,38,0],[1379,272,18,0],[1093,282,20,0],[229,283,18,0],[1053,320,20,0],[1127,319,22,0],[1161,322,20,0],[892,332,34,0],[1100,330,16,0],[263,345,38,0],[1712,341,36,0],[1827,341,26,0],[1182,369,26,0],[913,394,36,0],[652,392,18,0],[856,425,18,0],[947,435,32,0],[1091,434,22,0],[597,448,18,0],[863,450,26,0],[1721,455,26,0],[1571,478,32,0],[563,475,18,0],[1244,503,34,0],[1502,502,34,0],[739,512,38,0],[324,526,38,0],[1232,527,32,0],[1094,539,26,0],[1186,546,28,0],[695,550,40,0],[765,551,26,0],[1002,553,30,0],[352,556,36,0],[981,558,22,0],[1499,565,32,0],[355,587,36,2],[1368,585,34,0],[1501,597,30,0],[1516,643,38,1],[832,694,24,0],[1124,708,40,0],[1095,716,28,0],[638,740,32,0],[876,752,36,0],[1126,741,24,0]],
  },
};

const MK = import.meta.glob("../../assets/biz/mk/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const mk = (name: string) => MK[`../../assets/biz/mk/${name}.png`];

/** Маска слоя «правого» здания на шве: b=1 — Обнал|Клиника, b=2 — Клиника|Скупка, b=3 — Скупка|Бар. lvA/lvB — уровни 0..3 */
export function maskUrl(b: 1 | 2 | 3, lvA: number, lvB: number): string {
  return b === 3 ? mk("m3") : mk(`m${b}_${lvA + 1}${lvB + 1}`);
}
