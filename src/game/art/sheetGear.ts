/* ======================================================================
   ПИКСЕЛЬНЫЙ КОМПОЗИТОР ЭКИПИРОВКИ ВНУТРИ СПРАЙТ-ЛИСТОВ (rat, hulk, runner, cutter)
   Все координаты (глаза, купол головы, грудина, бедро, ведущая кисть оружия)
   откалиброваны попиксельно по каждому из 72 кадров всех 12 PNG-атласов.
   Оружие строго закреплено за одной рукой на протяжении всего цикла ходьбы/бега.
   ====================================================================== */
import type { SheetAtlasKind, SheetClass } from "./sheetLogic";

export const CELL_W = 148;
export const CELL_H = 112;

export interface SheetEquipState {
  head?: string | null;
  weapon?: string | null;
  neck?: string | null;
  body?: string | null;
}

export interface FrameGearSpec {
  topY: number;
  headCx: number;
  eyeY: number;
  headTilt?: number;
  chestX: number;
  chestY: number;
  hipX: number;
  hipY: number;
  handX: number;
  handY: number;
  handAng: number;
  handBehind?: boolean;
  skipGear?: boolean;
  skipWeapon?: boolean;
  skipSmg?: boolean;
  skipCrowbar?: boolean;
  stripRects?: readonly (readonly [number, number, number, number])[];
  stripCyanWhip?: boolean;
  hairLeftEdge?: number;
}

