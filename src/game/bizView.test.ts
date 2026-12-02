import test from "node:test";
import assert from "node:assert/strict";
import { BIZ_ORDER, BIZ_PLOTS, STREET_H, STREET_W, hitTestBizPlot, pointInPoly } from "./art/bizStreet.ts";
import { BIZ_POP_AT, bizCamera, bizShape, camAt, clipPolyToRect, placePopup, polyPath } from "./art/bizView.ts";

const SCREENS: Array<[number, number]> = [[1920, 1080], [1366, 768], [1280, 720], [2560, 1080], [3440, 1440], [3840, 1080], [1100, 800], [1024, 768], [1600, 1200], [1280, 1024]];

test("PC street view always spans the full screen width and never leaves gaps", () => {
  for (const [vw, vh] of SCREENS) {
    const c = bizCamera(vw, vh);
    assert.ok(c.w >= vw - 1e-6, `${vw}×${vh}: street is at least as wide as the screen`);
    assert.ok(Math.abs(c.w / c.h - STREET_W / STREET_H) < 1e-9, "aspect ratio is preserved");
    // в любом положении камеры улица перекрывает экран по ширине
    for (const u of [0, 0.5, 1]) {
      const p = camAt(c, u, 0.5);
      assert.ok(p.x <= 1e-6 && p.x + c.w >= vw - 1e-6, `${vw}×${vh} u=${u}: no side gaps`);
    }
    // если улица ниже экрана — она целиком видна; если выше — камера может её двигать, но края не открывает
    if (c.h <= vh) assert.ok(c.minY >= 0 && c.minY + c.h <= vh + 1e-6, `${vw}×${vh}: street fits vertically`);
    else for (const v of [0, 1]) { const p = camAt(c, 0.5, v); assert.ok(p.y <= 1e-6 && p.y + c.h >= vh - 1e-6, `${vw}×${vh}: no vertical gaps`); }
  }
});

test("typical 16:9 screen shows (almost) the whole street, not a zoomed-in crop", () => {
  const c = bizCamera(1920, 1080);
  assert.ok(c.w / 1920 <= 1.12, "at most ~12% horizontal overflow on 16:9");
  assert.ok(c.h / 1080 >= 0.74, "street fills most of the screen height");
  const mid = camAt(c, 0.5, 0.5), left = camAt(c, 0, 0.5), right = camAt(c, 1, 0.5);
  assert.ok(left.x > mid.x && mid.x > right.x, "pointer to the right → camera shows the right part");
});

test("building shape = zone clipped to its plot; centre belongs to it and hover hit-test agrees", () => {
  for (const id of BIZ_ORDER) {
    const P = bizShape(id), plot = BIZ_PLOTS.find((p) => p.id === id)!;
    assert.ok(P.length >= 3, `${id}: shape is a polygon`);
    for (const [x, y] of P) {
      assert.ok(x >= plot.x - 1e-6 && x <= plot.x + plot.w + 1e-6 && y >= plot.y - 1e-6 && y <= plot.y + plot.h + 1e-6, `${id}: vertex inside plot`);
    }
    assert.ok(pointInPoly(plot.x + plot.w / 2, plot.y + plot.h / 2, P), `${id}: plot centre is inside the highlighted shape`);
    assert.ok(polyPath(P).startsWith("M") && polyPath(P).endsWith("Z"));
  }
  // подсветка совпадает с наведением: точка внутри формы ⇔ курсор попадает в это здание
  let checked = 0;
  for (let y = 3; y < STREET_H; y += 19) for (let x = 3; x < STREET_W; x += 23) {
    const hit = hitTestBizPlot(x / STREET_W, y / STREET_H);
    const inside = BIZ_ORDER.filter((id) => pointInPoly(x, y, bizShape(id)));
    if (hit) assert.deepEqual(inside, [hit], `point ${x},${y}: hit ${hit} but shapes say ${inside}`);
    else assert.equal(inside.length, 0, `point ${x},${y}: no hit but inside ${inside}`);
    checked++;
  }
  assert.ok(checked > 1000);
  const sq = clipPolyToRect([[0, 0], [10, 0], [10, 10], [0, 10]], 5, 5, 20, 20);
  const xs = sq.map((p) => p[0]), ys = sq.map((p) => p[1]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [5, 10, 5, 10]);
});

test("building popup opens under the building and always stays fully on screen", () => {
  for (const [vw, vh] of SCREENS) {
    const cam = bizCamera(vw, vh), size = { w: 350, h: 230 };
    for (const u of [0, 0.5, 1]) for (const id of BIZ_ORDER) {
      const c = camAt(cam, u, 0.5), [ax, ay] = BIZ_POP_AT[id];
      const anchor = { x: c.x + ax * cam.s, y: c.y + ay * cam.s };
      const p = placePopup(anchor, size, { w: vw, h: vh }, { top: 64, bottom: 74, side: 14, gap: 12 });
      assert.ok(p.left >= 14 && p.left + size.w <= vw - 14, `${vw}×${vh} ${id} u=${u}: horizontally on screen`);
      assert.ok(p.top >= 64 && p.top + size.h <= vh - 74 + 1e-6, `${vw}×${vh} ${id} u=${u}: vertically on screen`);
      assert.ok(p.caret >= 22 && p.caret <= size.w - 22, "caret stays on the popup");
    }
  }
  // когда места хватает, окно висит прямо под зданием, по центру
  const p = placePopup({ x: 700, y: 500 }, { w: 300, h: 200 }, { w: 1920, h: 1080 });
  assert.equal(p.left, 550);
  assert.equal(p.top, 510);
  assert.equal(p.caret, 150);
});
