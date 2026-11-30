/* ======================================================================
   ЧИСТАЯ ЛОГИКА СПРАЙТ-ЛИСТОВ ДЛЯ БОЙЦОВ БАНДЫ (rat, hulk, runner, cutter)
   Кадры 8-кадрового атласа (148×112, стопы в (74, 104)):
   0: idle | 1..3: walk stride A / mid / B | 4: windup / loot | 5: strike | 6: hurt | 7: down
   ====================================================================== */

export const SHEET_CELL_W = 148;
export const SHEET_CELL_H = 112;
export const SHEET_ANCHOR_X = 74;
export const SHEET_ANCHOR_Y = 104;
export const SHEET_FRAMES = 8;
export const SHEET_WALK_FRAMES = 8;

export const SHEET_CLASSES = ["rat", "hulk", "runner", "cutter"] as const;
export type SheetClass = (typeof SHEET_CLASSES)[number];
export type SheetAtlasKind = "main" | "walk" | "run" | "shoot";

export const RUNNER_SPRINT_SPD = 68;

export function isSheetClass(cls: string): cls is SheetClass {
  return (SHEET_CLASSES as readonly string[]).includes(cls);
}

export function hasDedicatedWalkSheet(cls: string): boolean {
  return isSheetClass(cls);
}

export function walkRateOf(cls: string, slowWalk = false): number {
  if (cls === "hulk") return 6.4;
  if (cls === "cutter") return 8.0;
  if (cls === "runner") return slowWalk ? 8.2 : 14.2;
  return 9.2;
}

const WALK_SEQ = [1, 2, 3, 2] as const;

export interface SheetFramePose {
  frame: number;
  bobY: number;
  lungeX: number;
  atlasKind?: SheetAtlasKind;
}

function selectWalkPose(u: any): SheetFramePose {
  if (hasDedicatedWalkSheet(u.cls)) {
    const isRunner = u.cls === "runner";
    const sprinting = isRunner && (u.moveSpd ?? 38) >= RUNNER_SPRINT_SPD;
    const rate = walkRateOf(u.cls, isRunner && !sprinting);
    const idx = ((Math.floor((u.anim || 0) * rate) % SHEET_WALK_FRAMES) + SHEET_WALK_FRAMES) % SHEET_WALK_FRAMES;
    return { frame: idx, bobY: 0, lungeX: 0, atlasKind: sprinting ? "run" : "walk" };
  }
  const idx = Math.floor((u.anim || 0) * 6) % WALK_SEQ.length;
  return { frame: WALK_SEQ[idx], bobY: 0, lungeX: 0, atlasKind: "main" };
}

export function selectSheetFrame(u: any, t: number): SheetFramePose {
  const st = u.state || "idle";
  if (u.dead || st === "down") {
    const dt = u.downT ?? 1;
    return { frame: dt < 0.14 ? 6 : 7, bobY: 0, lungeX: 0, atlasKind: "main" };
  }
  if (st === "hurt") {
    return { frame: 6, bobY: 0, lungeX: -1, atlasKind: "main" };
  }
  if (st === "attack") {
    const dur = Math.max(0.12, u.atkDur || 0.36);
    const p = Math.max(0, Math.min(1, (u.st || 0) / dur));
    if (u.cls === "runner") {
      return {
        frame: p < 0.22 ? 0 : 5,
        bobY: 0,
        lungeX: p >= 0.22 && p < 0.65 ? -1 : 0,
        atlasKind: "main",
      };
    }
    if (u.eqi?.weapon === "smg") {
      return {
        frame: p < 0.28 ? 0 : 1,
        bobY: 0,
        lungeX: p >= 0.28 && p < 0.65 ? -1 : 0,
        atlasKind: "shoot",
      };
    }
    const windup = p < 0.28;
    return {
      frame: windup ? 4 : 5,
      bobY: 0,
      lungeX: windup ? -1 : p < 0.72 ? (u.cls === "hulk" ? 3 : 2) : 1,
      atlasKind: "main",
    };
  }
  if (st === "loot") {
    if (u.moving) return selectWalkPose(u);
    const bob = Math.sin(t * 9 + (u.id || 0)) > 0.35 ? 1 : 0;
    return { frame: 4, bobY: bob, lungeX: 0, atlasKind: "main" };
  }
  if (u.moving) {
    return selectWalkPose(u);
  }
  const breathe = Math.sin(t * 3.6 + (u.id || 0) * 1.7) > 0.48 ? 1 : 0;
  return { frame: 0, bobY: breathe, lungeX: 0, atlasKind: "main" };
}