/* Попиксельно выверенные спецификации всех 12 спрайт-листов */
const FRAME_SPECS: Record<SheetClass, Record<SheetAtlasKind, readonly FrameGearSpec[]>> = {
  rat: {
    main: [
      // Все оружие Крысы в дальней левой руке (соответствует анимации удара и скрывается за телом)
      { topY: 27, headCx: 81, eyeY: 37, chestX: 80, chestY: 47, hipX: 65, hipY: 69, handX: 92, handY: 45, handAng: -26, handBehind: true },
      { topY: 27, headCx: 81, eyeY: 37, chestX: 77, chestY: 50, hipX: 67, hipY: 66, handX: 91, handY: 72, handAng: 52, handBehind: true },
      { topY: 26, headCx: 82, eyeY: 36, chestX: 77, chestY: 49, hipX: 67, hipY: 65, handX: 93, handY: 70, handAng: 52, handBehind: true },
      { topY: 27, headCx: 81, eyeY: 37, chestX: 77, chestY: 50, hipX: 67, hipY: 66, handX: 92, handY: 71, handAng: 52, handBehind: true },
      { topY: 40, headCx: 84, eyeY: 48, headTilt: 10, chestX: 77, chestY: 62, hipX: 67, hipY: 75, handX: 94, handY: 76, handAng: -36, handBehind: true },
      { topY: 29, headCx: 90, eyeY: 38, headTilt: 8, chestX: 80, chestY: 51, hipX: 70, hipY: 68, handX: 117, handY: 50, handAng: -8, handBehind: true },
      { topY: 27, headCx: 65, eyeY: 36, headTilt: -14, chestX: 65, chestY: 50, hipX: 61, hipY: 68, handX: 91, handY: 61, handAng: 52, handBehind: true },
      { topY: 75, headCx: 62, eyeY: 85, chestX: 70, chestY: 90, hipX: 70, hipY: 96, handX: 105, handY: 87, handAng: 0, skipGear: true },
    ],
    walk: [
      { topY: 27, headCx: 83, eyeY: 37, chestX: 77, chestY: 50, hipX: 66, hipY: 69, handX: 90, handY: 67, handAng: 52, handBehind: true },
      { topY: 28, headCx: 81, eyeY: 38, chestX: 77, chestY: 51, hipX: 66, hipY: 69, handX: 56, handY: 66, handAng: 122, handBehind: true },
      { topY: 29, headCx: 82, eyeY: 39, chestX: 77, chestY: 52, hipX: 65, hipY: 70, handX: 55, handY: 67, handAng: 126, handBehind: true },
      { topY: 28, headCx: 83, eyeY: 38, chestX: 76, chestY: 51, hipX: 66, hipY: 69, handX: 89, handY: 67, handAng: 48, handBehind: true },
      { topY: 27, headCx: 82, eyeY: 37, chestX: 76, chestY: 50, hipX: 65, hipY: 69, handX: 86, handY: 63, handAng: 48, handBehind: true },
      { topY: 28, headCx: 81, eyeY: 38, chestX: 76, chestY: 51, hipX: 64, hipY: 69, handX: 91, handY: 54, handAng: 16, handBehind: true },
      { topY: 28, headCx: 81, eyeY: 38, chestX: 76, chestY: 51, hipX: 64, hipY: 69, handX: 91, handY: 53, handAng: 14, handBehind: true },
      { topY: 28, headCx: 81, eyeY: 38, chestX: 76, chestY: 51, hipX: 66, hipY: 69, handX: 89, handY: 67, handAng: 46, handBehind: true },
    ],
    run: [
      { topY: 27, headCx: 83, eyeY: 37, chestX: 77, chestY: 50, hipX: 66, hipY: 69, handX: 90, handY: 67, handAng: 52, handBehind: true },
    ],
    shoot: [
      { topY: 28, headCx: 77, eyeY: 38, chestX: 69, chestY: 53, hipX: 58, hipY: 69, handX: 114, handY: 47, handAng: 0, skipSmg: true, skipCrowbar: true },
      { topY: 28, headCx: 75, eyeY: 38, chestX: 67, chestY: 53, hipX: 56, hipY: 69, handX: 112, handY: 47, handAng: 0, skipSmg: true, skipCrowbar: true },
    ],
  },
  hulk: {
    main: [
      // Строго правая кибер-рука, набедренная сумка сбоку правого бедра
      { topY: 17, headCx: 85, eyeY: 27, chestX: 80, chestY: 44, hipX: 61, hipY: 67, handX: 74, handY: 53, handAng: 28 },
      { topY: 13, headCx: 85, eyeY: 23, chestX: 78, chestY: 40, hipX: 63, hipY: 63, handX: 60, handY: 65, handAng: 45 },
      { topY: 13, headCx: 86, eyeY: 23, chestX: 78, chestY: 40, hipX: 63, hipY: 63, handX: 60, handY: 65, handAng: 45 },
      { topY: 15, headCx: 85, eyeY: 25, chestX: 78, chestY: 42, hipX: 63, hipY: 65, handX: 60, handY: 66, handAng: 45 },
      { topY: 21, headCx: 86, eyeY: 29, headTilt: 8, chestX: 78, chestY: 46, hipX: 62, hipY: 67, handX: 56, handY: 18, handAng: -135 },
      { topY: 18, headCx: 97, eyeY: 28, headTilt: 10, chestX: 85, chestY: 45, hipX: 66, hipY: 67, handX: 116, handY: 42, handAng: -16 },
      { topY: 13, headCx: 69, eyeY: 19, headTilt: -14, chestX: 71, chestY: 40, hipX: 63, hipY: 64, handX: 55, handY: 66, handAng: 68 },
      { topY: 68, headCx: 67, eyeY: 78, chestX: 75, chestY: 92, hipX: 75, hipY: 98, handX: 112, handY: 86, handAng: 0, skipGear: true },
    ],
    walk: [
      { topY: 17, headCx: 87, eyeY: 27, chestX: 78, chestY: 44, hipX: 62, hipY: 68, handX: 59, handY: 65, handAng: 46 },
      { topY: 18, headCx: 85, eyeY: 28, chestX: 78, chestY: 45, hipX: 63, hipY: 68, handX: 82, handY: 57, handAng: 20 },
      { topY: 21, headCx: 84, eyeY: 31, chestX: 77, chestY: 48, hipX: 62, hipY: 69, handX: 90, handY: 56, handAng: 12 },
      { topY: 22, headCx: 86, eyeY: 32, chestX: 78, chestY: 49, hipX: 62, hipY: 70, handX: 61, handY: 67, handAng: 46 },
      { topY: 17, headCx: 86, eyeY: 27, chestX: 77, chestY: 44, hipX: 62, hipY: 68, handX: 59, handY: 67, handAng: 48 },
      { topY: 17, headCx: 85, eyeY: 27, chestX: 77, chestY: 44, hipX: 62, hipY: 68, handX: 58, handY: 66, handAng: 52 },
      { topY: 17, headCx: 85, eyeY: 27, chestX: 77, chestY: 44, hipX: 62, hipY: 68, handX: 55, handY: 65, handAng: 58 },
      { topY: 18, headCx: 86, eyeY: 28, chestX: 77, chestY: 45, hipX: 62, hipY: 68, handX: 59, handY: 67, handAng: 46 },
    ],
    run: [
      { topY: 17, headCx: 87, eyeY: 27, chestX: 78, chestY: 44, hipX: 62, hipY: 68, handX: 59, handY: 65, handAng: 46 },
    ],
    shoot: [
      { topY: 17, headCx: 77, eyeY: 27, chestX: 69, chestY: 44, hipX: 55, hipY: 67, handX: 125, handY: 39, handAng: 0, skipSmg: true, skipCrowbar: true },
      { topY: 17, headCx: 75, eyeY: 27, chestX: 67, chestY: 44, hipX: 53, hipY: 67, handX: 123, handY: 39, handAng: 0, skipSmg: true, skipCrowbar: true },
    ],
  },
  runner: {
    main: [
      { topY: 27, headCx: 80, eyeY: 39, chestX: 75, chestY: 51, hipX: 65, hipY: 68, handX: 92, handY: 69, handAng: 20, stripRects: [[95, 62, 106, 76]] },
      { topY: 25, headCx: 90, eyeY: 37, chestX: 79, chestY: 49, hipX: 66, hipY: 66, handX: 63, handY: 64, handAng: 60, stripRects: [[58, 66, 65, 75]] },
      { topY: 25, headCx: 88, eyeY: 37, chestX: 78, chestY: 49, hipX: 68, hipY: 66, handX: 63, handY: 64, handAng: 60, stripRects: [[58, 66, 65, 75]] },
      { topY: 25, headCx: 90, eyeY: 38, chestX: 79, chestY: 49, hipX: 69, hipY: 66, handX: 63, handY: 64, handAng: 60, stripRects: [[58, 66, 65, 75]] },
      { topY: 29, headCx: 84, eyeY: 42, headTilt: 8, chestX: 77, chestY: 53, hipX: 65, hipY: 70, handX: 100, handY: 61, handAng: -5, skipWeapon: true },
      { topY: 24, headCx: 84, eyeY: 37, chestX: 77, chestY: 48, hipX: 67, hipY: 67, handX: 112, handY: 43, handAng: -28, skipSmg: true, stripRects: [[117, 36, 136, 48]] },
      { topY: 25, headCx: 86, eyeY: 38, headTilt: -10, chestX: 74, chestY: 49, hipX: 66, hipY: 67, handX: 91, handY: 59, handAng: 55 },
      { topY: 74, headCx: 88, eyeY: 84, chestX: 72, chestY: 94, hipX: 72, hipY: 98, handX: 105, handY: 86, handAng: 0, skipGear: true },
    ],
    walk: [
      { topY: 27, headCx: 83, eyeY: 40, chestX: 74, chestY: 51, hipX: 66, hipY: 69, handX: 92, handY: 68, handAng: 25, stripRects: [[96, 65, 105, 74]] },
      { topY: 29, headCx: 83, eyeY: 42, chestX: 74, chestY: 53, hipX: 67, hipY: 71, handX: 93, handY: 69, handAng: 25, stripRects: [[97, 67, 106, 75]] },
      { topY: 26, headCx: 84, eyeY: 39, chestX: 75, chestY: 50, hipX: 66, hipY: 68, handX: 92, handY: 67, handAng: 25, stripRects: [[96, 64, 105, 73]] },
      { topY: 25, headCx: 84, eyeY: 38, chestX: 75, chestY: 49, hipX: 66, hipY: 67, handX: 90, handY: 66, handAng: 25, stripRects: [[94, 64, 103, 72]] },
      { topY: 24, headCx: 84, eyeY: 37, chestX: 75, chestY: 48, hipX: 66, hipY: 66, handX: 89, handY: 65, handAng: 25, stripRects: [[93, 63, 102, 71]] },
      { topY: 23, headCx: 84, eyeY: 36, chestX: 75, chestY: 47, hipX: 65, hipY: 65, handX: 89, handY: 65, handAng: 25, stripRects: [[93, 62, 102, 71]] },
      { topY: 24, headCx: 84, eyeY: 37, chestX: 75, chestY: 48, hipX: 66, hipY: 66, handX: 90, handY: 65, handAng: 25, stripRects: [[94, 63, 103, 71]] },
      { topY: 26, headCx: 83, eyeY: 39, chestX: 74, chestY: 50, hipX: 66, hipY: 68, handX: 90, handY: 66, handAng: 25, stripRects: [[94, 63, 103, 72]] },
    ],
    run: [
      { topY: 27, headCx: 86, eyeY: 39, headTilt: 6, chestX: 76, chestY: 51, hipX: 65, hipY: 68, handX: 60, handY: 62, handAng: 72, stripRects: [[55, 65, 63, 74]] },
      { topY: 27, headCx: 86, eyeY: 39, headTilt: 6, chestX: 76, chestY: 51, hipX: 65, hipY: 68, handX: 61, handY: 60, handAng: 74, stripRects: [[56, 62, 65, 71]] },
      { topY: 22, headCx: 86, eyeY: 34, headTilt: 6, chestX: 76, chestY: 46, hipX: 67, hipY: 63, handX: 60, handY: 59, handAng: 74, stripRects: [[55, 61, 63, 70]] },
      { topY: 27, headCx: 86, eyeY: 39, headTilt: 6, chestX: 75, chestY: 51, hipX: 65, hipY: 68, handX: 59, handY: 63, handAng: 72, stripRects: [[54, 65, 64, 74]] },
      { topY: 27, headCx: 83, eyeY: 39, headTilt: 6, chestX: 75, chestY: 51, hipX: 67, hipY: 68, handX: 64, handY: 63, handAng: 68, stripRects: [[56, 65, 64, 71]] },
      { topY: 27, headCx: 83, eyeY: 39, headTilt: 6, chestX: 74, chestY: 51, hipX: 64, hipY: 68, handX: 58, handY: 62, handAng: 74, stripRects: [[49, 64, 59, 73]] },
      { topY: 22, headCx: 84, eyeY: 34, headTilt: 6, chestX: 75, chestY: 46, hipX: 65, hipY: 63, handX: 55, handY: 58, handAng: 76, stripRects: [[49, 60, 57, 67]] },
      { topY: 27, headCx: 83, eyeY: 40, headTilt: 6, chestX: 74, chestY: 51, hipX: 64, hipY: 68, handX: 54, handY: 60, handAng: 76, stripRects: [[47, 63, 56, 72]] },
    ],
    shoot: [
      { topY: 24, headCx: 84, eyeY: 37, chestX: 77, chestY: 48, hipX: 67, hipY: 67, handX: 112, handY: 43, handAng: 0, skipSmg: true, skipCrowbar: true },
    ],
  },
  cutter: {
    main: [
      { topY: 27, headCx: 76, eyeY: 37, chestX: 76, chestY: 52, hipX: 67, hipY: 67, handX: 90, handY: 65, handAng: 72, stripRects: [[88, 67, 108, 85], [96, 65, 108, 72], [44, 59, 57, 85]], hairLeftEdge: 68 },
      { topY: 26, headCx: 76, eyeY: 36, chestX: 75, chestY: 51, hipX: 68, hipY: 66, handX: 89, handY: 64, handAng: 60, hairLeftEdge: 68 },
      { topY: 26, headCx: 75, eyeY: 36, chestX: 74, chestY: 51, hipX: 67, hipY: 66, handX: 89, handY: 64, handAng: 60, hairLeftEdge: 67 },
      { topY: 27, headCx: 77, eyeY: 37, chestX: 75, chestY: 52, hipX: 68, hipY: 67, handX: 90, handY: 63, handAng: 60, hairLeftEdge: 69 },
      { topY: 37, headCx: 85, eyeY: 48, headTilt: 10, chestX: 76, chestY: 61, hipX: 69, hipY: 75, handX: 88, handY: 72, handAng: -25, stripCyanWhip: true, stripRects: [[45, 61, 63, 79], [72, 80, 82, 97], [83, 87, 88, 97]], hairLeftEdge: 74 },
      { topY: 33, headCx: 93, eyeY: 43, headTilt: 10, chestX: 83, chestY: 56, hipX: 71, hipY: 71, handX: 108, handY: 52, handAng: -18, stripCyanWhip: true, stripRects: [[42, 57, 67, 76]], hairLeftEdge: 83 },
      { topY: 31, headCx: 68, eyeY: 40, headTilt: -14, chestX: 74, chestY: 55, hipX: 66, hipY: 70, handX: 93, handY: 57, handAng: 28, stripRects: [[49, 68, 62, 93]], hairLeftEdge: 58 },
      { topY: 72, headCx: 85, eyeY: 80, chestX: 74, chestY: 92, hipX: 74, hipY: 98, handX: 110, handY: 89, handAng: 0, skipGear: true },
    ],
    walk: [
      { topY: 27, headCx: 78, eyeY: 37, chestX: 75, chestY: 52, hipX: 70, hipY: 67, handX: 85, handY: 62, handAng: 34, hairLeftEdge: 70 },
      { topY: 26, headCx: 78, eyeY: 36, chestX: 75, chestY: 51, hipX: 70, hipY: 66, handX: 86, handY: 61, handAng: 34, hairLeftEdge: 70 },
      { topY: 27, headCx: 79, eyeY: 37, chestX: 76, chestY: 52, hipX: 71, hipY: 67, handX: 87, handY: 60, handAng: 34, hairLeftEdge: 71 },
      { topY: 26, headCx: 78, eyeY: 36, chestX: 75, chestY: 51, hipX: 70, hipY: 66, handX: 86, handY: 60, handAng: 34, hairLeftEdge: 70 },
      { topY: 27, headCx: 78, eyeY: 37, chestX: 75, chestY: 52, hipX: 67, hipY: 68, handX: 64, handY: 67, handAng: 68, hairLeftEdge: 69 },
      { topY: 27, headCx: 78, eyeY: 37, chestX: 74, chestY: 52, hipX: 67, hipY: 68, handX: 64, handY: 67, handAng: 68, hairLeftEdge: 69 },
      { topY: 27, headCx: 77, eyeY: 37, chestX: 74, chestY: 52, hipX: 66, hipY: 68, handX: 62, handY: 68, handAng: 72, hairLeftEdge: 68 },
      { topY: 26, headCx: 78, eyeY: 36, chestX: 74, chestY: 51, hipX: 67, hipY: 67, handX: 63, handY: 67, handAng: 70, hairLeftEdge: 69 },
    ],
    run: [
      { topY: 27, headCx: 78, eyeY: 37, chestX: 75, chestY: 52, hipX: 70, hipY: 67, handX: 85, handY: 62, handAng: 34, hairLeftEdge: 70 },
    ],
    shoot: [
      { topY: 33, headCx: 76, eyeY: 43, chestX: 68, chestY: 56, hipX: 61, hipY: 72, handX: 105, handY: 49, handAng: 0, skipSmg: true, skipCrowbar: true, hairLeftEdge: 66 },
      { topY: 33, headCx: 74, eyeY: 43, chestX: 66, chestY: 56, hipX: 59, hipY: 72, handX: 107, handY: 49, handAng: 0, skipSmg: true, skipCrowbar: true, hairLeftEdge: 64 },
    ],
  },
};

