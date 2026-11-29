/* ======================================================================
   БРАУЗЕРНЫЙ КЭШ PNG-АТЛАСОВ ДЛЯ БОЙЦОВ БАНДЫ (rat, hulk, runner, cutter)
   + 16-БИТНЫЕ ОВЕРЛЕИ ЭКИПИРОВКИ (шлем, визор, сканер, нано, монтировка, ПП)
   ====================================================================== */
import ratSheetUrl from "../../assets/sprites/rat.png";
import ratWalkSheetUrl from "../../assets/sprites/rat_walk.png";
import ratShootSheetUrl from "../../assets/sprites/rat_shoot.png";
import hulkSheetUrl from "../../assets/sprites/hulk.png";
import hulkWalkSheetUrl from "../../assets/sprites/hulk_walk.png";
import hulkShootSheetUrl from "../../assets/sprites/hulk_shoot.png";
import runnerSheetUrl from "../../assets/sprites/runner.png";
import runnerWalkSheetUrl from "../../assets/sprites/runner_walk.png";
import runnerRunSheetUrl from "../../assets/sprites/runner_run.png";
import cutterSheetUrl from "../../assets/sprites/cutter.png";
import cutterWalkSheetUrl from "../../assets/sprites/cutter_walk.png";
import cutterShootSheetUrl from "../../assets/sprites/cutter_shoot.png";
import { Px, capM, ellM, polyM, ramp, rectM } from "./px";
import {
  SHEET_ANCHOR_X,
  SHEET_ANCHOR_Y,
  SHEET_CELL_H,
  SHEET_CELL_W,
  SheetAtlasKind,
  SheetClass,
  getSheetGearAnchors,
  isSheetClass,
  recolorAtlasPixels,
  selectSheetFrame,
} from "./sheetLogic";

const URLS: Record<SheetClass, string> = {
  rat: ratSheetUrl,
  hulk: hulkSheetUrl,
  runner: runnerSheetUrl,
  cutter: cutterSheetUrl,
};

const WALK_URLS: Partial<Record<SheetClass, string>> = {
  rat: ratWalkSheetUrl,
  hulk: hulkWalkSheetUrl,
  runner: runnerWalkSheetUrl,
  cutter: cutterWalkSheetUrl,
};

const RUN_URLS: Partial<Record<SheetClass, string>> = {
  runner: runnerRunSheetUrl,
};

const SHOOT_URLS: Partial<Record<SheetClass, string>> = {
  rat: ratShootSheetUrl,
  hulk: hulkShootSheetUrl,
  cutter: cutterShootSheetUrl,
};

const rawImages: Record<string, HTMLImageElement> = {};
const atlasCache = new Map<string, HTMLCanvasElement>();

function resolveAtlasUrl(cls: SheetClass, kind: SheetAtlasKind): { useKind: SheetAtlasKind; url: string } {
  if (kind === "run" && RUN_URLS[cls]) return { useKind: "run", url: RUN_URLS[cls]! };
  if (kind === "walk" && WALK_URLS[cls]) return { useKind: "walk", url: WALK_URLS[cls]! };
  if (kind === "shoot" && SHOOT_URLS[cls]) return { useKind: "shoot", url: SHOOT_URLS[cls]! };
  return { useKind: "main", url: URLS[cls] };
}

