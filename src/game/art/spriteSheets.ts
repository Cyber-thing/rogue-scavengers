/* ======================================================================
   БРАУЗЕРНЫЙ КЭШ PNG-АТЛАСОВ ДЛЯ БОЙЦОВ БАНДЫ (rat, hulk, runner, cutter)
   Экипировка (шлем, визор, скан-имплант, нано-сумка, монтировка, ПП)
   встраивается прямо в пиксели кэшированных атласов через applySheetEquipment.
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
import { SheetEquipState, applySheetEquipment, equipCacheKey } from "./sheetGear";
import {
  SHEET_ANCHOR_X,
  SHEET_ANCHOR_Y,
  SHEET_CELL_H,
  SHEET_CELL_W,
  SheetAtlasKind,
  SheetClass,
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

function hasAnyEquip(eqi?: SheetEquipState | null): boolean {
  return !!(eqi && (eqi.head || eqi.weapon || eqi.neck || eqi.body));
}

function getAtlasCanvas(
  cls: SheetClass,
  variant: number,
  flash: boolean,
  kind: SheetAtlasKind = "main",
  eqi?: SheetEquipState | null
): HTMLCanvasElement | null {
  const { useKind } = resolveAtlasUrl(cls, kind);
  const img = ensureLoaded(cls, useKind);
  if (!img) return null;
  const v = ((variant | 0) % 4 + 4) % 4;
  const eqKey = equipCacheKey(eqi);
  const key = `${cls}_${useKind}_${v}_${flash ? 1 : 0}_${eqKey}`;
  const cached = atlasCache.get(key);
  if (cached) return cached;

  const cv = document.createElement("canvas");
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const ctx = cv.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  const equipped = hasAnyEquip(eqi);
  if (flash || v !== 0 || equipped) {
    const id = ctx.getImageData(0, 0, cv.width, cv.height);
    if (v !== 0) {
      recolorAtlasPixels(id.data, cls, v, false, useKind);
    }
    if (equipped) {
      applySheetEquipment(id.data, cv.width, cv.height, cls, useKind, eqi);
    }
    if (flash) {
      recolorAtlasPixels(id.data, cls, v, true, useKind);
    }
    ctx.putImageData(id, 0, 0);
  }
  atlasCache.set(key, cv);
  return cv;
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
  const atlas = getAtlasCanvas(u.cls, u.variant || 0, (u.flash || 0) > 0, useKind, u.eqi);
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
  g.restore();
  return true;
}

export function drawSheetGhost(g: CanvasRenderingContext2D, gh: any, sx: number, sy: number): boolean {
  if (!gh || !gh.cls || !isSheetClass(gh.cls)) return false;
  const atlas = getAtlasCanvas(gh.cls, gh.variant || 0, true, gh.sheetKind || "main", gh.eqi);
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
  const atlas = getAtlasCanvas(u.cls, u.variant || 0, (u.flash || 0) > 0, useKind, u.eqi);
  if (!atlas) return false;

  // Крупный план из кадра стойки/действия в карточке 56×80
  const srcW = 68;
  const srcH = 96;
  const cropLeft = SHEET_ANCHOR_X - Math.floor(srcW / 2);
  const srcX = useFrame * SHEET_CELL_W + cropLeft;
  const srcY = Math.max(0, SHEET_ANCHOR_Y - (u.cls === "hulk" ? 94 : 86) + bobY);
  g.drawImage(atlas, srcX, srcY, srcW, srcH, 0, 0, w, h);
  return true;
}