/* Точные координаты дула оружия (логические единицы: x-смещение вперёд, z-высота от земли) */
export function muzzleOriginOf(u: any): { dx: number; z: number } {
  if (u && u.team === 0) {
    if (u.cls === "runner") return { dx: 32.25, z: 46.1 };
    if (u.cls === "rat") return { dx: 30.0, z: 41.6 };
    if (u.cls === "hulk") return { dx: 38.25, z: 48.0 };
    if (u.cls === "cutter") return { dx: 27.0, z: 41.6 };
  }
  if (u && u.team === 1 && u.type === "trooper") return { dx: 24, z: 34 };
  return { dx: 20, z: 24 };
}

export interface SheetGearAnchors {
  topY: number;
  headCx: number;
  eyeY: number;
  neckY: number;
  /* центр груди: сюда крепится имплант */
  chestCx: number;
  chestY: number;
  /* бедро: сюда крепится сумка */
  hipX: number;
  hipY: number;
  /* сдвиг шлема по вертикали (капюшон/причёска) */
  helmDy: number;
  /* кисть, в которой оружие, и угол (градусы, 0 = вперёд, -90 = вверх, +90 = вниз) */
  handX: number;
  handY: number;
  handAng: number;
  skipGear: boolean;
  skipSmg: boolean;
}

/* Опорные точки, измеренные по PNG-атласам (клетка 148×112):
   [topY, headCx] — запасные значения (в игре голова определяется по пикселям спрайта). */
type RawFrameAnchor = readonly [number, number];
const HEAD_TABLES: Record<SheetClass, Record<SheetAtlasKind, readonly RawFrameAnchor[]>> = {
  rat: {
    main: [[27, 75], [27, 75], [26, 75], [27, 75], [40, 80], [29, 84], [27, 62], [75, 62]],
    walk: [[27, 76], [28, 76], [29, 77], [28, 76], [27, 76], [28, 76], [28, 77], [28, 76]],
    run: [[27, 76]],
    shoot: [[28, 72], [28, 70]],
  },
  hulk: {
    main: [[17, 82], [17, 82], [17, 82], [17, 82], [21, 83], [18, 97], [13, 69], [68, 67]],
    walk: [[17, 80], [18, 79], [21, 79], [22, 80], [17, 80], [17, 80], [17, 79], [18, 80]],
    run: [[17, 80]],
    shoot: [[17, 75], [17, 74]],
  },
  runner: {
    main: [[27, 79], [25, 82], [25, 84], [25, 82], [29, 82], [24, 84], [25, 86], [74, 88]],
    walk: [[27, 79], [29, 79], [26, 80], [25, 80], [24, 80], [23, 80], [24, 80], [26, 80]],
    run: [[27, 82], [27, 82], [22, 82], [27, 82], [27, 80], [27, 80], [22, 80], [27, 80]],
    shoot: [[24, 84]],
  },
  cutter: {
    main: [[27, 73], [26, 73], [26, 73], [27, 74], [37, 80], [33, 88], [31, 62], [72, 85]],
    walk: [[27, 74], [26, 74], [27, 74], [26, 74], [27, 74], [27, 74], [27, 74], [26, 74]],
    run: [[27, 74]],
    shoot: [[33, 70], [33, 69]],
  },
};

/* Кисть для оружия: [x, y, угол] на каждый кадр (проверено по кадрам вручную) */
type Hand = readonly [number, number, number];
const HAND_TABLES: Record<SheetClass, Record<SheetAtlasKind, readonly Hand[]>> = {
  rat: {
    main: [[89, 47, -72], [91, 60, 30], [92, 60, 30], [91, 60, 30], [92, 80, -40], [110, 48, -12], [90, 60, 50], [109, 88, 0]],
    walk: [[93, 68, 45], [91, 55, -40], [93, 54, -40], [92, 69, 45], [91, 69, 45], [96, 55, -40], [94, 52, -40], [89, 69, 45]],
    run: [[91, 66, 30]],
    shoot: [[114, 47, 0], [112, 47, 0]],
  },
  hulk: {
    main: [[103, 45, -72], [100, 62, 30], [101, 63, 30], [104, 62, 30], [99, 56, -65], [121, 41, -18], [102, 65, 60], [113, 86, 0]],
    walk: [[100, 66, 40], [87, 58, -8], [94, 57, -8], [100, 70, 40], [102, 66, 40], [102, 66, 40], [100, 45, -72], [98, 68, 40]],
    run: [[100, 66, 40]],
    shoot: [[125, 39, 0], [123, 39, 0]],
  },
  runner: {
    main: [[92, 66, 20], [91, 56, -10], [92, 56, -10], [92, 56, -10], [92, 55, -5], [94, 42, 0], [80, 66, 60], [109, 86, 0]],
    walk: [[93, 67, 25], [95, 68, 25], [94, 67, 25], [91, 67, 25], [87, 64, 25], [88, 65, 25], [89, 65, 25], [91, 67, 25]],
    run: [[98, 55, -55], [98, 56, -55], [98, 51, -55], [99, 56, -55], [90, 67, 40], [96, 57, -55], [97, 46, -60], [97, 47, -60]],
    shoot: [[125, 43, 0]],
  },
  cutter: {
    main: [[90, 64, 72], [90, 64, 60], [90, 64, 60], [90, 64, 60], [84, 74, -25], [101, 49, -22], [93, 57, 35], [113, 89, 0]],
    walk: [[82, 62, 25], [83, 60, 25], [85, 59, 25], [85, 59, 25], [88, 69, 62], [90, 68, 62], [91, 66, 62], [89, 66, 62]],
    run: [[88, 69, 62]],
    shoot: [[105, 49, 0], [107, 49, 0]],
  },
};

