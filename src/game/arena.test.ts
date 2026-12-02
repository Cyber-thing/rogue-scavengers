import test from "node:test";
import assert from "node:assert/strict";
import { getCharMetrics, getPose, POSE_FRAMES, poseOf, SW, SH } from "./art/poses.ts";
import { drawChar, LOOKS, profileOf, CLASS_VARIANTS, CIV_LOOKS } from "./art/characters.ts";
import { Px } from "./art/px.ts";
import { BAL } from "./consts.ts";
import { BIZ, CLASSES, NAMES_F, NAMES_M } from "./content.ts";
import { getMenuIntroState, MENU_SUBTITLE, MENU_TIMING } from "./menuIntro.ts";
import { shopForIndoorUnit } from "./shopLogic.ts";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { BIZ_MAX_LEVEL, BIZ_ORDER, BIZ_PLOTS, BIZ_STAGES, BIZ_ZONES, STREET_H, STREET_W, describeBizStage, hitTestBizPlot, pointInPoly, zoneAt } from "./art/bizStreet.ts";
import {
  getSheetGearAnchors,
  hasDedicatedWalkSheet,
  isSheetClass,
  muzzleOriginOf,
  recolorAtlasPixels,
  RUNNER_SPRINT_SPD,
  selectSheetFrame,
  SHEET_CLASSES,
  SHEET_WALK_FRAMES,
  walkRateOf,
} from "./art/sheetLogic.ts";
import { applySheetEquipment } from "./art/sheetGear.ts";
import { propSprite } from "./art/props.ts";
import { G } from "./state.ts";
import { destroyItem } from "./economy.ts";

test("character proportions avoid oversized heads across all scales", () => {
  for (const scale of [0.78, 0.94, 1.0, 1.09, 1.14]) {
    const m = getCharMetrics(scale);
    assert.ok(m.headToBodyRatio <= 0.14, `expected realistic head-to-body ratio <= 0.14 for scale ${scale}, got ${m.headToBodyRatio}`);
    assert.ok(m.headToBodyRatio >= 0.10, `head ratio too tiny: ${m.headToBodyRatio}`);
  }
});

test("pose catalog provides high frame counts for smooth retro animation", () => {
  assert.ok(POSE_FRAMES.idle >= 8);
  assert.ok(POSE_FRAMES.walk >= 10);
  assert.ok(POSE_FRAMES.run >= 10);
  assert.ok(POSE_FRAMES.attack >= 6);
  assert.ok(POSE_FRAMES.down >= 5);
  assert.ok(POSE_FRAMES.loot >= 6);
  assert.ok(POSE_FRAMES.hurt >= 4);
  assert.ok(POSE_FRAMES.cower >= 4);
});

test("3/4 combat stances, smooth 10-frame walk, and two-hand combos work cleanly", () => {
  const idle = getPose("idle", 0);
  assert.ok(idle.twist >= 0.9, "idle stance must turn torso 3/4 toward viewer");
  assert.ok(idle.fT > 0 && idle.kT < 0, "combat stance spreads front and back legs");

  const walkFrames = Array.from({ length: POSE_FRAMES.walk }, (_, i) => getPose("walk", i));
  assert.notEqual(walkFrames[0].fT, walkFrames[4].fT);
  assert.notEqual(walkFrames[0].kT, walkFrames[4].kT);
  // Ensure hip bob stays gentle and continuous across frames (no abrupt vertical jumps)
  for (let i = 0; i < walkFrames.length; i++) {
    const next = walkFrames[(i + 1) % walkFrames.length];
    assert.ok(Math.abs(walkFrames[i].hipDy - next.hipDy) < 0.75, "walk hipDy step too abrupt");
  }

  const jab = getPose("attack", 2, { combo: 0 });
  const uppercut = getPose("attack", 2, { combo: 1 });
  assert.notEqual(jab.lU, uppercut.lU);
  assert.notEqual(jab.nU, uppercut.nU);
  assert.equal(jab.smear, 1);
  assert.equal(uppercut.smear, 2);

  const rangedFire = getPose("attack", 2, { ranged: true });
  assert.equal(rangedFire.flash, 1);

  const whipSwing = getPose("attack", 3, { whip: true });
  assert.equal(whipSwing.whip, 3);

  const kdAir = getPose("down", 0);
  const kdFlat = getPose("down", 3);
  assert.ok(kdFlat.bodyAng <= -90);
  assert.notEqual(kdAir.hipDy, kdFlat.hipDy);
});

