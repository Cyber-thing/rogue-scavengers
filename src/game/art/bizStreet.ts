/* ======================================================================
   УЛИЦА БИЗНЕСОВ: геометрия экрана «Улучшить Свалку».

   Сцена — это один кадр улицы в четырёх состояниях (картинки s1…s4, 1979×794):
     Lv.0 → s1 (всё закрыто), Lv.1 → s2, Lv.2 → s3 (вывески «LV.2»), Lv.3 → s4 (вывески «LV.3»).
   Каждое здание «владеет» своей зоной кадра и показывает в ней картинку СВОЕГО уровня,
   поэтому здания прокачиваются независимо друг от друга.

   Все координаты — в пикселях исходной картинки (STREET_W × STREET_H).
   Файл намеренно не импортирует картинки, чтобы его можно было гонять в node:test.
   ====================================================================== */

export const STREET_W = 1979;
export const STREET_H = 794;
export const BIZ_ORDER = ["laundry", "clinic", "pawn", "noodle"] as const;
export type BizId = (typeof BIZ_ORDER)[number];
export type Pt = [number, number];

/** Сколько уровней у здания (0 = закрыто) и сколько у нас картинок: s1…s4 */
export const BIZ_MAX_LEVEL = 3;
export const BIZ_STAGES = BIZ_MAX_LEVEL + 1;

export interface BizPlotRect {
  id: BizId;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Рамка здания: по ней рисуются «уголки» при наведении и режется глитч-эффект. */
export const BIZ_PLOTS: BizPlotRect[] = [
  { id: "laundry", x: 170, y: 0, w: 450, h: 680 },
  { id: "clinic", x: 600, y: 0, w: 470, h: 680 },
  { id: "pawn", x: 1090, y: 100, w: 600, h: 580 },
  { id: "noodle", x: 1380, y: 395, w: 599, h: 399 },
];

/** Зоны кадра (разбиение без дыр). Швы — по тихим местам между зданиями. */
export const SEAM_LAUNDRY_CLINIC = 606;
export const SEAM_CLINIC_PAWN = 1072;
export const BIZ_ZONES: Record<BizId, Pt[]> = {
  laundry: [[0, 0], [SEAM_LAUNDRY_CLINIC, 0], [SEAM_LAUNDRY_CLINIC, STREET_H], [0, STREET_H]],
  clinic: [[SEAM_LAUNDRY_CLINIC, 0], [SEAM_CLINIC_PAWN, 0], [SEAM_CLINIC_PAWN, STREET_H], [SEAM_LAUNDRY_CLINIC, STREET_H]],
  pawn: [[SEAM_CLINIC_PAWN, 0], [STREET_W, 0], [STREET_W, 395], [1690, 395], [1690, 470], [1515, 470], [1515, 612], [1380, 612], [1380, STREET_H], [SEAM_CLINIC_PAWN, STREET_H]],
  noodle: [[1690, 395], [STREET_W, 395], [STREET_W, STREET_H], [1380, STREET_H], [1380, 612], [1515, 612], [1515, 470], [1690, 470]],
};

/** Куда «стекает» провод от здания к его окошку (доля ширины кадра). */
export const BIZ_WIRE_X: Record<BizId, number> = { laundry: 0.2, clinic: 0.42, pawn: 0.7, noodle: 0.86 };

export function pointInPoly(x: number, y: number, P: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Какому зданию принадлежит точка кадра (в пикселях картинки). */
export function zoneAt(x: number, y: number): BizId {
  for (const id of BIZ_ORDER) if (pointInPoly(x, y, BIZ_ZONES[id])) return id;
  return x < SEAM_LAUNDRY_CLINIC ? "laundry" : "noodle";
}

/** Попадание курсора (нормированные 0..1 координаты кадра) в здание. */
export function hitTestBizPlot(normX: number, normY: number): BizId | null {
  const px = normX * STREET_W;
  const py = normY * STREET_H;
  const id = zoneAt(px, py);
  const p = BIZ_PLOTS.find((q) => q.id === id)!;
  return px >= p.x && px <= p.x + p.w && py >= p.y && py <= p.y + p.h ? id : null;
}

export interface BizVisualSummary {
  active: boolean;
  floors: number;
  hasNeonSign: boolean;
  hasUpperFloor: boolean;
  hasStreetProp: boolean;
  hasRooftopHolo: boolean;
  /** индекс картинки (0 → s1 … 3 → s4) */
  image: number;
  /** подпись «LV.n» на вывесках (с Lv.2) */
  levelBadge: boolean;
}

export function describeBizStage(lv: number): BizVisualSummary {
  const l = Math.max(0, Math.min(BIZ_MAX_LEVEL, Math.floor(lv)));
  return {
    active: l >= 1,
    floors: l >= 2 ? 2 : 1,
    hasNeonSign: l >= 1,
    hasUpperFloor: l >= 2,
    hasStreetProp: l >= 2,
    hasRooftopHolo: l >= 3,
    image: l,
    levelBadge: l >= 2,
  };
}