export function getFrameGearSpec(cls: SheetClass, kind: SheetAtlasKind, frame: number): FrameGearSpec {
  const table = FRAME_SPECS[cls][kind] || FRAME_SPECS[cls].main;
  const idx = Math.max(0, Math.min(table.length - 1, frame | 0));
  return table[idx];
}

/* -------------------- ПИКСЕЛЬНЫЕ ХЕЛПЕРЫ -------------------- */
type RGBA = readonly [number, number, number, number];
const INK: RGBA = [10, 13, 18, 255];

function hexRgba(hex: string): RGBA {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, 255];
}

const C = {
  helmHi: hexRgba("#6d8572"),
  helmMid: hexRgba("#4d6051"),
  helmLo: hexRgba("#2f3c33"),
  helmRim: hexRgba("#222a24"),
  helmStrap: hexRgba("#1d2329"),
  nvg: hexRgba("#3b434f"),
  nvgHi: hexRgba("#748090"),
  amber: hexRgba("#e0a43a"),
  amberHi: hexRgba("#fff0b0"),
  visorDark: hexRgba("#1c222a"),
  visorRim: hexRgba("#37414d"),
  cyan: hexRgba("#6fe0e6"),
  cyanLo: hexRgba("#3a9aa4"),
  cyanHi: hexRgba("#e8ffff"),
  impRim: hexRgba("#2a2f3a"),
  impMid: hexRgba("#585d6b"),
  impHi: hexRgba("#828b9c"),
  bagDark: hexRgba("#223834"),
  bagMid: hexRgba("#36564f"),
  bagHi: hexRgba("#4d756c"),
  beltDark: hexRgba("#1b2129"),
  beltHi: hexRgba("#36414f"),
  gripDark: hexRgba("#35313c"),
  gripHi: hexRgba("#565060"),
  steelLo: hexRgba("#667382"),
  steelMid: hexRgba("#8f9eac"),
  steelHi: hexRgba("#c8d6e4"),
  smgDark: hexRgba("#242830"),
  smgBody: hexRgba("#3d434e"),
  smgRail: hexRgba("#8692a0"),
};

