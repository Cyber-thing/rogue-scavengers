/* Раскадровка вступительной заставки (комикс). Все координаты эффектов — в % от самой картинки. */
import zat1 from "../assets/intro/zat1.webp";
import zat2 from "../assets/intro/zat2.webp";
import zat21 from "../assets/intro/zat21.webp";
import zat22 from "../assets/intro/zat22.webp";
import zat23 from "../assets/intro/zat23.webp";
import zat3 from "../assets/intro/zat3.webp";
import zat4 from "../assets/intro/zat4.webp";
import zat41 from "../assets/intro/zat41.webp";
import zat5 from "../assets/intro/zat5.webp";
import zat6 from "../assets/intro/zat6.webp";
import zat7 from "../assets/intro/zat7.webp";
import zat99 from "../assets/intro/zat99.webp";
import zatFin from "../assets/intro/zat_fin.webp";

/** Показывать ли кадр zat6 (Халк) между ударом и zat7. Его нет в исходном сценарии — выключается одной строкой. */
export const INCLUDE_ZAT6 = true;

export type GlowKind = "flicker" | "pulse" | "steady" | "strobe" | "warm";
export interface Glow { x: number; y: number; s: number; c: string; k?: GlowKind; d?: number }
/** Луч прожектора: a — угол в градусах (0 = вниз, + по часовой), len — длина в % ширины */
export interface Beam { x: number; y: number; a: number; len: number; c: string; sweep?: number; t?: number }
/** Огни, летящие по прямой (машины на эстакаде, дроны) */
export interface Mover { x0: number; y0: number; x1: number; y1: number; c: string; t: number; d: number; s?: number }
export interface Zone { kind: "ember" | "spark" | "smoke" | "dust"; x: number; y: number; w: number; h: number; rate: number; c?: string[] }

export interface ImgFx {
  rain?: number; rainTint?: string;
  glows?: Glow[]; beams?: Beam[]; movers?: Mover[]; zones?: Zone[];
  siren?: boolean; shimmer?: number; sun?: { x: number; y: number }; haze?: boolean;
  speed?: { x: number; y: number };
  burst?: { x: number; y: number; n: number };
}
export interface ImgDef { src: string; ar: number; fx: ImgFx }

const R = "#ff2a3d", PINK = "#ff3fa0", CYAN = "#46d8ff", BLUE = "#5a9aff", WARM = "#ffb050", EYE = "#ff1a2a", VIO = "#a040ff";