test("poseOf cycles smoothly through idle, walk, attack, loot entry, and knockdown stages", () => {
  const idleFrames = new Set<number>();
  for (let i = 0; i < 16; i++) {
    const [name, fr] = poseOf({ state: "idle", moving: false, id: 1 }, i * 0.23);
    assert.equal(name, "idle");
    idleFrames.add(fr);
  }
  assert.equal(idleFrames.size, POSE_FRAMES.idle);

  const walkFrames = new Set<number>();
  for (let i = 0; i < 10; i++) {
    const [name, fr] = poseOf({ state: "idle", moving: true, anim: i / 11 + 0.01 }, 0);
    assert.equal(name, "walk");
    walkFrames.add(fr);
  }
  assert.equal(walkFrames.size, POSE_FRAMES.walk);

  const [lootWalkName] = poseOf({ state: "loot", moving: true, anim: 0.2 }, 0);
  const [lootStandName] = poseOf({ state: "loot", moving: false, anim: 0.2 }, 0.3);
  assert.equal(lootWalkName, "walk");
  assert.equal(lootStandName, "loot");

  const [atkStart, frStart] = poseOf({ state: "attack", st: 0.02, atkDur: 0.36 }, 0);
  const [atkHit, frHit] = poseOf({ state: "attack", st: 0.2, atkDur: 0.36 }, 0);
  assert.equal(atkStart, "attack");
  assert.equal(atkHit, "attack");
  assert.ok(frHit > frStart);

  const [kdName, kdFr] = poseOf({ state: "down", downT: 0.5 }, 0);
  assert.equal(kdName, "down");
  assert.equal(kdFr, 3);
});

test("every character LOOK preset renders cleanly across all poses and equipment", () => {
  const poses = ["idle", "walk", "run", "attack", "hurt", "down", "loot", "cower"];
  for (const [id, L] of Object.entries(LOOKS)) {
    for (const pose of poses) {
      for (const combo of pose === "attack" ? [0, 1] : [0]) {
        const px = new Px(SW, SH);
        const P = getPose(pose, 2, {
          ranged: L.defW === "pistol" || L.defW === "rifle",
          whip: L.defW === "whip",
          civ: id.startsWith("civ_"),
          female: L.gender === "f",
          combo,
        });
        assert.doesNotThrow(() => {
          drawChar(px, L, P, { head: "visor", body: "nano", neck: "scanner", weapon: "crowbar" });
        }, `render failed for ${id} pose=${pose}`);
      }
    }
  }
});

test("gender name pools and launder balance coefficients are valid", () => {
  assert.ok(NAMES_M.length >= 10 && NAMES_F.length >= 10);
  assert.equal(BAL.ARREST_KEEP[0], 0.3);
  assert.ok(BAL.ARREST_KEEP[3] > BAL.ARREST_KEEP[0]);
  assert.ok(BAL.LAUNDER.dist > 0 && BAL.LAUNDER.loot > 0 && BAL.LAUNDER.kill > 0);
});

test("main menu intro sequences background, explosion title, typewriter subtitle, then buttons", () => {
  const start = getMenuIntroState(0);
  assert.equal(start.showTitle, false);
  assert.equal(start.typingStarted, false);
  assert.equal(start.typedText, "");
  assert.equal(start.showButtons, false);

  const boom = getMenuIntroState(MENU_TIMING.explosionAtMs + 10);
  assert.equal(boom.showTitle, true);
  assert.equal(boom.explosionActive, true);
  assert.equal(boom.typingStarted, false);
  assert.equal(boom.showButtons, false);

  const midType = getMenuIntroState(MENU_TIMING.typeStartMs + MENU_TIMING.typeCharMs * 8);
  assert.equal(midType.typingStarted, true);
  assert.equal(midType.typedText, MENU_SUBTITLE.slice(0, 9));
  assert.equal(midType.typingDone, false);
  assert.equal(midType.showButtons, false);

  const ready = getMenuIntroState(MENU_TIMING.buttonsAtMs + 200);
  assert.equal(ready.showTitle, true);
  assert.equal(ready.typedText, MENU_SUBTITLE);
  assert.equal(ready.typingDone, true);
  assert.equal(ready.showButtons, true);

  const reduced = getMenuIntroState(0, true);
  assert.equal(reduced.showTitle, true);
  assert.equal(reduced.typedText, MENU_SUBTITLE);
  assert.equal(reduced.showButtons, true);
  assert.equal(reduced.complete, true);
});

test("all male and female body profiles meet sturdy 16-bit brawler proportions", () => {
  for (const build of ["heavy_m", "musc_m", "lean_m"] as const) {
    const p = profileOf(build);
    assert.ok(p.shoN >= 8.5, `${build} shoulders must be broad, got ${p.shoN}`);
    assert.ok(p.armR1 >= 2.0, `${build} forearm must not be stick-like, got ${p.armR1}`);
    assert.ok(p.legWa >= 1.85, `${build} lower leg must be sturdy, got ${p.legWa}`);
  }
  const fem = profileOf("slim_f");
  assert.ok(fem.shoN >= 7.0 && fem.armR0 >= 2.5 && fem.armR1 >= 1.8, "female build must have defined shoulders and arms");
  assert.ok(fem.legWt >= 3.6 && fem.legWk >= 2.3 && fem.legWa >= 1.6, "female build must have strong athletic legs");
});