function isSkinRgb(r: number, g: number, b: number, a: number): boolean {
  return a > 200 && r > g * 1.1 && r - b > 22 && r > 86;
}

class CellBuf {
  constructor(
    private readonly data: Uint8ClampedArray,
    private readonly orig: Uint8ClampedArray,
    private readonly sheetW: number,
    private readonly x0: number,
    private readonly marked: Uint8Array
  ) {}

  inBounds(lx: number, ly: number): boolean {
    return lx >= 0 && lx < CELL_W && ly >= 0 && ly < CELL_H;
  }

  private idx(lx: number, ly: number): number {
    return (ly * this.sheetW + this.x0 + lx) * 4;
  }

  origAlpha(lx: number, ly: number): number {
    if (!this.inBounds(lx, ly)) return 0;
    return this.orig[this.idx(lx, ly) + 3];
  }

  origSkin(lx: number, ly: number): boolean {
    if (!this.inBounds(lx, ly)) return false;
    const i = this.idx(lx, ly);
    return isSkinRgb(this.orig[i], this.orig[i + 1], this.orig[i + 2], this.orig[i + 3]);
  }

  origCyan(lx: number, ly: number): boolean {
    if (!this.inBounds(lx, ly)) return false;
    const i = this.idx(lx, ly);
    return this.orig[i + 3] >= 128 && this.orig[i + 2] > this.orig[i] + 25 && this.orig[i + 1] > 110;
  }