/* Смещения от макушки: глаза, центр груди, бедро (по классам) */
const BODY_OFF: Record<SheetClass, { eye: number; chest: number; hip: number; hipDx: number; chestDx: number; helmDy: number }> = {
  rat: { eye: 12, chest: 22, hip: 43, hipDx: -7, chestDx: 0, helmDy: -2 },
  hulk: { eye: 11, chest: 26, hip: 52, hipDx: -7, chestDx: 0, helmDy: 0 },
  runner: { eye: 10, chest: 24, hip: 45, hipDx: -8, chestDx: 0, helmDy: 0 },
  cutter: { eye: 12, chest: 24, hip: 44, hipDx: -3, chestDx: 5, helmDy: -3 },
};

export function getSheetGearAnchors(
  cls: SheetClass,
  atlasKind: SheetAtlasKind,
  frame: number,
  detected?: { topY: number; headCx: number } | null
): SheetGearAnchors {
  const kind = HEAD_TABLES[cls][atlasKind] ? atlasKind : "main";
  const hl = HEAD_TABLES[cls][kind];
  const idx = Math.max(0, Math.min(hl.length - 1, frame | 0));
  const hands = HAND_TABLES[cls][kind];
  const [handX, handY, handAng] = hands[Math.max(0, Math.min(hands.length - 1, frame | 0))];
  const topY = detected ? detected.topY : hl[idx][0];
  const headCx = detected ? detected.headCx : hl[idx][1];
  const off = BODY_OFF[cls];
  const isHulk = cls === "hulk";
  const chestCx = headCx - 3 + off.chestDx;
  return {
    topY,
    headCx,
    eyeY: topY + off.eye,
    neckY: topY + (isHulk ? 15 : 13),
    chestCx,
    chestY: topY + off.chest,
    hipX: headCx + off.hipDx - 1,
    hipY: topY + off.hip,
    helmDy: off.helmDy,
    handX,
    handY,
    handAng,
    skipGear: atlasKind === "main" && idx === 7,
    skipSmg: atlasKind === "shoot" || (cls === "runner" && atlasKind === "main" && idx === 5),
  };
}

/* Перекраска одежды по вариантам палитры (0 = оригинал как на портрете, 1..3 = альт. куртки/броня) */
/* Белая майка Громилы: перекрашиваем только тёмные пиксели торса, а контур (рядом с кожей,
   металлом руки и пустотой) оставляем тёмным, чтобы форма не расплывалась. */
function whitenHulkTank(data: Uint8ClampedArray, kind: SheetAtlasKind): void {
  const H = SHEET_CELL_H;
  const W = Math.floor(data.length / 4 / H);
  const frames = Math.floor(W / SHEET_CELL_W);
  const at = (x: number, y: number) => (y * W + x) * 4;
  const isSkin = (i: number) => data[i] > data[i + 1] * 1.12 && data[i] - data[i + 2] > 24 && data[i] > 90;
  const isDark = (i: number) => data[i + 3] > 200 && data[i] < 64 && data[i + 1] < 66 && data[i + 2] < 70 && !isSkin(i);
  const out = new Uint8ClampedArray(data);
  for (let f = 0; f < frames; f++) {
    if (kind === "main" && f === 7) continue;
    for (let y = 29; y <= 62; y++) {
      for (let lx = 0; lx < SHEET_CELL_W; lx++) {
        const x = f * SHEET_CELL_W + lx;
        const i = at(x, y);
        if (!isDark(i)) continue;
        let edge = false;
        for (let dy = -2; dy <= 2 && !edge; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const near = Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) { if (near) { edge = true; break; } continue; }
            const j = at(nx, ny);
            const lum = (data[j] + data[j + 1] + data[j + 2]) / 3;
            const metal = data[j + 3] >= 200 && lum > 72;
            if (metal || (near && (data[j + 3] < 200 || isSkin(j)))) { edge = true; break; }
          }
        }
        if (edge) continue;
        const l = (data[i] + data[i + 1] + data[i + 2]) / 3;
        const t = Math.max(0, Math.min(1, l / 38));
        out[i] = Math.round(138 + 108 * t);
        out[i + 1] = Math.round(144 + 104 * t);
        out[i + 2] = Math.round(156 + 98 * t);
      }
    }
  }
  data.set(out);
}

