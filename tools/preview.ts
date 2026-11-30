import { createCanvas, Image } from "@napi-rs/canvas";
import fs from "node:fs";
class Img extends (Image as any) {
  set src(v: any) { const b = typeof v === "string" && v.startsWith("data:") ? Buffer.from(v.split(",")[1], "base64") : v; (Image.prototype as any).__lookupSetter__("src").call(this, b); }
  get complete() { return this.width > 0; }
  get naturalWidth() { return this.width; }
}
(globalThis as any).Image = Img;
(globalThis as any).document = { createElement: () => createCanvas(1, 1) };
const { drawSheetUnit } = await import("../src/game/art/spriteSheets");
const { walkRateOf } = await import("../src/game/art/sheetLogic");

await new Promise((r) => setTimeout(r, 800));
// usage cls variant "head,weapon,neck,body" out.png scale
const [cls, variant, eq, out, scale = "3", only = ""] = process.argv.slice(2);
const [head, weapon, neck, body] = eq.split(",").map((s) => (s && s !== "-" ? s : null));
const S = +scale;
// states: idle, walk frames 0..7, attack, hurt
type Cell = { state: string; anim?: number; st?: number; moving?: boolean; label: string };
const cells: Cell[] = [{ state: "idle", label: "idle" }];
const isRunner = cls === "runner";
for (let i = 0; i < 8; i++) cells.push({ state: "idle", moving: true, anim: (i + 0.05) / walkRateOf(cls, isRunner), label: "walk" + i, spd: 38 } as any);
if (isRunner) for (let i = 0; i < 8; i++) cells.push({ state: "idle", moving: true, anim: (i + 0.05) / walkRateOf(cls, false), label: "run" + i, spd: 100 } as any);
cells.push({ state: "attack", st: 0.01, label: "wind" }, { state: "attack", st: 0.2, label: "strike" }, { state: "hurt", label: "hurt" }, { state: "loot", label: "loot" });
const sel = only ? cells.filter((c) => only.split(",").includes(c.label)) : cells;
const CW = 148, CH = 112;
const X0 = 40, X1 = 125, Y0 = 8, Y1 = 108, PER = 4;
const cv = createCanvas((X1 - X0) * S * Math.min(sel.length, PER), (Y1 - Y0) * S * Math.ceil(sel.length / PER));
const g = cv.getContext("2d");
g.fillStyle = "#4a5560"; g.fillRect(0, 0, cv.width, cv.height);
g.imageSmoothingEnabled = false;
sel.forEach((c, i) => {
  const cell = createCanvas(CW, CH);
  const cg = cell.getContext("2d");
  cg.imageSmoothingEnabled = false;
  const u: any = { team: 0, cls, variant: +variant, face: 1, eqi: { head, weapon, neck, body }, state: c.state, moving: !!c.moving, anim: c.anim ?? 0, st: c.st ?? 0, atkDur: 0.36, id: 0, moveSpd: (c as any).spd ?? 38 };
  // walk anim: ensure frame index = i
  drawSheetUnit(cg as any, u, 74, 103, 0);
  const ox = (i % PER) * (X1 - X0) * S, oy = Math.floor(i / PER) * (Y1 - Y0) * S;
  g.drawImage(cell, X0, Y0, X1 - X0, Y1 - Y0, ox, oy, (X1 - X0) * S, (Y1 - Y0) * S);
  g.font = "11px sans-serif";
  for (let x = Math.ceil(X0 / 10) * 10; x < X1; x += 10) { g.strokeStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.moveTo(ox + (x - X0) * S, oy); g.lineTo(ox + (x - X0) * S, oy + (Y1 - Y0) * S); g.stroke(); g.fillStyle = "#ff0"; g.fillText(String(x), ox + (x - X0) * S + 1, oy + 22); }
  for (let y = Math.ceil(Y0 / 10) * 10; y < Y1; y += 10) { g.strokeStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.moveTo(ox, oy + (y - Y0) * S); g.lineTo(ox + (X1 - X0) * S, oy + (y - Y0) * S); g.stroke(); g.fillStyle = "#0ff"; g.fillText(String(y), ox + 1, oy + (y - Y0) * S - 1); }
  g.fillStyle = "#fff"; g.font = "14px sans-serif"; g.fillText(c.label, ox + 30, oy + 12);
});
fs.writeFileSync(out, cv.toBuffer("image/png"));