  origSteel(lx: number, ly: number): boolean {
    if (!this.inBounds(lx, ly)) return false;
    const i = this.idx(lx, ly);
    const r = this.orig[i], g = this.orig[i + 1], b = this.orig[i + 2], a = this.orig[i + 3];
    if (a < 180 || isSkinRgb(r, g, b, a)) return false;
    const lum = (r + g + b) / 3;
    return lum >= 68 && Math.abs(r - b) <= 22;
  }

  set(lx: number, ly: number, col: RGBA, markOutline = true): void {
    const px = Math.round(lx), py = Math.round(ly);
    if (!this.inBounds(px, py)) return;
    const i = this.idx(px, py);
    this.data[i] = col[0];
    this.data[i + 1] = col[1];
    this.data[i + 2] = col[2];
    this.data[i + 3] = 255;
    if (markOutline) this.marked[py * CELL_W + px] = 1;
  }

  clear(lx: number, ly: number): void {
    const px = Math.round(lx), py = Math.round(ly);
    if (!this.inBounds(px, py)) return;
    const i = this.idx(px, py);
    this.data[i] = 0;
    this.data[i + 1] = 0;
    this.data[i + 2] = 0;
    this.data[i + 3] = 0;
  }

  restoreOrig(lx: number, ly: number): void {
    const px = Math.round(lx), py = Math.round(ly);
    if (!this.inBounds(px, py)) return;
    const i = this.idx(px, py);
    this.data[i] = this.orig[i];
    this.data[i + 1] = this.orig[i + 1];
    this.data[i + 2] = this.orig[i + 2];
    this.data[i + 3] = this.orig[i + 3] > 128 ? 255 : 0;
  }

  outlineMarked(): void {
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
    for (let y = 0; y < CELL_H; y++) {
      for (let x = 0; x < CELL_W; x++) {
        if (!this.marked[y * CELL_W + x]) continue;
        for (const [dx, dy] of dirs) {
          const nx = x + dx, ny = y + dy;
          if (!this.inBounds(nx, ny)) continue;
          const i = this.idx(nx, ny);
          if (this.data[i + 3] === 0) {
            this.data[i] = INK[0];
            this.data[i + 1] = INK[1];
            this.data[i + 2] = INK[2];
            this.data[i + 3] = 255;
          }
        }
      }
    }
    this.marked.fill(0);
  }
}

/* ---------------- ОТДЕЛЬНЫЕ ПРЕДМЕТЫ ВНУТРИ КАДРА ---------------- */

function stripBuiltInWeapons(buf: CellBuf, cls: SheetClass, s: FrameGearSpec, weapon: string | null | undefined): void {
  if (!weapon || s.skipWeapon) return;
  // Раннер с монтировкой носит её за спиной и сохраняет свой пистолет в руке
  if (cls === "runner" && weapon === "crowbar") return;
  if (weapon === "smg" && s.skipSmg && cls !== "runner") return;
  if (weapon === "crowbar" && s.skipCrowbar) return;
  if (s.stripRects) {
    for (const [x1, y1, x2, y2] of s.stripRects) {
      for (let y = y1; y <= y2; y++) {
        for (let x = x1; x <= x2; x++) {
          buf.clear(x, y);
        }
      }
    }
  }
  if (s.stripCyanWhip) {
    for (let y = 45; y <= 79; y++) {
      for (let x = 44; x <= 142; x++) {
        if (x >= 115 && y >= 45 && y <= 75) {
          if (buf.origAlpha(x, y) > 0) buf.clear(x, y);
        } else if (x >= 97 && y >= 57 && y <= 75 && !buf.origSkin(x, y)) {
          if (buf.origAlpha(x, y) > 0) buf.clear(x, y);
        } else if (y >= 60 && y <= 78 && buf.origCyan(x, y)) {
          buf.clear(x, y);
        }
      }
    }
  }
}

function drawHipBag(buf: CellBuf, cls: SheetClass, s: FrameGearSpec): void {
  const big = cls === "hulk";
  const bw = big ? 5 : 4;
  const bh = big ? 5 : 5;
  const bx = Math.round(s.hipX - Math.floor(bw / 2));
  const by = Math.round(s.hipY - 2);

  // Аккуратный набедренный ремешок по контуру штанов/бедра
  for (const sy of [by + 1, by + bh - 2]) {
    for (let x = bx - 1; x <= bx + bw; x++) {
      if (buf.origAlpha(x, sy) < 128) continue;
      if (x >= s.handX - 3 && x <= s.handX + 3 && Math.abs(sy - s.handY) <= 4) continue;
      if (big && buf.origSteel(x, sy)) continue;
      buf.set(x, sy, C.beltDark, false);
    }
  }

  for (let dy = 0; dy < bh; dy++) {
    for (let dx = 0; dx < bw; dx++) {
      if (dy === bh - 1 && (dx === 0 || dx === bw - 1)) continue;
      const px = bx + dx, py = by + dy;
      if (px >= s.handX - 3 && px <= s.handX + 3 && Math.abs(py - s.handY) <= 4 && (buf.origSkin(px, py) || (big && buf.origSteel(px, py)))) continue;
      let col = C.bagMid;
      if (dy === 0) col = C.bagHi;
      else if (dy === 1) col = C.bagMid;
      else if (dy === bh - 1 || dx === 0) col = C.bagDark;
      buf.set(px, py, col, true);
    }
  }
  buf.set(bx + Math.floor(bw / 2), by + 1, C.amber, true);
  buf.set(bx + 1, by + bh - 2, C.cyan, true);
  buf.outlineMarked();
}

