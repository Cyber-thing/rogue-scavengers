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
  chestCx: number;
  chestY: number;
  handX: number;
  handY: number;
  skipGear: boolean;
  skipSmg: boolean;
}

// Измеренные по PNG-атласам опорные точки: [topY, headCx, chestCx, handX, handY]
type RawFrameAnchor = readonly [number, number, number, number, number];
const GEAR_TABLES: Record<SheetClass, Record<SheetAtlasKind, readonly RawFrameAnchor[]>> = {
  rat: {
    main: [
      [27, 76, 77, 93, 51], [27, 77, 72, 91, 69], [26, 77, 73, 93, 67], [27, 76, 72, 92, 68],
      [40, 81, 73, 94, 75], [29, 86, 86, 118, 49], [27, 58, 65, 91, 61], [75, 62, 78, 109, 88],
    ],
    walk: [
      [27, 80, 74, 73, 66], [28, 78, 75, 91, 55], [29, 79, 74, 93, 53], [28, 80, 73, 73, 66],
      [27, 79, 73, 74, 66], [28, 78, 74, 64, 66], [28, 79, 74, 62, 65], [28, 79, 73, 69, 67],
    ],
    run: [
      [27, 80, 74, 91, 66],
    ],
    shoot: [
      [28, 72, 75, 114, 47], [28, 70, 73, 112, 47],
    ],
  },
  hulk: {
    main: [
      [17, 76, 77, 85, 56], [13, 76, 71, 105, 64], [13, 77, 71, 103, 64], [15, 77, 71, 106, 64],
      [12, 62, 73, 102, 58], [18, 89, 96, 136, 42], [13, 69, 70, 104, 63], [68, 67, 74, 114, 85],
    ],
    walk: [
      [17, 79, 74, 55, 67], [18, 76, 74, 88, 52], [21, 77, 75, 94, 55], [22, 79, 74, 58, 68],
      [17, 78, 74, 54, 67], [17, 78, 73, 53, 66], [17, 77, 75, 51, 65], [18, 78, 73, 56, 67],
    ],
    run: [
      [17, 79, 74, 55, 67],
    ],
    shoot: [
      [17, 67, 76, 125, 39], [17, 65, 74, 123, 39],
    ],
  },
  runner: {
    main: [
      [27, 80, 73, 99, 70], [25, 90, 83, 106, 50], [25, 88, 79, 101, 56], [25, 89, 81, 105, 54],
      [29, 84, 81, 101, 59], [24, 84, 88, 125, 43], [25, 86, 71, 96, 68], [74, 88, 81, 109, 86],
    ],
    walk: [
      [27, 82, 72, 96, 68], [29, 82, 73, 98, 69], [26, 83, 73, 96, 68], [25, 84, 73, 93, 68],
      [24, 83, 72, 91, 65], [23, 83, 72, 91, 66], [24, 83, 73, 92, 66], [26, 83, 72, 94, 68],
    ],
    run: [
      [27, 86, 76, 98, 57], [27, 86, 76, 98, 57], [22, 86, 76, 98, 52], [27, 86, 75, 98, 57],
      [27, 83, 73, 90, 62], [27, 83, 74, 95, 57], [22, 83, 75, 97, 48], [27, 83, 74, 98, 50],
    ],
    shoot: [
      [24, 84, 88, 125, 43],
    ],
  },
  cutter: {
    main: [
      [27, 70, 74, 66, 62], [26, 73, 74, 90, 64], [26, 72, 73, 90, 64], [27, 75, 76, 94, 61],
      [37, 80, 72, 89, 66], [33, 88, 90, 125, 55], [31, 62, 72, 92, 61], [72, 85, 66, 113, 89],
    ],
    walk: [
      [27, 74, 75, 74, 59], [26, 75, 76, 81, 58], [27, 75, 77, 84, 58], [26, 75, 76, 81, 58],
      [27, 74, 75, 62, 66], [27, 73, 74, 60, 66], [27, 73, 74, 60, 66], [26, 73, 74, 62, 66],
    ],
    run: [
      [27, 74, 75, 74, 59],
    ],
    shoot: [
      [33, 70, 71, 105, 49], [33, 69, 69, 107, 49],
    ],
  },
};

export function getSheetGearAnchors(cls: SheetClass, atlasKind: SheetAtlasKind, frame: number): SheetGearAnchors {
  const list = GEAR_TABLES[cls][atlasKind] || GEAR_TABLES[cls].main;
  const idx = Math.max(0, Math.min(list.length - 1, frame | 0));
  const [topY, headCx, chestCx, handX, handY] = list[idx];
  const isHulk = cls === "hulk";
  return {
    topY,
    headCx,
    eyeY: topY + (isHulk ? 9 : cls === "runner" ? 7 : 6),
    neckY: topY + (isHulk ? 15 : 13),
    chestCx,
    chestY: topY + (isHulk ? 28 : 23),
    handX,
    handY,
    skipGear: atlasKind === "main" && idx === 7,
    skipSmg: atlasKind === "shoot" || (cls === "runner" && atlasKind === "main" && idx === 5),
  };
}

/* Перекраска одежды по вариантам палитры (0 = оригинал как на портрете, 1..3 = альт. куртки/броня) */
export function recolorAtlasPixels(data: Uint8ClampedArray, cls: SheetClass, variant: number, flash: boolean): void {
  const v = ((variant | 0) % 4 + 4) % 4;
  if (!flash && v === 0) return;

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