test("character roster offers wide variety of hairstyles, outfits, and colors", () => {
  for (const cls of ["rat", "hulk", "runner", "cutter"]) {
    const total = new Set([...CLASS_VARIANTS[cls].m, ...CLASS_VARIANTS[cls].f]).size;
    assert.ok(total >= 5, `class ${cls} should have at least 5 distinct presets, got ${total}`);
  }
  assert.ok(CIV_LOOKS.length >= 20, `expected >= 20 civilian presets, got ${CIV_LOOKS.length}`);
  const heads = new Set(Object.values(LOOKS).map((L) => L.head));
  const torsos = new Set(Object.values(LOOKS).map((L) => L.torso));
  const tops = new Set(Object.values(LOOKS).map((L) => L.top));
  assert.ok(heads.size >= 12, `expected >= 12 distinct hairstyles/heads, got ${heads.size}`);
  assert.ok(torsos.size >= 12, `expected >= 12 distinct outfit styles, got ${torsos.size}`);
  assert.ok(tops.size >= 18, `expected >= 18 distinct outfit colors, got ${tops.size}`);
});

test("shopForIndoorUnit keeps looting characters visible inside open shops and clears when closed", () => {
  const shop = { kind: "shop", x: 300, y: 147, looted: false };
  const r = { props: [shop] };
  assert.equal(shopForIndoorUnit({ dead: false, x: 315, y: 132, lootShop: shop }, r), shop);
  assert.equal(shopForIndoorUnit({ dead: false, x: 315, y: 134 }, r), shop);
  assert.equal(shopForIndoorUnit({ dead: false, x: 305, y: 136, lootShop: shop }, r), shop);
  assert.equal(shopForIndoorUnit({ dead: false, x: 303, y: 137, lootShop: shop }, r), shop);
  assert.equal(shopForIndoorUnit({ dead: false, x: 315, y: 148, lootShop: shop }, r), null);
  assert.equal(shopForIndoorUnit({ dead: true, x: 315, y: 132, lootShop: shop }, r), null);
  shop.looted = true;
  assert.equal(shopForIndoorUnit({ dead: false, x: 315, y: 132, lootShop: shop }, r), null);
});

test("business street maps zones to buildings and evolves images across Lv.0..3 (4 levels = 4 pictures)", () => {
  assert.equal(BIZ_PLOTS.length, 4);
  assert.equal(BIZ_STAGES, 4);
  assert.equal(BAL.UPG.length, BIZ_MAX_LEVEL, "one price per upgrade step");
  assert.equal(BAL.UPG.length + 1, BIZ_STAGES, "closed + every upgrade step must have its own picture");
  for (const id of BIZ_ORDER) {
    const plot = BIZ_PLOTS.find((p) => p.id === id)!;
    assert.equal(zoneAt(plot.x + plot.w / 2, plot.y + plot.h / 2), id, "plot centre belongs to its own zone");
    const hit = hitTestBizPlot((plot.x + plot.w / 2) / STREET_W, (plot.y + plot.h / 2) / STREET_H);
    assert.equal(hit, id);
  }
  assert.equal(hitTestBizPlot(0.001, 0.001), null);
  // зоны покрывают кадр без дыр: любая точка принадлежит ровно одному зданию
  for (let y = 5; y < STREET_H; y += 37) for (let x = 5; x < STREET_W; x += 41) {
    const owners = BIZ_ORDER.filter((id) => pointInPoly(x, y, BIZ_ZONES[id]));
    assert.equal(owners.length, 1, `point ${x},${y} owned by ${owners.join(",")}`);
  }
  assert.equal(BIZ.noodle.name, "Бар «Ржавый Пёс»");

  const s0 = describeBizStage(0);
  const s1 = describeBizStage(1);
  const s2 = describeBizStage(2);
  const s3 = describeBizStage(3);
  assert.equal(s0.active, false);
  assert.equal(s0.hasNeonSign, false);
  assert.equal(s0.image, 0);
  assert.equal(s3.image, 3);
  assert.equal(s1.active, true);
  assert.equal(s1.hasNeonSign, true);
  assert.equal(s1.hasUpperFloor, false);
  assert.equal(s1.levelBadge, false);
  assert.equal(s2.hasUpperFloor, true);
  assert.equal(s2.hasStreetProp, true);
  assert.equal(s2.hasRooftopHolo, false);
  assert.equal(s2.levelBadge, true);
  assert.equal(s3.hasRooftopHolo, true);
});