function drawChestImplant(buf: CellBuf, cls: SheetClass, s: FrameGearSpec): void {
  const big = cls === "hulk";
  const iw = big ? 7 : 5;
  const ih = big ? 6 : 5;
  const ix = Math.round(s.chestX - Math.floor(iw / 2));
  const iy = Math.round(s.chestY - Math.floor(ih / 2));

  for (let dy = 0; dy < ih; dy++) {
    for (let dx = 0; dx < iw; dx++) {
      if ((dy === 0 || dy === ih - 1) && (dx === 0 || dx === iw - 1)) continue;
      const px = ix + dx, py = iy + dy;
      if (buf.origAlpha(px, py) < 128) continue;
      if (px >= s.handX - 3 && px <= s.handX + 3 && Math.abs(py - s.handY) <= 4) continue;
      if (big && buf.origSteel(px, py)) continue;
      const border = dy === 0 || dy === ih - 1 || dx === 0 || dx === iw - 1;
      buf.set(px, py, border ? C.impRim : dy === 1 ? C.impHi : C.impMid, false);
    }
  }
  const cx = Math.round(s.chestX), cy = Math.round(s.chestY);
  if (buf.origAlpha(cx, cy) >= 128 && !(big && buf.origSteel(cx, cy))) {
    buf.set(cx, cy, C.amber, false);
    if (big && buf.origAlpha(cx - 1, cy) >= 128 && !buf.origSteel(cx - 1, cy)) buf.set(cx - 1, cy, C.amberHi, false);
    else if (buf.origAlpha(cx, cy - 1) >= 128 && !(big && buf.origSteel(cx, cy - 1))) buf.set(cx, cy - 1, C.amberHi, false);
  }
  if (buf.origAlpha(ix - 1, cy) >= 128 && !(big && buf.origSteel(ix - 1, cy))) buf.set(ix - 1, cy, C.cyanLo, false);
  if (buf.origAlpha(ix + iw, cy) >= 128 && !(big && buf.origSteel(ix + iw, cy))) buf.set(ix + iw, cy, C.cyan, false);
}

function drawVisor(buf: CellBuf, cls: SheetClass, s: FrameGearSpec): void {
  const wide = cls === "hulk" ? 1 : 0;
  const tilt = s.headTilt ? (s.headTilt * Math.PI) / 180 : 0;
  const sinT = Math.sin(tilt);
  // Линза строго на линии глаз (eyeY) по передней ширине лица, дужка к виску только по голове
  const lensL = -2 - wide;
  const lensR = 3 + wide;
  const strapL = -5 - wide;

  for (let dx = strapL; dx <= lensR; dx++) {
    const dyShift = Math.round(dx * sinT * 0.45);
    const px = Math.round(s.headCx + dx);
    const cy = Math.round(s.eyeY + dyShift);

    if (dx < lensL) {
      if (buf.origAlpha(px, cy) >= 128) {
        if (cls === "cutter" && s.hairLeftEdge !== undefined && px < s.hairLeftEdge - 1) continue;
        buf.set(px, cy, C.visorRim, false);
      }
      continue;
    }

    // Правый край линзы не выносим дальше +1px от живого контура лица
    if (dx >= lensR && buf.origAlpha(px - 1, cy) < 128 && buf.origAlpha(px - 1, cy + 1) < 128) {
      continue;
    }

    buf.set(px, cy - 1, C.visorDark, true);
    const isGlint = dx >= 0 && dx <= 1;
    buf.set(px, cy, isGlint ? C.cyanHi : C.cyan, true);
    buf.set(px, cy + 1, dx === lensL || dx === lensR ? C.visorRim : C.visorDark, true);
  }
  buf.outlineMarked();
}