function ensureLoaded(cls: SheetClass, kind: SheetAtlasKind = "main"): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  const { useKind, url } = resolveAtlasUrl(cls, kind);
  const imgKey = `${cls}:${useKind}`;
  let img = rawImages[imgKey];
  if (!img) {
    img = new Image();
    img.src = url;
    rawImages[imgKey] = img;
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

// Предзагружаем все листы сразу при старте приложения
if (typeof Image !== "undefined") {
  for (const cls of Object.keys(URLS) as SheetClass[]) {
    ensureLoaded(cls, "main");
    if (WALK_URLS[cls]) ensureLoaded(cls, "walk");
    if (RUN_URLS[cls]) ensureLoaded(cls, "run");
    if (SHOOT_URLS[cls]) ensureLoaded(cls, "shoot");
  }
}

function getAtlasCanvas(
  cls: SheetClass,
  variant: number,
  flash: boolean,
  kind: SheetAtlasKind = "main"
): HTMLCanvasElement | null {
  const { useKind } = resolveAtlasUrl(cls, kind);
  const img = ensureLoaded(cls, useKind);
  if (!img) return null;
  const v = ((variant | 0) % 4 + 4) % 4;
  const key = `${cls}_${useKind}_${v}_${flash ? 1 : 0}`;
  const cached = atlasCache.get(key);
  if (cached) return cached;

  const cv = document.createElement("canvas");
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const ctx = cv.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  if (flash || v !== 0) {
    const id = ctx.getImageData(0, 0, cv.width, cv.height);
    recolorAtlasPixels(id.data, cls, v, flash);
    ctx.putImageData(id, 0, 0);
  }
  atlasCache.set(key, cv);
  return cv;
}

/* -------------------- 16-БИТНЫЕ СПРАЙТЫ ЭКИПИРОВКИ -------------------- */
interface GearSprite {
  canvas: HTMLCanvasElement;
  ax: number;
  ay: number;
}
const gearCache: Record<string, GearSprite> = {};

function makeGearSprite(w: number, h: number, ax: number, ay: number, fn: (p: Px) => void): GearSprite {
  const p = new Px(w, h);
  fn(p);
  p.outline("#0a0d12");
  return { canvas: p.toCanvas(), ax, ay };
}

function getGearSprite(key: string): GearSprite | null {
  if (typeof document === "undefined") return null;
  if (gearCache[key]) return gearCache[key];

  let spr: GearSprite | null = null;
  if (key === "helm") {
    spr = makeGearSprite(22, 15, 11, 7, (p) => {
      p.paint(polyM([[3, 10], [4, 5], [8, 2], [14, 2], [18, 5], [19, 10], [15, 8], [7, 8]]), ramp("#566a5a"), { spec: true });
      p.paint(polyM([[4, 8], [18, 8], [18, 12], [14, 13], [7, 13], [4, 11]]), ramp("#3a4a40"));
      p.rect(11, 1, 3, 2, "#2a2e34");
      p.rect(4, 1, 1, 5, "#6a7280");
      p.dot(16, 8, "#e0a43a");
      p.rect(10, 9, 7, 2, "#14181c");
      p.rect(11, 9, 5, 1, "#6fe0e6");
    });
  } else if (key === "visor") {
    spr = makeGearSprite(18, 8, 8, 3, (p) => {
      p.paint(polyM([[2, 2], [15, 2], [16, 6], [3, 6]]), ramp("#232a32"));
      p.rect(4, 3, 11, 2, "#6fe0e6");
      p.rect(5, 3, 4, 1, "#e8ffff");
      p.rect(2, 3, 2, 3, "#3a4048");
      p.dot(2, 4, "#6fe0e6");
    });
  } else if (key === "scanner") {
    spr = makeGearSprite(17, 12, 8, 4, (p) => {
      p.paint(ellM(8, 4, 6.5, 2.5), ramp("#4a4650"));
      p.paint(ellM(8, 4, 3.5, 1.2), ramp("#2a2830"), { rim: false });
      p.rect(8, 5, 2, 2, "#e0a43a");
      p.paint(ellM(9, 8, 2.5, 2.5), ramp("#d9a23a"));
      p.dot(9, 8, "#fff0b0");
    });
  } else if (key === "nano_std" || key === "nano_hulk") {
    const isHulk = key === "nano_hulk";
    const w = isHulk ? 28 : 20;
    const h = isHulk ? 23 : 19;
    const cx = Math.floor(w / 2);
    spr = makeGearSprite(w, h, cx, Math.floor(h / 2), (p) => {
      p.paint(
        polyM([
          [cx - (isHulk ? 6 : 5), 2],
          [cx + (isHulk ? 6 : 5), 2],
          [w - 2, 7],
          [w - 4, h - 2],
          [4, h - 2],
          [2, 7],
        ]),
        ramp("#2d3e4a"),
        { spec: true }
      );
      // Передняя бронепластина и плечевые накладки
      p.paint(polyM([[3, 6], [cx - 2, 4], [cx - 2, h - 5], [5, h - 4]]), ramp("#3f5564"));
      p.paint(polyM([[cx + 2, 4], [w - 3, 6], [w - 5, h - 4], [cx + 2, h - 5]]), ramp("#364957"));
      p.paint(ellM(cx, 3, isHulk ? 5 : 4, 2), ramp("#24303a"), { rim: false });
      // Центральная застёжка и тактический пояс
      p.rect(cx - 1, 5, 2, h - 8, "#182028");
      p.rect(4, h - 4, w - 8, 2, "#222930");
      p.dot(cx, h - 4, "#8a94a0");
      // Тонкие неоновые прожилки нано-волокна на груди и воротнике
      p.rect(5, 7, 3, 1, "#6fd6d0");
      p.rect(w - 8, 7, 3, 1, "#6fd6d0");
      p.dot(cx - 2, 5, "#9ff4ff");
      p.dot(cx + 2, 5, "#9ff4ff");
    });
  } else if (key === "crowbar") {
    spr = makeGearSprite(22, 22, 5, 16, (p) => {
      p.paint(capM(3, 18, 7, 14, 2.2, 2.2), ramp("#3a3640"));
      p.paint(capM(6, 15, 15, 6, 1.8, 1.7), ramp("#8f9eac"), { spec: true });
      p.paint(capM(15, 6, 19, 8, 1.5, 1.4), ramp("#8f9eac"));
      p.dot(19, 8, "#6fe0e6");
      p.dot(17, 4, "#6fe0e6");
      p.dot(19, 5, "#e8ffff");
    });
  } else if (key === "smg") {
    spr = makeGearSprite(22, 13, 6, 7, (p) => {
      p.paint(rectM(1, 3, 3, 3), ramp("#4a3a30"));
      p.paint(polyM([[3, 3], [16, 3], [17, 5], [17, 7], [3, 7]]), ramp("#3a3e46"));
      p.rect(4, 3, 12, 1, "#8a94a0");
      p.rect(17, 4, 3, 2, "#6a7280");
      p.paint(polyM([[5, 7], [8, 7], [7, 11], [5, 11]]), ramp("#24262c"));
      p.paint(polyM([[10, 7], [13, 7], [12, 11], [9, 11]]), ramp("#24262c"));
      p.dot(14, 4, "#e0a43a");
    });
  }

  if (spr) gearCache[key] = spr;
  return spr;
}

function stampGear(g: CanvasRenderingContext2D, key: string, x: number, y: number, ox: number, oy: number) {
  const spr = getGearSprite(key);
  if (!spr) return;
  g.drawImage(spr.canvas, Math.round(ox + x - spr.ax), Math.round(oy + y - spr.ay));
}

function drawSheetGear(
  g: CanvasRenderingContext2D,
  cls: SheetClass,
  kind: SheetAtlasKind,
  frame: number,
  eqi: { head?: string | null; weapon?: string | null; neck?: string | null; body?: string | null },
  ox: number,
  oy: number
) {
  const a = getSheetGearAnchors(cls, kind, frame);
  if (a.skipGear) return;

  if (eqi.body === "nano") {
    stampGear(g, cls === "hulk" ? "nano_hulk" : "nano_std", a.chestCx, a.chestY, ox, oy);
  }
  if (eqi.neck === "scanner") {
    stampGear(g, "scanner", a.chestCx + 1, a.neckY, ox, oy);
  }
  if (eqi.head === "helm") {
    stampGear(g, "helm", a.headCx + 1, a.topY + (cls === "runner" ? 6 : 5), ox, oy);
  } else if (eqi.head === "visor") {
    stampGear(g, "visor", a.headCx + 2, a.eyeY, ox, oy);
  }
  if (eqi.weapon === "crowbar") {
    stampGear(g, "crowbar", a.handX - 1, a.handY, ox, oy);
  } else if (eqi.weapon === "smg" && !a.skipSmg) {
    stampGear(g, "smg", a.handX - 2, a.handY, ox, oy);
  }
}

export function drawSheetUnit(
  g: CanvasRenderingContext2D,
  u: any,
  sx: number,
  sy: number,
  t: number
): boolean {
  if (!u || u.team !== 0 || !isSheetClass(u.cls)) return false;
  const { frame, bobY, lungeX, atlasKind } = selectSheetFrame(u, t);
  const { useKind } = resolveAtlasUrl(u.cls, atlasKind || "main");
  const atlas = getAtlasCanvas(u.cls, u.variant || 0, (u.flash || 0) > 0, useKind);
  if (!atlas) return false;

  const face = u.face >= 0 ? 1 : -1;
  g.save();
  g.translate(Math.round(sx + lungeX * face), Math.round(sy + 1 + bobY));
  if (face < 0) g.scale(-1, 1);
  g.drawImage(
    atlas,
    frame * SHEET_CELL_W,
    0,
    SHEET_CELL_W,
    SHEET_CELL_H,
    -SHEET_ANCHOR_X,
    -SHEET_ANCHOR_Y,
    SHEET_CELL_W,
    SHEET_CELL_H
  );
  if (u.eqi && (u.eqi.head || u.eqi.neck || u.eqi.body || u.eqi.weapon)) {
    drawSheetGear(g, u.cls, useKind, frame, u.eqi, -SHEET_ANCHOR_X, -SHEET_ANCHOR_Y);
  }
  g.restore();
  return true;
}

export function drawSheetGhost(g: CanvasRenderingContext2D, gh: any, sx: number, sy: number): boolean {
  if (!gh || !gh.cls || !isSheetClass(gh.cls)) return false;
  const atlas = getAtlasCanvas(gh.cls, gh.variant || 0, true, gh.sheetKind || "main");
  if (!atlas) return false;

  const frame = gh.sheetFrame ?? 0;
  const face = gh.face >= 0 ? 1 : -1;
  g.save();
  g.translate(Math.round(sx), Math.round(sy + 1));
  if (face < 0) g.scale(-1, 1);
  g.drawImage(
    atlas,
    frame * SHEET_CELL_W,
    0,
    SHEET_CELL_W,
    SHEET_CELL_H,
    -SHEET_ANCHOR_X,
    -SHEET_ANCHOR_Y,
    SHEET_CELL_W,
    SHEET_CELL_H
  );
  g.restore();
  return true;
}

export function drawSheetPortrait(
  g: CanvasRenderingContext2D,
  u: any,
  t: number,
  w: number,
  h: number
): boolean {
  if (!u || u.team !== 0 || !isSheetClass(u.cls)) return false;
  const { frame, bobY, atlasKind } = selectSheetFrame(u, t);
  const rawKind = atlasKind || "main";
  const wantKind: SheetAtlasKind = rawKind === "shoot" ? "shoot" : "main";
  const useFrame = rawKind === "walk" || rawKind === "run" || (rawKind === "main" && frame >= 1 && frame <= 3) ? 0 : frame;
  const { useKind } = resolveAtlasUrl(u.cls, wantKind);
  const atlas = getAtlasCanvas(u.cls, u.variant || 0, (u.flash || 0) > 0, useKind);
  if (!atlas) return false;

  // Крупный план из кадра стойки/действия в карточке 56×80
  const srcW = 68;
  const srcH = 96;
  const cropLeft = SHEET_ANCHOR_X - Math.floor(srcW / 2);
  const srcX = useFrame * SHEET_CELL_W + cropLeft;
  const srcY = Math.max(0, SHEET_ANCHOR_Y - (u.cls === "hulk" ? 94 : 86) + bobY);
  g.drawImage(atlas, srcX, srcY, srcW, srcH, 0, 0, w, h);

  if (u.eqi && (u.eqi.head || u.eqi.neck || u.eqi.body || u.eqi.weapon)) {
    g.save();
    g.scale(w / srcW, h / srcH);
    drawSheetGear(g, u.cls, useKind, useFrame, u.eqi, -cropLeft, -srcY);
    g.restore();
  }
  return true;
}
