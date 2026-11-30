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
    recolorAtlasPixels(id.data, cls, v, flash, useKind);
    ctx.putImageData(id, 0, 0);
  }
  atlasCache.set(key, cv);
  return cv;
}

/* -------------------- 16-БИТНЫЕ СПРАЙТЫ ЭКИПИРОВКИ --------------------
   Шлем/визор — на голове, имплант — в центре груди, нано-сумка — на бедре (на штанах),
   оружие — в кисти (спрайт повёрнут под позу руки в каждом кадре). */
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
    // Каска по размеру головы: купол + козырёк, посажена на лоб
    spr = makeGearSprite(16, 11, 8, 9, (p) => {
      p.paint(polyM([[1, 8], [2, 4], [5, 1], [11, 1], [14, 4], [15, 8], [12, 6], [4, 6]]), ramp("#566a5a"), { spec: true });
      p.paint(polyM([[2, 6], [14, 6], [14, 9], [11, 10], [5, 10], [2, 8]]), ramp("#3a4a40"));
      p.rect(7, 0, 3, 1, "#2a2e34");
      p.rect(3, 2, 1, 3, "#6a7280");
      p.rect(5, 7, 7, 1, "#14181c");
      p.dot(13, 6, "#e0a43a");
    });
  } else if (key === "visor") {
    // Узкая полоса поверх глаз
    spr = makeGearSprite(14, 6, 6, 2, (p) => {
      p.paint(polyM([[1, 1], [12, 1], [13, 4], [2, 4]]), ramp("#232a32"));
      p.rect(3, 2, 8, 1, "#6fe0e6");
      p.rect(4, 2, 3, 1, "#e8ffff");
      p.rect(0, 2, 2, 2, "#3a4048");
    });
  } else if (key === "implant" || key === "implant_hulk") {
    // Скан-имплант: небольшая пластина в центре груди с янтарной линзой
    const big = key === "implant_hulk";
    const w = big ? 11 : 9;
    const h = big ? 9 : 8;
    const cx = (w - 1) / 2;
    const cy = (h - 1) / 2;
    spr = makeGearSprite(w, h, Math.floor(w / 2), Math.floor(h / 2), (p) => {
      p.paint(ellM(cx + 0.5, cy + 0.5, w / 2 - 0.5, h / 2 - 0.5), ramp("#5a5662"), { spec: true });
      p.paint(ellM(cx + 0.5, cy + 0.5, w / 2 - 2.2, h / 2 - 2.2), ramp("#2a2830"), { rim: false });
      p.rect(Math.floor(cx), Math.floor(cy), 2, 2, "#e0a43a");
      p.dot(Math.floor(cx), Math.floor(cy), "#fff0b0");
      p.dot(1, Math.floor(cy), "#6fe0e6");
      p.dot(w - 2, Math.floor(cy), "#6fe0e6");
    });
  } else if (key === "pouch" || key === "pouch_hulk") {
    // Нано-сумка: набедренный подсумок на ремне
    const big = key === "pouch_hulk";
    const w = big ? 13 : 10;
    const h = big ? 12 : 9;
    spr = makeGearSprite(w, h, Math.floor(w / 2), Math.floor(h / 2), (p) => {
      p.paint(rectM(1, 1, w - 2, h - 1), ramp("#33504a"), { spec: true });
      p.paint(polyM([[1, 1], [w - 1, 1], [w - 1, Math.floor(h / 2)], [Math.floor(w / 2), Math.floor(h / 2) + 1], [1, Math.floor(h / 2)]]), ramp("#456a62"));
      p.rect(0, 1, w, 1, "#222930");
      p.dot(Math.floor(w / 2), Math.floor(h / 2), "#d9a23a");
      p.rect(2, h - 3, w - 4, 1, "#6fd6d0");
      p.dot(2, Math.floor(h / 2) + 1, "#9ff4ff");
    });
  } else if (key === "crowbar") {
    // Рукоять слева (в кисти), стержень вправо, крюк с катушкой на конце
    spr = makeGearSprite(25, 10, 3, 5, (p) => {
      p.paint(capM(2, 5, 8, 5, 2.0, 2.0), ramp("#3a3640"));
      p.paint(capM(8, 5, 19, 5, 1.6, 1.5), ramp("#8f9eac"), { spec: true });
      p.paint(capM(19, 5, 22, 2, 1.5, 1.3), ramp("#8f9eac"));
      p.dot(12, 4, "#6fe0e6");
      p.dot(15, 6, "#6fe0e6");
      p.dot(22, 1, "#e8ffff");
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

function stampGear(g: CanvasRenderingContext2D, key: string, x: number, y: number, ox: number, oy: number, angDeg = 0) {
  const spr = getGearSprite(key);
  if (!spr) return;
  g.save();
  g.translate(Math.round(ox + x), Math.round(oy + y));
  if (angDeg) g.rotate((angDeg * Math.PI) / 180);
  g.drawImage(spr.canvas, -spr.ax, -spr.ay);
  g.restore();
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
  const isHulk = cls === "hulk";

  // Нано-сумка на бедре (на штанах), а не на груди
  if (eqi.body === "nano") {
    stampGear(g, isHulk ? "pouch_hulk" : "pouch", a.hipX, a.hipY, ox, oy);
  }
  // Скан-имплант — строго в центре груди
  if (eqi.neck === "scanner") {
    stampGear(g, isHulk ? "implant_hulk" : "implant", a.chestCx, a.chestY, ox, oy);
  }
  // Головные уборы: шлем — на голове, визор — на глазах
  if (eqi.head === "helm") {
    stampGear(g, "helm", a.headCx + 1, a.eyeY - 3 + a.helmDy, ox, oy);
  } else if (eqi.head === "visor") {
    stampGear(g, "visor", a.headCx + 2, a.eyeY, ox, oy);
  }
  // Оружие — в кисти, развёрнуто по позе руки
  if (eqi.weapon === "crowbar") {
    stampGear(g, "crowbar", a.handX, a.handY, ox, oy, a.handAng);
  } else if (eqi.weapon === "smg" && !a.skipSmg) {
    const ang = Math.max(-15, Math.min(25, a.handAng * 0.3));
    stampGear(g, "smg", a.handX - 1, a.handY, ox, oy, ang);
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