function drawHelmet(buf: CellBuf, cls: SheetClass, s: FrameGearSpec): void {
  const tilt = s.headTilt ? (s.headTilt * Math.PI) / 180 : 0;
  const sinT = Math.sin(tilt);
  const browY = Math.round(s.eyeY - 3);
  const maxHalfW = cls === "hulk" ? 7 : 6;
  const searchL = s.hairLeftEdge !== undefined ? Math.max(s.headCx - 12, s.hairLeftEdge) : s.headCx - 12;
  const searchR = s.headCx + 8;

  // Измеряем реальный контур черепа на уровне лба (browY-1..browY), чтобы шлем сидел строго по голове
  let skullL = 999;
  let skullR = -1;
  for (const sy of [browY - 1, browY]) {
    let runL = -1, runR = -1, curL = -1;
    for (let x = searchL; x <= searchR; x++) {
      if (buf.origAlpha(x, sy) >= 128) {
        if (curL < 0) curL = x;
      } else if (curL >= 0) {
        if (x - 1 - curL > runR - runL) {
          runL = curL;
          runR = x - 1;
        }
        curL = -1;
      }
    }
    if (curL >= 0 && searchR - curL > runR - runL) {
      runL = curL;
      runR = searchR;
    }
    if (runR >= runL && runR - runL >= 6) {
      if (runL < skullL) skullL = runL;
      if (runR > skullR) skullR = runR;
    }
  }
  if (skullR < skullL) {
    skullL = Math.round(s.headCx - maxHalfW - 1);
    skullR = Math.round(s.headCx + maxHalfW - 3);
  }
  // Для Раннера причёска шире черепа — подрезаем по анатомической ширине головы
  if (skullR - skullL > maxHalfW * 2) {
    skullL = Math.max(skullL, skullR - maxHalfW * 2);
  }

  const domeCx = Math.round((skullL + skullR) / 2);
  const halfW = Math.max(4, Math.min(maxHalfW, Math.round((skullR - skullL) / 2)));
  const domeH = cls === "hulk" ? 7 : 6;
  const crownY = Math.max(2, cls === "runner" ? browY - 6 : Math.min(s.topY, browY - domeH));

  if (cls === "runner") {
    for (let py = Math.max(1, s.topY - 2); py < crownY + 2; py++) {
      for (let dx = -halfW - 4; dx <= halfW + 2; dx++) {
        buf.clear(domeCx + dx, py);
      }
    }
  }

  const effH = Math.max(5, browY - crownY);
  for (let py = crownY; py <= browY + 2; py++) {
    const r = py - crownY;
    const u = Math.max(0.18, Math.min(1, (r + 0.6) / (effH + 0.6)));
    const tiltShift = Math.round((browY - py) * sinT * 0.45);
    const ellipW = Math.max(2, Math.round(halfW * Math.sqrt(1 - (1 - u) * (1 - u))));

    let minDx = -ellipW;
    let maxDx = ellipW;
    if (py === browY + 1) {
      // Затылочный вырез под ухо сзади, лицо спереди открыто
      minDx = -halfW;
      maxDx = -1;
    } else if (py === browY + 2) {
      minDx = -halfW + 1;
      maxDx = -2;
    }

    for (let dx = minDx; dx <= maxDx; dx++) {
      const px = Math.round(domeCx + dx + tiltShift);
      if (cls === "cutter" && s.hairLeftEdge !== undefined && px < s.hairLeftEdge - 1 && r >= 2) continue;

      let col = C.helmMid;
      if (r <= 2 && dx >= -1 && dx <= Math.max(1, maxDx - 1)) col = C.helmHi;
      else if (dx <= minDx + 1) col = C.helmLo;
      if (py === browY && dx >= -1) col = C.helmRim;
      if (py > browY) col = dx === minDx ? C.helmLo : C.helmRim;
      buf.set(px, py, col, true);
    }
  }

  // Миниатюрный кронштейн ПНВ на переднем скате купола и амбер-маркер сбоку
  const nvgY = crownY + 2;
  const nvgR = Math.round(halfW * Math.sqrt(1 - (1 - 2.6 / (effH + 0.6)) ** 2));
  const nvgShift = Math.round((effH - 2) * sinT * 0.45);
  const nvgX = Math.round(domeCx + Math.max(1, nvgR - 2) + nvgShift);
  buf.set(nvgX, nvgY, C.nvg, true);
  buf.set(nvgX + 1, nvgY, C.nvgHi, true);
  buf.set(Math.round(domeCx - Math.max(2, halfW - 2)), browY - 1, C.amber, true);

  buf.outlineMarked();
}

function inStripRects(s: FrameGearSpec, px: number, py: number): boolean {
  if (!s.stripRects) return false;
  for (const [x1, y1, x2, y2] of s.stripRects) {
    if (px >= x1 && px <= x2 && py >= y1 && py <= y2) return true;
  }
  return false;
}

function restoreGrippingFingers(buf: CellBuf, cls: SheetClass, s: FrameGearSpec, rad = 2.6, minY = -999): void {
  const r2 = rad * rad;
  const x0 = Math.floor(s.handX - rad - 1), x1 = Math.ceil(s.handX + rad + 1);
  const y0 = Math.max(minY, Math.floor(s.handY - rad - 1)), y1 = Math.ceil(s.handY + rad + 1);
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      if (inStripRects(s, px, py)) continue;
      const dx = px - s.handX, dy = py - s.handY;
      if (dx * dx + dy * dy > r2) continue;
      if (buf.origSkin(px, py) || (cls === "hulk" && buf.origSteel(px, py))) {
        buf.restoreOrig(px, py);
      }
    }
  }
}

function drawRotatedSprite(
  buf: CellBuf,
  ax: number,
  ay: number,
  angDeg: number,
  localPixels: readonly [number, number, RGBA][],
  behindBody = false
): void {
  const rad = (angDeg * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);

  let minU = 999, maxU = -999, minV = 999, maxV = -999;
  const map = new Map<number, RGBA>();
  for (const [u, v, col] of localPixels) {
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
    map.set((v + 64) * 128 + (u + 64), col);
  }

  const rBound = Math.ceil(Math.hypot(Math.max(Math.abs(minU), Math.abs(maxU)), Math.max(Math.abs(minV), Math.abs(maxV)))) + 2;
  for (let dy = -rBound; dy <= rBound; dy++) {
    for (let dx = -rBound; dx <= rBound; dx++) {
      const u = Math.round(dx * cos + dy * sin);
      const v = Math.round(-dx * sin + dy * cos);
      if (u < minU || u > maxU || v < minV || v > maxV) continue;
      const col = map.get((v + 64) * 128 + (u + 64));
      if (col) {
        const px = Math.round(ax + dx), py = Math.round(ay + dy);
        if (behindBody && buf.origAlpha(px, py) >= 128) continue;
        buf.set(px, py, col, true);
      }
    }
  }
  buf.outlineMarked();
}