test("gang sprite-sheet logic maps poses smoothly and recolors variants safely", () => {
  for (const cls of SHEET_CLASSES) assert.equal(isSheetClass(cls), true);
  assert.equal(isSheetClass("guard"), false);

  assert.equal(selectSheetFrame({ cls: "rat", state: "idle", moving: false, id: 1 }, 0).frame, 0);
  const cutterWalkPose = selectSheetFrame({ cls: "cutter", state: "idle", moving: true, anim: 3.25 / walkRateOf("cutter") }, 0);
  assert.equal(cutterWalkPose.atlasKind, "walk");
  assert.equal(cutterWalkPose.frame, 3);

  const meleeWindup = selectSheetFrame({ cls: "hulk", state: "attack", st: 0.03, atkDur: 0.36 }, 0);
  const meleeStrike = selectSheetFrame({ cls: "hulk", state: "attack", st: 0.22, atkDur: 0.36 }, 0);
  assert.equal(meleeWindup.frame, 4);
  assert.equal(meleeStrike.frame, 5);
  assert.ok(meleeStrike.lungeX > 0);

  const rangedAim = selectSheetFrame({ cls: "runner", state: "attack", st: 0.02, atkDur: 0.36 }, 0);
  const rangedFire = selectSheetFrame({ cls: "runner", state: "attack", st: 0.25, atkDur: 0.36 }, 0);
  assert.equal(rangedAim.frame, 0);
  assert.equal(rangedFire.frame, 5);

  assert.equal(selectSheetFrame({ cls: "rat", state: "loot", moving: false, id: 1 }, 0).frame, 4);
  assert.equal(selectSheetFrame({ cls: "rat", state: "hurt" }, 0).frame, 6);
  assert.equal(selectSheetFrame({ cls: "rat", state: "down", downT: 0.5 }, 0).frame, 7);

  // Cutter crimson jacket pixel shifts on variant 1 while transparent pixel stays untouched
  const px = new Uint8ClampedArray([160, 42, 46, 255, 0, 0, 0, 0]);
  recolorAtlasPixels(px, "cutter", 1, false);
  assert.ok(px[2] > px[0], "variant 1 cutter jacket should shift crimson toward cobalt");
  assert.equal(px[7], 0, "transparent pixel must remain transparent");

  recolorAtlasPixels(px, "cutter", 0, true);
  assert.equal(px[0], 246);
  assert.equal(px[7], 0);
});

test("all four gang fighters walk or run with full 8-frame alternating stride cycles across move and loot-approach", () => {
  for (const cls of SHEET_CLASSES) assert.equal(hasDedicatedWalkSheet(cls), true);
  assert.equal(hasDedicatedWalkSheet("guard"), false);
  assert.ok(SHEET_WALK_FRAMES >= 6, "dedicated walk/run cycle must have at least 6 frames");
  assert.ok(CLASSES.runner.spd >= 110, `runner speed should be >= 110, got ${CLASSES.runner.spd}`);
  assert.ok(CLASSES.runner.spd > CLASSES.rat.spd && CLASSES.runner.spd > CLASSES.cutter.spd && CLASSES.runner.spd > CLASSES.hulk.spd);
  assert.ok(walkRateOf("runner") >= 14);

  for (const cls of SHEET_CLASSES) {
    const rate = cls === "runner" ? walkRateOf(cls, true) : walkRateOf(cls);
    const visited: number[] = [];
    for (let i = 0; i < SHEET_WALK_FRAMES; i++) {
      const pose = selectSheetFrame({ cls, state: "idle", moving: true, moveSpd: 38, anim: (i + 0.25) / rate }, 0);
      assert.equal(pose.atlasKind, "walk");
      assert.equal(pose.bobY, 0);
      visited.push(pose.frame);
    }
    assert.deepEqual(visited, [0, 1, 2, 3, 4, 5, 6, 7]);

    const lootApproach = selectSheetFrame({ cls, state: "loot", moving: true, moveSpd: 38, anim: 3.25 / rate }, 0);
    assert.equal(lootApproach.atlasKind, "walk");
    assert.equal(lootApproach.frame, 3);

    const lootWork = selectSheetFrame({ cls, state: "loot", moving: false, id: 1 }, 0);
    assert.equal(lootWork.atlasKind, "main");
    assert.equal(lootWork.frame, 4);
  }

  // Runner switches cleanly from calm walk (< RUNNER_SPRINT_SPD) to full sprint ("run") at combat speed
  const sprintRate = walkRateOf("runner", false);
  const sprintPose = selectSheetFrame({ cls: "runner", state: "idle", moving: true, moveSpd: RUNNER_SPRINT_SPD + 20, anim: 4.25 / sprintRate }, 0);
  assert.equal(sprintPose.atlasKind, "run");
  assert.equal(sprintPose.frame, 4);
});