export const IMGS: Record<string, ImgDef> = {
  zat1: {
    src: zat1, ar: 1448 / 1086,
    fx: {
      rain: 1, rainTint: "200,215,255", shimmer: 80,
      glows: [
        { x: 38, y: 34, s: 16, c: R, k: "flicker" }, { x: 61, y: 21, s: 24, c: CYAN, k: "pulse" },
        { x: 73, y: 11, s: 20, c: "#6aa8ff", k: "steady" }, { x: 93, y: 14, s: 18, c: BLUE, k: "pulse", d: 0.7 },
        { x: 11, y: 62, s: 22, c: WARM, k: "warm" }, { x: 32, y: 11, s: 12, c: "#ffb560", k: "warm", d: 0.3 },
        { x: 69, y: 36, s: 12, c: "#ffa840", k: "warm", d: 0.5 }, { x: 89, y: 78, s: 14, c: "#ff3030", k: "strobe" },
        { x: 70, y: 90, s: 10, c: "#ffa040", k: "warm", d: 0.8 }, { x: 26, y: 8, s: 14, c: PINK, k: "flicker", d: 1.1 },
      ],
      movers: [
        { x0: 102, y0: 29, x1: 53, y1: 55, c: "#fff2c8", t: 5.2, d: 0 }, { x0: 102, y0: 29, x1: 53, y1: 55, c: "#fff2c8", t: 6.5, d: 2.6 },
        { x0: 53, y0: 55, x1: 102, y1: 29, c: "#ff3a30", t: 6.2, d: 1.2 }, { x0: 53, y0: 55, x1: 102, y1: 29, c: "#ff3a30", t: 5.4, d: 3.8 },
        { x0: -4, y0: 13, x1: 104, y1: 7, c: "#ff6070", t: 15, d: 0.5, s: 0.6 },
      ],
    },
  },
  zat2: {
    src: zat2, ar: 1448 / 1086,
    fx: {
      rain: 1.1, rainTint: "205,200,255", siren: true, shimmer: 82,
      glows: [
        { x: 47, y: 44, s: 22, c: PINK, k: "flicker" }, { x: 34, y: 39, s: 11, c: R, k: "pulse" },
        { x: 3, y: 76, s: 18, c: "#ff8a2a", k: "warm" }, { x: 80, y: 60, s: 24, c: "#ff2a2a", k: "pulse" },
        { x: 74, y: 30, s: 18, c: CYAN, k: "pulse" }, { x: 76, y: 10, s: 18, c: "#6aa8ff", k: "steady" },
        { x: 9, y: 54, s: 14, c: WARM, k: "warm" }, { x: 17, y: 8, s: 12, c: "#ff4aa0", k: "flicker", d: 0.6 },
        { x: 45, y: 40, s: 8, c: "#ffa050", k: "warm", d: 0.4 },
      ],
      beams: [{ x: 62, y: 7, a: -14, len: 26, c: "#bfe8ff", sweep: 4 }],
      zones: [{ kind: "ember", x: 2, y: 68, w: 5, h: 5, rate: 16, c: ["#ffb040", "#ff7020", "#ffd890"] }],
    },
  },
  zat21: {
    src: zat21, ar: 1448 / 1086,
    fx: {
      rain: 1.2, rainTint: "205,200,255", siren: true, shimmer: 86,
      glows: [
        { x: 41, y: 27, s: 14, c: R, k: "flicker" }, { x: 71, y: 43, s: 8, c: EYE, k: "strobe" }, { x: 26, y: 38, s: 6, c: EYE, k: "strobe", d: 0.4 },
        { x: 90, y: 12, s: 24, c: "#ff2a2a", k: "pulse" }, { x: 45, y: 31, s: 16, c: PINK, k: "flicker", d: 0.4 },
        { x: 60, y: 5, s: 18, c: "#6aa8ff", k: "steady" }, { x: 70, y: 24, s: 16, c: CYAN, k: "pulse" },
        { x: 78, y: 68, s: 8, c: "#ff2a2a", k: "pulse", d: 0.3 }, { x: 8, y: 35, s: 14, c: WARM, k: "warm" },
      ],
      beams: [{ x: 60, y: 6, a: -14, len: 28, c: "#bfe8ff", sweep: 4 }],
    },
  },
  zat22: {
    src: zat22, ar: 1,
    fx: {
      rain: 1.2, rainTint: "205,195,255", siren: true, shimmer: 84,
      glows: [
        { x: 40, y: 22, s: 11, c: EYE, k: "strobe" }, { x: 77, y: 40, s: 9, c: EYE, k: "strobe", d: 0.4 },
        { x: 45, y: 17, s: 16, c: R, k: "flicker" }, { x: 82, y: 23, s: 20, c: PINK, k: "flicker", d: 0.5 },
        { x: 93, y: 11, s: 18, c: "#6aa8ff", k: "steady" }, { x: 6, y: 30, s: 14, c: WARM, k: "warm" },
        { x: 78, y: 82, s: 22, c: VIO, k: "pulse" },
      ],
      beams: [{ x: 73, y: 8, a: -12, len: 28, c: "#bfe8ff", sweep: 4 }],
    },
  },
  zat3: {
    src: zat3, ar: 1448 / 1086,
    fx: {
      rain: 1.7, rainTint: "230,190,255", siren: true, shimmer: 72,
      glows: [
        { x: 47, y: 12, s: 22, c: R, k: "pulse" }, { x: 72, y: 38, s: 26, c: VIO, k: "pulse", d: 0.4 },
        { x: 30, y: 35, s: 22, c: "#ff2a60", k: "flicker" }, { x: 12, y: 20, s: 16, c: "#ff4a30", k: "warm" },
      ],
    },
  },
  zat23: {
    src: zat23, ar: 1536 / 1024,
    fx: {
      rain: 1.3, rainTint: "255,200,230", siren: true,
      glows: [
        { x: 54, y: 23, s: 10, c: EYE, k: "strobe" }, { x: 58, y: 25, s: 8, c: EYE, k: "strobe", d: 0.2 },
        { x: 75, y: 25, s: 24, c: "#ff2a60", k: "pulse" }, { x: 93, y: 40, s: 20, c: "#ff3030", k: "flicker" },
        { x: 3, y: 85, s: 18, c: "#ff6a30", k: "warm" }, { x: 40, y: 50, s: 30, c: "#d02060", k: "pulse", d: 0.6 },
      ],
      beams: [{ x: 14, y: 12, a: 12, len: 36, c: "#e8f0ff", sweep: 6 }, { x: 31, y: 10, a: -8, len: 30, c: "#e8f0ff", sweep: 5, t: 6 }],
    },
  },
  zat4: {
    src: zat4, ar: 1448 / 1086,
    fx: {
      rain: 1.4, rainTint: "210,190,255", siren: true,
      glows: [
        { x: 78, y: 33, s: 9, c: EYE, k: "strobe" }, { x: 9, y: 17, s: 16, c: R, k: "flicker" },
        { x: 90, y: 17, s: 22, c: BLUE, k: "pulse" }, { x: 95, y: 40, s: 12, c: "#ff40d0", k: "flicker", d: 0.5 },
        { x: 20, y: 24, s: 10, c: "#ffd070", k: "pulse" }, { x: 3, y: 70, s: 14, c: WARM, k: "warm" },
      ],
      zones: [{ kind: "spark", x: 22, y: 12, w: 14, h: 14, rate: 7, c: ["#fff2c0", "#ffb050", "#ff6030"] }],
    },
  },
  zat41: {
    src: zat41, ar: 1448 / 1086,
    fx: {
      rain: 1.4, rainTint: "210,190,255", siren: true,
      glows: [
        { x: 72, y: 26, s: 9, c: EYE, k: "strobe" }, { x: 77, y: 30, s: 7, c: EYE, k: "strobe", d: 0.2 },
        { x: 93, y: 17, s: 24, c: "#ff2a60", k: "pulse" }, { x: 5, y: 40, s: 14, c: "#ff4a30", k: "warm" },
        { x: 21, y: 19, s: 14, c: "#ffd070", k: "flicker" },
      ],
      zones: [{ kind: "spark", x: 30, y: 6, w: 16, h: 22, rate: 14, c: ["#fff2c0", "#ffb050", "#ff6030", "#ffffff"] }],
    },
  },
  zat5: {
    src: zat5, ar: 1448 / 1086,
    fx: {
      rain: 0.6, rainTint: "255,170,220", siren: true,
      glows: [
        { x: 74, y: 30, s: 11, c: EYE, k: "strobe" }, { x: 93, y: 12, s: 22, c: R, k: "pulse" },
        { x: 85, y: 50, s: 30, c: PINK, k: "flicker" }, { x: 36, y: 12, s: 16, c: "#6a60ff", k: "pulse" },
        { x: 10, y: 30, s: 14, c: "#ff4a90", k: "flicker", d: 0.5 },
      ],
      speed: { x: 74, y: 44 },
      burst: { x: 84, y: 46, n: 64 },
      zones: [{ kind: "spark", x: 76, y: 30, w: 14, h: 30, rate: 14, c: ["#ff9ac8", "#ffffff", "#ff4a90"] }, { kind: "dust", x: 60, y: 20, w: 40, h: 60, rate: 8 }],
    },
  },
  zat6: {
    src: zat6, ar: 1672 / 941,
    fx: {
      rain: 0.8, rainTint: "220,200,255", shimmer: 78,
      glows: [
        { x: 91, y: 22, s: 20, c: BLUE, k: "pulse" }, { x: 8, y: 22, s: 16, c: R, k: "flicker" },
        { x: 25, y: 57, s: 14, c: PINK, k: "flicker", d: 0.3 }, { x: 96, y: 44, s: 16, c: "#d040ff", k: "pulse" },
        { x: 12, y: 50, s: 18, c: WARM, k: "warm" },
      ],
      zones: [{ kind: "smoke", x: 84, y: 40, w: 10, h: 6, rate: 3 }],
    },
  },
  zat7: {
    src: zat7, ar: 1815 / 866,
    fx: {
      rain: 1, rainTint: "215,205,255", siren: true,
      glows: [
        { x: 35, y: 26, s: 9, c: "#ff2a2a", k: "strobe" }, { x: 85, y: 28, s: 9, c: "#ff2a2a", k: "strobe", d: 0.5 },
        { x: 43, y: 13, s: 14, c: R, k: "pulse" }, { x: 93, y: 15, s: 14, c: R, k: "pulse", d: 0.4 },
        { x: 71, y: 45, s: 14, c: "#ff3a3a", k: "flicker" }, { x: 79, y: 34, s: 7, c: "#40e8ff", k: "pulse" },
        { x: 13, y: 7, s: 8, c: "#ffffff", k: "strobe", d: 0.3 },
      ],
      beams: [
        { x: 22, y: 6, a: 14, len: 34, c: "#dfe9ff", sweep: 6 }, { x: 52, y: 6, a: -6, len: 34, c: "#dfe9ff", sweep: 5, t: 6 },
        { x: 88, y: 5, a: 10, len: 34, c: "#dfe9ff", sweep: 5, t: 5 },
      ],
    },
  },
  zat99: {
    src: zat99, ar: 1672 / 941,
    fx: {
      sun: { x: 54, y: 19 }, haze: true,
      glows: [
        { x: 27, y: 34, s: 12, c: "#ffd88a", k: "warm" }, { x: 17, y: 65, s: 12, c: "#ffd070", k: "warm", d: 0.4 },
        { x: 80, y: 38, s: 14, c: "#ffb060", k: "warm", d: 0.8 }, { x: 5, y: 8, s: 16, c: "#ff4a50", k: "pulse" },
      ],
      zones: [
        { kind: "ember", x: 0, y: 55, w: 100, h: 45, rate: 22, c: ["#ffb050", "#ff7020", "#ffd890"] },
        { kind: "smoke", x: 40, y: 25, w: 40, h: 10, rate: 2 },
      ],
    },
  },
  zat_fin: {
    src: zatFin, ar: 1672 / 941,
    fx: {
      sun: { x: 54, y: 19 }, haze: true,
      glows: [
        { x: 73, y: 22, s: 14, c: "#46e8ff", k: "pulse" }, { x: 27, y: 34, s: 12, c: "#ffd88a", k: "warm" },
        { x: 5, y: 8, s: 16, c: "#ff4a50", k: "pulse", d: 0.5 },
      ],
      zones: [
        { kind: "ember", x: 0, y: 50, w: 100, h: 50, rate: 26, c: ["#ffb050", "#ff7020", "#ffd890"] },
        { kind: "smoke", x: 40, y: 25, w: 40, h: 10, rate: 2 },
      ],
    },
  },
};

