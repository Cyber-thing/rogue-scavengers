import { createCanvas, loadImage } from "@napi-rs/canvas";
import fs from "node:fs";
// node grid.mjs sheet.png "0,1,2,3" out.png [scale] [x0 x1 y0 y1]
const [sheet, frames, out, scale = "3.5", cx0 = "28", cx1 = "128", cy0 = "10", cy1 = "108"] = process.argv.slice(2);
const imgs = {}; const specs = frames.split(",").map((t)=>{const [n,f]=t.includes("#")?t.split("#"):[sheet,t];return {n,f:+f};}); for (const sp of specs) imgs[sp.n] ||= await loadImage(sp.n.startsWith("/")||sp.n.startsWith("src")?sp.n:`src/assets/sprites/${sp.n}.png`);
const S = +scale, CW = 148, x0 = +cx0, x1 = +cx1, y0 = +cy0, y1 = +cy1;
const fr = specs;
const w = (x1 - x0) * S, h = (y1 - y0) * S;
const cv = createCanvas(w * fr.length + 4 * (fr.length - 1), h + 14);
const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
g.fillStyle = "#59636e"; g.fillRect(0, 0, cv.width, cv.height);
fr.forEach((sp, i) => { const f = sp.f; const img = imgs[sp.n];
  const ox = i * (w + 4);
  g.drawImage(img, f * CW + x0, y0, x1 - x0, y1 - y0, ox, 14, w, h);
  g.font = "11px sans-serif";
  for (let x = Math.ceil(x0 / 10) * 10; x < x1; x += 10) {
    g.strokeStyle = x % 50 === 0 ? "rgba(255,255,0,.55)" : "rgba(255,255,255,.22)";
    g.beginPath(); g.moveTo(ox + (x - x0) * S, 14); g.lineTo(ox + (x - x0) * S, 14 + h); g.stroke();
    g.fillStyle = "#ff0"; g.fillText(String(x), ox + (x - x0) * S + 1, 11);
  }
  for (let y = Math.ceil(y0 / 10) * 10; y < y1; y += 10) {
    g.strokeStyle = y % 50 === 0 ? "rgba(255,255,0,.55)" : "rgba(255,255,255,.22)";
    g.beginPath(); g.moveTo(ox, 14 + (y - y0) * S); g.lineTo(ox + w, 14 + (y - y0) * S); g.stroke();
    g.fillStyle = "#0ff"; g.fillText(String(y), ox + 1, 14 + (y - y0) * S - 1);
  }
  g.fillStyle = "#fff"; g.fillText(sp.n.replace("src/assets/sprites/","") + f, ox + w - 60, 11);
});
fs.writeFileSync(out, cv.toBuffer("image/png"));