test("rat, hulk, and cutter use dedicated SMG shooting animations and elevated gun-barrel muzzles", () => {
  for (const cls of ["rat", "hulk", "cutter"] as const) {
    const aim = selectSheetFrame({ cls, state: "attack", st: 0.03, atkDur: 0.4, eqi: { weapon: "smg" } }, 0);
    const fire = selectSheetFrame({ cls, state: "attack", st: 0.22, atkDur: 0.4, eqi: { weapon: "smg" } }, 0);
    assert.equal(aim.atlasKind, "shoot");
    assert.equal(aim.frame, 0);
    assert.equal(fire.atlasKind, "shoot");
    assert.equal(fire.frame, 1);
    assert.ok(fire.lungeX < 0);

    const melee = selectSheetFrame({ cls, state: "attack", st: 0.22, atkDur: 0.4, eqi: { weapon: null } }, 0);
    assert.equal(melee.atlasKind, "main");
    assert.equal(melee.frame, 5);

    const moz = muzzleOriginOf({ team: 0, cls });
    assert.ok(moz.z >= 40, `${cls} SMG muzzle height must align with weapon barrel (>= 40), got ${moz.z}`);
    assert.ok(moz.dx >= 26, `${cls} SMG muzzle horizontal reach must align with gun tip, got ${moz.dx}`);
  }
  const runMoz = muzzleOriginOf({ team: 0, cls: "runner" });
  assert.ok(runMoz.z >= 44 && runMoz.dx >= 30, `runner muzzle must align with pistol barrel, got ${JSON.stringify(runMoz)}`);
});

test("gear anchors track upright frames cleanly and skip knockdown frame", () => {
  for (const cls of SHEET_CLASSES) {
    const idleA = getSheetGearAnchors(cls, "main", 0);
    assert.equal(idleA.skipGear, false);
    assert.ok(idleA.eyeY > idleA.topY && idleA.chestY > idleA.neckY);
    const kd = getSheetGearAnchors(cls, "main", 7);
    assert.equal(kd.skipGear, true);
  }
  assert.equal(getSheetGearAnchors("rat", "shoot", 1).skipSmg, true);
  assert.equal(getSheetGearAnchors("rat", "main", 0).skipSmg, false);
});

test("enlarged cars exceed 165px width and destroyItem removes selected backpack slot", () => {
  const prevDoc = (globalThis as any).document;
  (globalThis as any).document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        fillRect() {},
        clearRect() {},
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
        translate() {},
        scale() {},
        drawImage() {},
      }),
    }),
  };
  try {
    for (const model of ["spinner", "sedan", "coupe"]) {
      const spr = propSprite({ type: "car", model, col: 0, face: 1, broken: false });
      assert.ok(spr.width >= 165, `car ${model} width should be >= 165px, got ${spr.width}`);
      assert.ok(spr.height >= 72, `car ${model} height should be >= 72px, got ${spr.height}`);
    }
  } finally {
    (globalThis as any).document = prevDoc;
  }

  const prevRun = G.run;
  const prevSel = G.selItem;
  try {
    G.run = { inv: [{ id: "helm", lv: 1 }, { id: "smg", lv: 2 }, null, null, null, null] };
    G.selItem = 1;
    destroyItem();
    assert.equal(G.selItem, -1);
    assert.deepEqual(G.run.inv[0], { id: "helm", lv: 1 });
    assert.equal(G.run.inv[1], null);
  } finally {
    G.run = prevRun;
    G.selItem = prevSel;
  }
});