/* ---------- панели ---------- */
export type Enter = "cut" | "slam" | "slide-r" | "slide-l" | "slide-d" | "fade";
export type Rect = [number, number, number, number]; // x, y, w, h в % области страницы
export interface PanelSpec {
  id: string; img: string; rect: Rect;
  rectT?: Rect;             // вариант для вертикальных экранов
  clip?: string; clipT?: string;
  enter?: Enter; fx?: number; fy?: number; // фокус кадрирования (%)
  kb?: [number, number];    // дрейф камеры (%)
}

export type Sfx = "cut" | "slam" | "stinger" | "impact" | "riser" | "title" | "low";
export interface Beat {
  page: string;
  panels: PanelSpec[];
  text?: string | null;     // undefined — оставить прежнюю подпись, null — убрать
  hold: number;             // пауза после печати текста (мс)
  type?: number;            // мс на символ
  full?: boolean;           // кадр на весь экран, без подписи
  sfx?: Sfx[];
  flash?: string;           // цвет вспышки
  shake?: number;
  burst?: string;           // комикс-звук «БАМ!»
  word?: { text: string; kind: "stop" | "riot"; delay?: number };
  dark?: boolean;           // чёрный фон с красным свечением
}

const FULL: Rect = [0, 0, 100, 100];
const slantL = (w: number, bottom: number) => `polygon(0 0, 100% 0, ${((bottom / w) * 100).toFixed(1)}% 100%, 0 100%)`;