export function recolorAtlasPixels(data: Uint8ClampedArray, cls: SheetClass, variant: number, flash: boolean, kind: SheetAtlasKind = "main"): void {
  const v = ((variant | 0) % 4 + 4) % 4;
  if (!flash && v === 0) return;
  if (!flash && cls === "hulk" && v === 1) {
    whitenHulkTank(data, kind);
    return;
  }

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    if (flash) {
      data[i] = 246;
      data[i + 1] = 238;
      data[i + 2] = 224;
      continue;
    }

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const maxc = Math.max(r, g, b);
    const minc = Math.min(r, g, b);
    const lum = (r + g + b) / 3;

    // Защищаем тёмные контуры и совсем белые блики
    if (lum < 36 || lum > 235) continue;

    if (cls === "cutter") {
      // Куртка Куттер ярко-малиновая: r заметно выше g и b (кожа имеет g ~ 0.68*r и сюда не попадает)
      if (r > g * 1.48 && r > b * 1.48 && r > 55) {
        if (v === 1) { data[i] = Math.round(b * 0.9); data[i + 1] = Math.round(g * 1.35 + 24); data[i + 2] = Math.min(255, Math.round(r * 1.05)); } // кобальт
        else if (v === 2) { data[i] = Math.round(r * 0.78); data[i + 1] = Math.round(g * 0.95); data[i + 2] = Math.min(255, Math.round(r * 0.92)); } // фиолет
        else if (v === 3) { data[i] = Math.round(g * 1.05); data[i + 1] = Math.min(255, Math.round(r * 0.85)); data[i + 2] = Math.round(r * 0.65); } // изумруд
      }
    } else if (cls === "runner") {
      // Куртка Раннера бирюзово-тёмная: g и b выше r, но не светящийся циановый глаз
      if (b > r + 10 && g > r + 6 && lum < 145) {
        if (v === 1) { data[i] = Math.min(255, Math.round(b * 1.12)); data[i + 1] = Math.round(r * 1.05); data[i + 2] = Math.round(r * 1.1); } // тёмно-бордовый
        else if (v === 2) { data[i] = Math.min(255, Math.round(b * 1.15)); data[i + 1] = Math.round(g * 0.92); data[i + 2] = Math.round(r * 0.95); } // охра-песок
        else if (v === 3) { data[i] = Math.round(g * 0.82); data[i + 1] = Math.round(r * 1.05); data[i + 2] = Math.min(255, Math.round(b * 1.15)); } // индиго
      }
    } else if (cls === "rat") {
      // Оливково-хаки жилет и штаны Крысы (без тёплой кожи, у кожи r - b > 26 и r > g + 16)
      const isSkin = r > g + 14 && r - b > 28 && lum > 85;
      if (!isSkin && maxc - minc >= 4 && g >= b && lum < 165) {
        if (v === 1) { data[i] = Math.round(r * 0.72); data[i + 1] = Math.round(g * 0.86); data[i + 2] = Math.min(255, Math.round(r * 1.16)); } // стальной синий
        else if (v === 2) { data[i] = Math.min(255, Math.round(r * 1.18)); data[i + 1] = Math.round(g * 0.66); data[i + 2] = Math.round(b * 0.72); } // ржавый кирпич
        else if (v === 3) { data[i] = Math.round(r * 0.92); data[i + 1] = Math.min(255, Math.round(g * 1.08)); data[i + 2] = Math.round(b * 0.85); } // хвойный
      }
    } else if (cls === "hulk") {
      // Тёмная майка и штаны Громилы (не трогаем тёплую кожу и светлую сталь руки)
      const isCloth = lum >= 36 && lum <= 84 && maxc - minc <= 18 && b >= r - 2;
      if (isCloth) {
        if (v === 1) { data[i] = Math.min(255, r + 24); data[i + 1] = g; data[i + 2] = Math.max(0, b - 4); } // бордовая
        else if (v === 2) { data[i] = Math.max(0, r - 4); data[i + 1] = Math.min(255, g + 18); data[i + 2] = Math.max(0, b - 4); } // армейский хаки
        else if (v === 3) { data[i] = Math.max(0, r - 4); data[i + 1] = Math.min(255, g + 10); data[i + 2] = Math.min(255, b + 28); } // тёмно-синий
      }
    }
  }
}