test("all character PNG sheets and procedural sprites have binary opaque alpha with zero interior pinholes", () => {
  const spritesDir = path.resolve(process.cwd(), "src/assets/sprites");
  const files = fs.readdirSync(spritesDir).filter((f) => f.endsWith(".png"));
  assert.ok(
    files.includes("rat_walk.png") &&
      files.includes("hulk_walk.png") &&
      files.includes("runner_walk.png") &&
      files.includes("runner_run.png") &&
      files.includes("cutter_walk.png") &&
      files.includes("rat_shoot.png") &&
      files.includes("hulk_shoot.png") &&
      files.includes("cutter_shoot.png")
  );

  for (const f of files) {
    const buf = fs.readFileSync(path.join(spritesDir, f));
    let i = 8, w = 0, h = 0;
    const idats: Buffer[] = [];
    while (i < buf.length) {
      const len = buf.readUInt32BE(i);
      const type = buf.toString("ascii", i + 4, i + 8);
      const data = buf.subarray(i + 8, i + 8 + len);
      if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); }
      else if (type === "IDAT") idats.push(data);
      i += 12 + len;
    }
    const raw = zlib.inflateSync(Buffer.concat(idats));
    const row = 1 + w * 4;
    const alpha = new Uint8Array(w * h);
    let semiCount = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = raw[y * row + 1 + x * 4 + 3];
        alpha[y * w + x] = a;
        if (a > 0 && a < 255) semiCount++;
      }
    }
    assert.equal(semiCount, 0, `${f} must not contain semi-transparent pixels`);

    const frames = Math.round(w / 148);
    for (let fr = 0; fr < frames; fr++) {
      const fw = 148, x0 = fr * fw;
      const vis = new Uint8Array(fw * h);
      const q: number[] = [];
      for (let x = 0; x < fw; x++) {
        if (alpha[x0 + x] === 0) { vis[x] = 1; q.push(x); }
        if (alpha[(h - 1) * w + x0 + x] === 0) { vis[(h - 1) * fw + x] = 1; q.push((h - 1) * fw + x); }
      }
      for (let y = 0; y < h; y++) {
        if (alpha[y * w + x0] === 0 && !vis[y * fw]) { vis[y * fw] = 1; q.push(y * fw); }
        if (alpha[y * w + x0 + fw - 1] === 0 && !vis[y * fw + fw - 1]) { vis[y * fw + fw - 1] = 1; q.push(y * fw + fw - 1); }
      }
      for (let qi = 0; qi < q.length; qi++) {
        const p = q[qi], px = p % fw, py = (p / fw) | 0;
        for (const [nx, ny] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
          if (nx < 0 || nx >= fw || ny < 0 || ny >= h) continue;
          const np = ny * fw + nx;
          if (!vis[np] && alpha[ny * w + x0 + nx] === 0) { vis[np] = 1; q.push(np); }
        }
      }
      for (let start = 0; start < fw * h; start++) {
        const sx = start % fw, sy = (start / fw) | 0;
        if (vis[start] || alpha[sy * w + x0 + sx] > 0) continue;
        const hq = [start];
        vis[start] = 1;
        for (let hi = 0; hi < hq.length; hi++) {
          const p = hq[hi], px = p % fw, py = (p / fw) | 0;
          for (const [nx, ny] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
            if (nx < 0 || nx >= fw || ny < 0 || ny >= h) continue;
            const np = ny * fw + nx;
            if (!vis[np] && alpha[ny * w + x0 + nx] === 0) { vis[np] = 1; hq.push(np); }
          }
        }
        assert.ok(hq.length > 16, `${f} frame ${fr} has tiny interior hole (${hq.length}px)`);
      }
    }
  }

  for (const [id, L] of Object.entries(LOOKS)) {
    const px = new Px(SW, SH);
    drawChar(px, L, getPose("idle", 0, { civ: id.startsWith("civ_"), female: L.gender === "f" }), {});
    px.outline("#080b10");
    for (let idx = 3; idx < px.d.length; idx += 4) {
      assert.ok(px.d[idx] === 0 || px.d[idx] === 255, `${id} procedural sprite has translucent pixel alpha=${px.d[idx]}`);
    }
  }
});