export const T1 = "Они создают картинку счастливой жизни. Чистые улицы, яркие огни, улыбающиеся лица на рекламных экранах.";
export const T2 = "За этими стенами нет ни света, ни будущего. Только голод и люди, которых давно списали со счетов";
export const T3 = "Люди, на которых всем плевать";
export const T4 = "Всем, кроме нас и таких как мы";
export const T7 = "Они отгородились от нас бетонной стеной, отключили от своих благ и назвали наш район Свалкой. А мы... мы с гордостью приняли это название. Потому что именно здесь, среди руин, мы научились выживать.";
export const T99 = "Хватит просить разрешения на жизнь.\nПришёл тот час, когда революция неизбежна.\nСегодня Свалка перестанет быть их мусорной ямой. Сегодня она станет началом конца их мира.";

// страница 2: zat2 сверху, под ним — zat21 и zat22 (на широких экранах — большой кадр слева и два справа)
const p2a: PanelSpec = { id: "zat2", img: "zat2", rect: FULL, enter: "cut", fy: 38, kb: [-0.6, 0.4] };
const p2b: PanelSpec = { ...p2a, rect: [0, 0, 60, 100], rectT: [0, 0, 100, 50] };
const p21: PanelSpec = { id: "zat21", img: "zat21", rect: [61.2, 0, 38.8, 49.4], rectT: [0, 51.2, 49.4, 48.8], enter: "slam", fy: 40, kb: [0.5, -0.4] };
const p22: PanelSpec = { id: "zat22", img: "zat22", rect: [61.2, 50.6, 38.8, 49.4], rectT: [50.6, 51.2, 49.4, 48.8], enter: "slam", fy: 28, kb: [-0.5, 0.3] };

