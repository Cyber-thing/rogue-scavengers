/* ======================================================================
   ВИД «УЛУЧШИТЬ СВАЛКУ» ДЛЯ ПК: вся улица на весь экран.
   Чистая геометрия (без DOM и картинок), поэтому гоняется в node:test.

   • bizCamera()   — масштаб улицы и диапазон «камеры»: улица занимает весь экран по ширине
                     (при необходимости чуть крупнее — тогда камера плавно ездит за мышью);
                     оставшиеся полосы сверху/снизу достраивает размытый фон.
   • bizShape()    — реальная форма здания (зона ∩ рамка): ею подсвечиваем здание при наведении.
   • placePopup()  — где открыть окошко здания: под зданием, но всегда целиком в экране.
   ====================================================================== */
import { BIZ_PLOTS, BIZ_ZONES, STREET_H, STREET_W, type BizId, type Pt } from "./bizStreet";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface BizCam {
  /** пикселей экрана на пиксель картинки */
  s: number;
  /** размер улицы на экране */
  w: number;
  h: number;
  /** допустимый сдвиг улицы: x ∈ [minX, maxX], y ∈ [minY, maxY] (если улица меньше экрана — min = max = «центр») */
  minX: number; maxX: number; minY: number; maxY: number;
}

/** Улица чуть выше центра: сверху — шапка, снизу — окошко здания и панель зданий. */
export const CAM_TOP_BIAS = 0.4;

/** Насколько улица может быть крупнее «по ширине экрана»: на 16:9 — лёгкий запас для движения камеры, на узких окнах — больше. */
export function bizZoomCap(aspect: number) {
  return clamp(1.1 + (1.75 - aspect) * 0.5, 1.1, 1.3);
}

export function bizCamera(vw: number, vh: number): BizCam {
  const s0 = vw / STREET_W; // улица ровно по ширине экрана — ничего не обрезается
  const fill = (0.84 * vh) / STREET_H; // хотим, чтобы улица занимала хотя бы ~84% высоты…
  const s = Math.max(s0, Math.min(fill, s0 * bizZoomCap(vw / vh))); // …но не ценой сильной обрезки по бокам
  const w = STREET_W * s, h = STREET_H * s;
  const horiz = w >= vw, vert = h >= vh;
  return {
    s, w, h,
    minX: horiz ? vw - w : (vw - w) / 2, maxX: horiz ? 0 : (vw - w) / 2,
    minY: vert ? vh - h : (vh - h) * CAM_TOP_BIAS, maxY: vert ? 0 : (vh - h) * CAM_TOP_BIAS,
  };
}

/** Положение улицы для указателя (u, v ∈ 0..1): левый край экрана → видим левый край улицы, правый → правый. */
export function camAt(c: BizCam, u: number, v: number): { x: number; y: number } {
  const uu = clamp(u, 0, 1), vv = clamp(v, 0, 1);
  return { x: c.maxX + (c.minX - c.maxX) * uu, y: c.maxY + (c.minY - c.maxY) * vv };
}

/* ------------------------------ форма здания ------------------------------ */
/** Отсечение многоугольника выпуклым прямоугольником (Sutherland–Hodgman). */
export function clipPolyToRect(P: Pt[], x0: number, y0: number, x1: number, y1: number): Pt[] {
  const edges: Array<{ inside: (p: Pt) => boolean; cut: (a: Pt, b: Pt) => Pt }> = [
    { inside: (p) => p[0] >= x0, cut: (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])] },
    { inside: (p) => p[0] <= x1, cut: (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])] },
    { inside: (p) => p[1] >= y0, cut: (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0] },
    { inside: (p) => p[1] <= y1, cut: (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1] },
  ];
  let out = P;
  for (const e of edges) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
      if (e.inside(cur)) { if (!e.inside(prev)) out.push(e.cut(prev, cur)); out.push(cur); }
      else if (e.inside(prev)) out.push(e.cut(prev, cur));
    }
    if (!out.length) break;
  }
  return out;
}

/** То, что игрок считает «зданием»: зона здания, обрезанная его рамкой. По ней же работает наведение (hitTestBizPlot). */
export function bizShape(id: BizId): Pt[] {
  const p = BIZ_PLOTS.find((q) => q.id === id)!;
  return clipPolyToRect(BIZ_ZONES[id], p.x, p.y, p.x + p.w, p.y + p.h);
}

/** SVG-путь многоугольника в координатах картинки. */
export const polyPath = (P: Pt[]) => (P.length ? "M" + P.map(([x, y]) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join("L") + "Z" : "");

/* ------------------------------- окошко здания ------------------------------- */
/** Точка на картинке, под которой «висит» окошко: низ здания. */
export const BIZ_POP_AT: Record<BizId, Pt> = { laundry: [395, 600], clinic: [835, 615], pawn: [1390, 625], noodle: [1680, 725] };

export interface PopupPlace { left: number; top: number; caret: number }
export function placePopup(anchor: { x: number; y: number }, size: { w: number; h: number }, vp: { w: number; h: number }, m = { top: 64, bottom: 64, side: 14, gap: 10 }): PopupPlace {
  const left = clamp(anchor.x - size.w / 2, m.side, Math.max(m.side, vp.w - size.w - m.side));
  const maxTop = vp.h - m.bottom - size.h;
  const top = Math.max(m.top, Math.min(anchor.y + m.gap, maxTop));
  return { left, top, caret: clamp(anchor.x - left, 22, Math.max(22, size.w - 22)) };
}