test("march formation always faces forward and hulk/cutter walk hand stays on the near arm", async () => {
  const { newRun, addUnit, stepRun } = await import("./sim");
  const prevRun = G.run;
  const prevDoc = (globalThis as any).document;
  (globalThis as any).document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () =>
        new Proxy(
          {
            createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
            createLinearGradient: () => ({ addColorStop() {} }),
            createRadialGradient: () => ({ addColorStop() {} }),
            measureText: () => ({ width: 20 }),
          },
          { get: (t: any, p: string) => (p in t ? t[p] : () => {}) }
        ),
    }),
  };
  try {
    const r = newRun(false);
    r.props = [];
    const rat = r.units[0];
    const hulk = addUnit("hulk", 104, 170);
    const runner = addUnit("runner", 96, 200);
    const cutter = addUnit("cutter", 72, 230);
    // Имитируем бойца, оставшегося лицом влево чуть впереди своей позиции в строю
    rat.x = 102;
    rat.face = -1;
    hulk.face = -1;
    runner.face = -1;
    cutter.face = -1;
    for (let i = 0; i < 60; i++) stepRun(1 / 60);
    for (const u of [rat, hulk, runner, cutter]) {
      assert.equal(u.face, 1, `${u.cls} should face forward (+1) during formation march, got ${u.face}`);
    }
  } finally {
    G.run = prevRun;
    (globalThis as any).document = prevDoc;
  }

  // Оружие всегда в анатомически одной ведущей руке без перескакивания на противоположное плечо при ходьбе
  for (const cls of SHEET_CLASSES) {
    for (const kind of ["main", "walk"] as const) {
      for (let fr = 0; fr < 7; fr++) {
        const h = getSheetGearAnchors(cls, kind, fr);
        assert.ok(h.handX >= 54 && h.handX <= 125, `${cls} ${kind} frame ${fr} hand x out of range: ${h.handX}`);
        assert.ok(h.handY >= 17 && h.handY <= 92, `${cls} ${kind} frame ${fr} hand y out of range: ${h.handY}`);
        assert.ok(h.hipY > h.chestY, `${cls} pouch (hip) must sit below implant (chest)`);
        // Визор всегда ниже макушки (на уровне глаз, а не на лбу)
        assert.ok(h.eyeY - h.topY >= 6 && h.eyeY - h.topY <= 14, `${cls} ${kind} fr${fr} eyeY (${h.eyeY}) vs topY (${h.topY}) out of eye line`);
      }
    }
  }
  // У Резака в стойке оружие смотрит вниз, у Громилы — в ближней ведущей руке, у Крысы — в дальней левой руке (как удар)
  assert.ok(getSheetGearAnchors("cutter", "main", 0).handAng > 45);
  assert.ok(getSheetGearAnchors("rat", "main", 0).handX >= 90);
  assert.ok(getSheetGearAnchors("rat", "main", 5).handX >= 115);
  // При ходьбе Крысы дальняя рука уходит назад за тело (кадры 1..2 < 60) и выходит вперёд (кадры 5..6 > 85)
  assert.ok(getSheetGearAnchors("rat", "walk", 1).handX < 60);
  assert.ok(getSheetGearAnchors("rat", "walk", 2).handX < 60);
  assert.ok(getSheetGearAnchors("rat", "walk", 5).handX > 85);
  assert.ok(getSheetGearAnchors("rat", "walk", 6).handX > 85);
  assert.ok(getSheetGearAnchors("hulk", "main", 0).handX <= 78);
  assert.ok(getSheetGearAnchors("hulk", "main", 0).handAng >= 15 && getSheetGearAnchors("hulk", "main", 0).handAng <= 50);
  // Набедренная сумка в стойке сидит сбоку на внешнем бедре (левее центра грудины), а не по центру пояса
  for (const cls of SHEET_CLASSES) {
    const idleA = getSheetGearAnchors(cls, "main", 0);
    assert.ok(idleA.hipX <= idleA.chestCx - 8, `${cls} main 0 hipX (${idleA.hipX}) should sit on outer thigh left of chest (${idleA.chestCx})`);
  }
  // В цикле ходьбы Громилы оружие остаётся на правой кибер-руке (кадры 0, 3..7 сзади < 65, кадры 1..2 вынос вперёд > 75)
  assert.ok(getSheetGearAnchors("hulk", "walk", 0).handX < 65);
  assert.ok(getSheetGearAnchors("hulk", "walk", 1).handX > 75);
  assert.ok(getSheetGearAnchors("hulk", "walk", 4).handX < 65);
  assert.ok(getSheetGearAnchors("hulk", "walk", 7).handX < 65);
});

test("units ahead of camera stand in idle waiting instead of walking in place, then walk when camera catches up", async () => {
  const { newRun, stepRun } = await import("./sim");
  const prevRun = G.run;
  const prevDoc = (globalThis as any).document;
  (globalThis as any).document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () =>
        new Proxy(
          {
            createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
            createLinearGradient: () => ({ addColorStop() {} }),
            createRadialGradient: () => ({ addColorStop() {} }),
            measureText: () => ({ width: 20 }),
          },
          { get: (t: any, p: string) => (p in t ? t[p] : () => {}) }
        ),
    }),
  };
  try {
    const r = newRun(false);
    r.props = [];
    r.enemies = [];
    const u = r.units[0];
    // Выдвигаем бойца сильно вперёд относительно фронта камеры
    u.x = 240;
    u.y = 170;
    u.face = -1;
    r.front = 100;
    for (let i = 0; i < 30; i++) stepRun(1 / 60);
    assert.equal(u.moving, false, "unit ahead of camera should stand still waiting in idle");
    assert.equal(u.moveSpd, 0, "waiting unit must not keep walking speed");
    assert.equal(u.face, 1, "waiting unit faces forward toward street progress");
    assert.ok(Math.abs(u.x - 240) < 0.5, "waiting unit should not walk backward or drift in place");

    // Перемещаем фронт камеры вперёд за бойца: боец должен начать движение следом за камерой
    r.front = 280;
    for (let i = 0; i < 10; i++) stepRun(1 / 60);
    assert.equal(u.moving, true, "unit should resume walking once camera formation passes ahead");
    assert.ok(u.x > 240, "unit should walk forward following camera");
  } finally {
    G.run = prevRun;
    (globalThis as any).document = prevDoc;
  }
});