const CROWBAR_PIXELS: readonly [number, number, RGBA][] = (() => {
  const list: [number, number, RGBA][] = [];
  // Пятка-гвоздодёр сзади
  list.push([-3, 0, C.steelMid], [-3, 1, C.steelLo]);
  // Компактная прорезиненная рукоять
  for (let u = -2; u <= 1; u++) {
    list.push([u, 0, C.gripHi]);
    list.push([u, 1, C.gripDark]);
  }
  // Кованый стальной стержень монтировки
  for (let u = 2; u <= 9; u++) {
    list.push([u, 0, u >= 4 && u <= 6 ? C.steelHi : C.steelMid]);
    list.push([u, 1, C.steelLo]);
  }
  // Компактная шок-катушка от дверного замка
  list.push([7, 0, C.cyan], [7, 1, C.cyanLo], [8, 0, C.cyan], [8, 1, C.cyanLo]);
  // Изогнутый стальной крюк-лапа монтировки
  list.push([10, 0, C.steelMid], [10, -1, C.steelHi]);
  list.push([11, -1, C.steelMid], [11, -2, C.steelHi]);
  list.push([12, -2, C.steelHi], [12, -1, C.steelLo]);
  return list;
})();

const SMG_PIXELS: readonly [number, number, RGBA][] = (() => {
  const list: [number, number, RGBA][] = [];
  for (let u = -2; u <= 7; u++) {
    list.push([u, -4, C.smgRail]);
    list.push([u, -3, C.smgBody]);
    list.push([u, -2, C.smgBody]);
    list.push([u, -1, C.smgDark]);
  }
  for (let v = 0; v <= 2; v++) {
    list.push([-1, v, C.smgDark], [0, v, C.smgBody], [1, v, C.smgDark]);
  }
  for (let v = 0; v <= 3; v++) {
    const sh = Math.floor(v / 2);
    list.push([3 + sh, v, C.smgDark], [4 + sh, v, C.smgBody]);
  }
  list.push([2, -5, C.amber], [3, -5, C.amberHi]);
  list.push([8, -3, C.steelLo], [9, -3, C.steelHi], [10, -3, C.steelMid], [8, -2, C.smgDark], [9, -2, C.steelLo], [10, -2, C.steelLo]);
  return list;
})();

function drawRunnerBackCrowbar(buf: CellBuf, s: FrameGearSpec): void {
  const shoulderY = Math.round(s.chestY - 7);
  let backX = s.chestX - 11;
  for (let x = Math.max(20, s.chestX - 26); x < s.chestX; x++) {
    if (buf.origAlpha(x, shoulderY) >= 128) {
      backX = x;
      break;
    }
  }
  // Монтировка за спиной: рукоять уходит за плечо/куртку, изогнутый крюк и шок-катушка торчат сверху за левым плечом
  drawRotatedSprite(buf, backX + 3, shoulderY + 3, -128, CROWBAR_PIXELS, true);
}

function drawWeapon(buf: CellBuf, cls: SheetClass, s: FrameGearSpec, weapon: string): void {
  if (cls === "runner" && weapon === "crowbar") {
    drawRunnerBackCrowbar(buf, s);
    return;
  }
  if (s.skipWeapon) return;
  if (weapon === "smg" && s.skipSmg && cls !== "runner") return;
  if (weapon === "crowbar" && s.skipCrowbar) return;

  const behind = !!s.handBehind;
  if (weapon === "crowbar") {
    drawRotatedSprite(buf, s.handX, s.handY, s.handAng, CROWBAR_PIXELS, behind);
    if (!behind) restoreGrippingFingers(buf, cls, s, cls === "hulk" ? 3.0 : 2.5);
  } else if (weapon === "smg") {
    const ang = s.skipSmg
      ? 0
      : behind && s.handAng > 85
      ? 58
      : Math.max(-14, Math.min(34, s.handAng * 0.45));
    const gx = cls === "hulk" && s.handAng < -30 ? s.handX + 1 : s.handX;
    drawRotatedSprite(buf, gx, s.handY + 1, ang, SMG_PIXELS, behind);
    // Пальцы обхватывают только нижнюю рукоятку ПП, не перекрывая ствол и ствольную коробку сверху
    if (!behind) restoreGrippingFingers(buf, cls, s, cls === "hulk" ? 2.1 : 2.0, s.handY);
  }
}

/* -------------------- ГЛАВНЫЙ ПРОХОД ПО АТЛАСУ -------------------- */
export function equipCacheKey(eqi?: SheetEquipState | null): string {
  if (!eqi) return "0:0:0:0";
  return `${eqi.head || 0}:${eqi.weapon || 0}:${eqi.neck || 0}:${eqi.body || 0}`;
}

export function applySheetEquipment(
  data: Uint8ClampedArray,
  sheetW: number,
  sheetH: number,
  cls: SheetClass,
  kind: SheetAtlasKind,
  eqi?: SheetEquipState | null
): void {
  if (!eqi || (!eqi.head && !eqi.weapon && !eqi.neck && !eqi.body)) return;
  if (sheetH < CELL_H || sheetW < CELL_W) return;

  const orig = new Uint8ClampedArray(data);
  const frames = Math.floor(sheetW / CELL_W);
  const marked = new Uint8Array(CELL_W * CELL_H);

  for (let f = 0; f < frames; f++) {
    const spec = getFrameGearSpec(cls, kind, f);
    if (spec.skipGear) continue;

    marked.fill(0);
    const buf = new CellBuf(data, orig, sheetW, f * CELL_W, marked);

    stripBuiltInWeapons(buf, cls, spec, eqi.weapon);

    if (eqi.body === "nano") {
      drawHipBag(buf, cls, spec);
    }

    if (eqi.neck === "scanner") {
      drawChestImplant(buf, cls, spec);
    }

    if (eqi.head === "helm") {
      drawHelmet(buf, cls, spec);
    } else if (eqi.head === "visor") {
      drawVisor(buf, cls, spec);
    }

    if (eqi.weapon === "crowbar" || eqi.weapon === "smg") {
      drawWeapon(buf, cls, spec, eqi.weapon);
    }
  }
}