// страница 3: zat3 → zat23 диагональным кадром
const p3a: PanelSpec = { id: "zat3", img: "zat3", rect: FULL, enter: "cut", fy: 40, kb: [0.6, -0.3] };
const p3b: PanelSpec = { ...p3a, rect: [0, 0, 58, 100], rectT: [0, 0, 100, 56], clip: slantL(58, 50), clipT: "polygon(0 0, 100% 0, 100% 88%, 0 100%)" };
const p23: PanelSpec = {
  id: "zat23", img: "zat23", rect: [47, 0, 53, 100], rectT: [0, 46, 100, 54], enter: "slide-r", fy: 35, kb: [-0.5, 0.2],
  clip: "polygon(24.5% 0, 100% 0, 100% 100%, 9.4% 100%)", clipT: "polygon(0 22.2%, 100% 9.8%, 100% 100%, 0 100%)",
};

// страница 4: zat4 → zat41
const p4a: PanelSpec = { id: "zat4", img: "zat4", rect: FULL, enter: "cut", fy: 40, kb: [0.5, 0.3] };
const p4b: PanelSpec = { ...p4a, rect: [0, 0, 52, 100], rectT: [0, 0, 100, 52], clip: slantL(52, 44), clipT: "polygon(0 0, 100% 0, 100% 88%, 0 100%)" };
const p41: PanelSpec = {
  id: "zat41", img: "zat41", rect: [41, 0, 59, 100], rectT: [0, 43, 100, 57], enter: "slam", fy: 38, kb: [-0.5, -0.3],
  clip: "polygon(22% 0, 100% 0, 100% 100%, 8.5% 100%)", clipT: "polygon(0 19.3%, 100% 8.4%, 100% 100%, 0 100%)",
};

const full = (id: string, img: string, extra: Partial<PanelSpec> = {}): PanelSpec => ({ id, img, rect: FULL, enter: "cut", ...extra });

export const BEATS: Beat[] = [
  { page: "p1", panels: [full("zat1", "zat1", { fy: 55, kb: [-0.8, 0.5] })], text: T1, hold: 1700, sfx: ["cut"], flash: "#cfe8ff" },

  { page: "p2", panels: [p2a], text: null, hold: 1200, sfx: ["cut", "slam"], flash: "#ffffff" },
  { page: "p2", panels: [p2b, p21], hold: 900, sfx: ["slam"], flash: "#ff2a2a", shake: 7 },
  { page: "p2", panels: [p2b, p21, p22], text: T2, hold: 1700, sfx: ["slam"], flash: "#ff2a2a", shake: 7 },

  { page: "p3", panels: [p3a], text: T3, hold: 1000, sfx: ["cut", "stinger"], flash: "#b060ff" },
  { page: "p3", panels: [p3b, p23], hold: 1800, sfx: ["slam"], flash: "#ff2a60", shake: 8 },

  { page: "p4", panels: [p4a], text: null, hold: 1000, sfx: ["cut"], flash: "#cfe8ff" },
  { page: "p4", panels: [p4b, p41], text: T4, hold: 1500, sfx: ["slam", "riser"], flash: "#ff2a2a", shake: 9 },

  { page: "p5", panels: [full("zat5", "zat5", { fy: 50, kb: [-0.3, 0.2] })], text: null, hold: 2100, full: true, sfx: ["impact"], flash: "#ffffff", shake: 34, burst: "БАМ!" },
  ...(INCLUDE_ZAT6
    ? [{ page: "p6", panels: [full("zat6", "zat6", { fy: 50, kb: [0.8, -0.3] })], text: null, hold: 1900, full: true, sfx: ["cut", "low"], flash: "#ffb050" } as Beat]
    : []),

  { page: "p7", panels: [full("zat7", "zat7", { kb: [-0.9, 0.2] })], text: T7, type: 30, hold: 2300, sfx: ["cut"], flash: "#cfe8ff" },

  { page: "w1", panels: [], text: null, hold: 1700, full: true, dark: true, sfx: ["title"], flash: "#ff1a1a", shake: 16, word: { text: "ХВАТИТ", kind: "stop" } },

  { page: "p99", panels: [full("zat99", "zat99", { fy: 45, kb: [0.8, 0.2] })], text: T99, type: 28, hold: 2600, sfx: ["cut"], flash: "#ffb050" },

  { page: "fin", panels: [full("zat_fin", "zat_fin", { kb: [-0.6, 0.2] })], text: null, hold: 3600, full: true, sfx: ["cut", "title"], flash: "#ffb050", shake: 6, word: { text: "ГРЯДЕТ МЯТЕЖ", kind: "riot", delay: 500 } },
];