function decodePngRgba(filePath: string): { w: number; h: number; rgba: Uint8ClampedArray } {
  const buf = fs.readFileSync(filePath);
  let i = 8;
  let w = 0;
  let h = 0;
  const idats: Buffer[] = [];
  while (i < buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString("ascii", i + 4, i + 8);
    const data = buf.subarray(i + 8, i + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
    } else if (type === "IDAT") {
      idats.push(data);
    } else if (type === "IEND") break;
    i += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const rgba = new Uint8ClampedArray(w * h * 4);
  const bpp = 4;
  const stride = w * bpp;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const val = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? rgba[y * stride + x - bpp] : 0;
      const b = y > 0 ? rgba[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? rgba[(y - 1) * stride + x - bpp] : 0;
      let p = val;
      if (f === 1) p = (val + a) & 255;
      else if (f === 2) p = (val + b) & 255;
      else if (f === 3) p = (val + ((a + b) >> 1)) & 255;
      else if (f === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        p = (val + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      rgba[y * stride + x] = p;
    }
  }
  return { w, h, rgba };
}

test("applySheetEquipment integrates all 6 items cleanly into sprite-sheets with binary alpha and flash support", () => {
  const spritesDir = path.resolve(process.cwd(), "src/assets/sprites");
  const singleItems = [
    { head: "helm" },
    { head: "visor" },
    { neck: "scanner" },
    { body: "nano" },
    { weapon: "crowbar" },
    { weapon: "smg" },
  ] as const;

  for (const cls of SHEET_CLASSES) {
    const base = decodePngRgba(path.join(spritesDir, `${cls}.png`));
    for (const eq of singleItems) {
      const copy = new Uint8ClampedArray(base.rgba);
      applySheetEquipment(copy, base.w, base.h, cls, "main", eq);
      let changed = 0;
      for (let i = 0; i < copy.length; i += 4) {
        assert.ok(copy[i + 3] === 0 || copy[i + 3] === 255, `${cls} ${JSON.stringify(eq)} broke binary alpha`);
        if (copy[i] !== base.rgba[i] || copy[i + 1] !== base.rgba[i + 1] || copy[i + 2] !== base.rgba[i + 2] || copy[i + 3] !== base.rgba[i + 3]) {
          changed++;
        }
      }
      assert.ok(changed >= 10, `${cls} ${JSON.stringify(eq)} should visibly modify sprite pixels, got ${changed}`);
    }

    // Проверяем полную экипировку на main, walk и shoot/run + вспышку урона
    const fullLoadouts = [
      { head: "helm", neck: "scanner", body: "nano", weapon: "crowbar" },
      { head: "visor", neck: "scanner", body: "nano", weapon: "smg" },
    ];
    for (const kind of ["main", "walk", cls === "runner" ? "run" : "shoot"] as const) {
      const file = kind === "main" ? `${cls}.png` : `${cls}_${kind}.png`;
      const sheet = decodePngRgba(path.join(spritesDir, file));
      for (const eq of fullLoadouts) {
        const buf = new Uint8ClampedArray(sheet.rgba);
        applySheetEquipment(buf, sheet.w, sheet.h, cls, kind, eq);
        recolorAtlasPixels(buf, cls, 0, true, kind);
        for (let i = 0; i < buf.length; i += 4) {
          assert.ok(buf[i + 3] === 0 || buf[i + 3] === 255);
          if (buf[i + 3] === 255) {
            assert.equal(buf[i], 246);
            assert.equal(buf[i + 1], 238);
            assert.equal(buf[i + 2], 224);
          }
        }
      }
    }
  }

  // На кадре взлома планшета (main fr4) у Раннера оружие не рисуется поверх планшета, а на кадре выстрела (main fr5) искра пистолета зачищается
  const runnerBase = decodePngRgba(path.join(spritesDir, "runner.png"));
  const runnerWeapon = new Uint8ClampedArray(runnerBase.rgba);
  applySheetEquipment(runnerWeapon, runnerBase.w, runnerBase.h, "runner", "main", { weapon: "crowbar" });
  const fr4x0 = 4 * 148;
  for (let y = 0; y < runnerBase.h; y++) {
    for (let x = 0; x < 148; x++) {
      const i = (y * runnerBase.w + fr4x0 + x) * 4;
      assert.equal(runnerWeapon[i + 3], runnerBase.rgba[i + 3], `runner main fr4 tablet pose must stay untouched at (${x},${y})`);
    }
  }
  const runnerSmg = new Uint8ClampedArray(runnerBase.rgba);
  applySheetEquipment(runnerSmg, runnerBase.w, runnerBase.h, "runner", "main", { weapon: "smg" });
  const fr5x0 = 5 * 148;
  for (let y = 37; y <= 46; y++) {
    for (let x = 126; x <= 135; x++) {
      const i = (y * runnerBase.w + fr5x0 + x) * 4;
      assert.equal(runnerSmg[i + 3], 0, `runner main fr5 muzzle spark at (${x},${y}) should be cleared cleanly`);
    }
  }
});


