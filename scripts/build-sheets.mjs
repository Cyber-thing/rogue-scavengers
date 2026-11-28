import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const SHEETS = [
  { id: "rat", src: "src/assets/images/sheet_rat_1795773737512.jpg", targetH: 78 },
  { id: "hulk", src: "src/assets/images/sheet_hulk_fixed_1795773785535.jpg", targetH: 88 },
  { id: "runner", src: "src/assets/images/sheet_runner_1795773742123.jpg", targetH: 78 },
  { id: "cutter", src: "src/assets/images/sheet_cutter_1795773742188.jpg", targetH: 78 },
];

// Специализированные 8-кадровые циклы ходьбы (чередование левого и правого шага)
const WALK_SHEETS = [
  {
    id: "rat_walk",
    targetH: 78,
    frames: [
      // Шаг левой/дальней ноги (Passing -> Reach -> Contact -> Down, правая серебряная рука вперёд)
      { src: "src/assets/images/walk_rat_step_b_arms_1795856953326.jpg", cols: 4, rows: 1, cell: 0, refCell: 0 },
      { src: "src/assets/images/walk_rat_step_b_arms_1795856953326.jpg", cols: 4, rows: 1, cell: 1, refCell: 0 },
      { src: "src/assets/images/walk_rat_step_b_arms_1795856953326.jpg", cols: 4, rows: 1, cell: 2, refCell: 0 },
      { src: "src/assets/images/walk_rat_step_b_arms_1795856953326.jpg", cols: 4, rows: 1, cell: 3, refCell: 0 },
      // Перенос веса и шаг правой/ближней ноги (Passing -> Reach -> Contact -> Down, левая коричневая рука вперёд)
      { src: "src/assets/images/walk_rat_step_near_v2_1795856515422.jpg", cols: 4, rows: 1, cell: 0, refCell: 0 },
      { src: "src/assets/images/walk_rat_step_near_v2_1795856515422.jpg", cols: 4, rows: 1, cell: 1, refCell: 0 },
      { src: "src/assets/images/walk_rat_step_near_v2_1795856515422.jpg", cols: 4, rows: 1, cell: 2, refCell: 0 },
      { src: "src/assets/images/walk_rat_step_near_v2_1795856515422.jpg", cols: 4, rows: 1, cell: 3, refCell: 0 },
    ],
  },
  {
    id: "hulk_walk",
    targetH: 88,
    frames: [
      // Шаг левой/дальней ноги (Passing -> Reach -> Contact -> Down, кибер-рука вперёд)
      { src: "src/assets/images/walk_hulk_step_left_arms_1795866161301.jpg", cols: 4, rows: 1, cell: 0, refCell: 0 },
      { src: "src/assets/images/walk_hulk_step_left_arms_1795866161301.jpg", cols: 4, rows: 1, cell: 1, refCell: 0 },
      { src: "src/assets/images/walk_hulk_step_left_arms_1795866161301.jpg", cols: 4, rows: 1, cell: 2, refCell: 0 },
      { src: "src/assets/images/walk_hulk_step_left_arms_1795866161301.jpg", cols: 4, rows: 1, cell: 3, refCell: 0 },
      // Шаг правой/ближней ноги (Passing -> Reach -> Contact -> Down, живая рука вперёд)
      { src: "src/assets/images/walk_hulk_step_right_clean_1795866161458.jpg", cols: 4, rows: 1, cell: 0, refCell: 0 },
      { src: "src/assets/images/walk_hulk_step_right_clean_1795866161458.jpg", cols: 4, rows: 1, cell: 1, refCell: 0 },
      { src: "src/assets/images/walk_hulk_step_right_clean_1795866161458.jpg", cols: 4, rows: 1, cell: 2, refCell: 0 },
      { src: "src/assets/images/walk_hulk_step_right_clean_1795866161458.jpg", cols: 4, rows: 1, cell: 3, refCell: 0 },
    ],
  },
  {
    id: "runner_run",
    targetH: 78,
    builder: "runner_run",
    frames: [],
  },
  {
    id: "cutter_walk",
    targetH: 78,
    builder: "cutter_walk",
    frames: [],
  },
];

export const CELL_W = 148;
export const CELL_H = 112;
export const ANCHOR_X = 74;
export const ANCHOR_Y = 104;
const FRAMES = 8;

function decodeJpgToRgb(filePath) {
  const buf = execFileSync("convert", [filePath, "-depth", "8", "ppm:-"], { maxBuffer: 64 * 1024 * 1024 });
  let i = 0;
  const readTok = () => {
    while (i < buf.length && (buf[i] <= 32 || buf[i] === 35)) {
      if (buf[i] === 35) while (i < buf.length && buf[i] !== 10) i++;
      else i++;
    }
    const start = i;
    while (i < buf.length && buf[i] > 32) i++;
    return buf.toString("ascii", start, i);
  };
  const magic = readTok();
  if (magic !== "P6") throw new Error(`Expected P6 PPM, got ${magic}`);
  const w = parseInt(readTok(), 10);
  const h = parseInt(readTok(), 10);
  const maxv = parseInt(readTok(), 10);
  if (maxv !== 255) throw new Error(`Expected maxv 255, got ${maxv}`);
  i++; // single whitespace byte before binary payload
  const rgb = buf.subarray(i, i + w * h * 3);
  return { w, h, rgb };
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePngRgba(w, h, rgba) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    const rowOff = y * (1 + w * 4);
    raw[rowOff] = 0; // filter None
    rgba.copy(raw, rowOff + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function isNonWhite(rgb, idx) {
  const r = rgb[idx], g = rgb[idx + 1], b = rgb[idx + 2];
  return r < 235 || g < 235 || b < 235;
}

function findValley(counts, approx, radius) {
  const lo = Math.max(1, Math.floor(approx - radius));
  const hi = Math.min(counts.length - 2, Math.ceil(approx + radius));
  let bestIdx = Math.round(approx);
  let bestScore = Infinity;
  for (let i = lo; i <= hi; i++) {
    // Score prefers low pixel count and closeness to expected center
    const score = counts[i] * 1000 + Math.abs(i - approx) * 0.01;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function extractCellRgba(rgb, imgW, x0, y0, x1, y1) {
  const cw = x1 - x0;
  const ch = y1 - y0;
  const rgba = Buffer.alloc(cw * ch * 4);
  const visited = new Uint8Array(cw * ch);
  const q = new Int32Array(cw * ch);
  let qh = 0, qt = 0;

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const si = ((y0 + y) * imgW + (x0 + x)) * 3;
      const di = (y * cw + x) * 4;
      rgba[di] = rgb[si];
      rgba[di + 1] = rgb[si + 1];
      rgba[di + 2] = rgb[si + 2];
      rgba[di + 3] = 255;
    }
  }

  const isBg = (p) => {
    const di = p * 4;
    const r = rgba[di], g = rgba[di + 1], b = rgba[di + 2];
    const maxc = Math.max(r, g, b), minc = Math.min(r, g, b);
    return maxc > 224 && minc > 214 && maxc - minc < 28;
  };

  const push = (x, y) => {
    const p = y * cw + x;
    if (visited[p] || !isBg(p)) return;
    visited[p] = 1;
    q[qt++] = p;
  };

  for (let x = 0; x < cw; x++) { push(x, 0); push(x, ch - 1); }
  for (let y = 0; y < ch; y++) { push(0, y); push(cw - 1, y); }

  while (qh < qt) {
    const p = q[qh++];
    rgba[p * 4 + 3] = 0;
    const x = p % cw, y = (p / cw) | 0;
    if (x > 0) push(x - 1, y);
    if (x + 1 < cw) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y + 1 < ch) push(x, y + 1);
  }

  // Remove enclosed pure-white background pockets (e.g. between arm/torso, legs, or whip loops) without touching metal highlights or eyes
  const isPocketBg = (p) => {
    const di = p * 4;
    if (rgba[di + 3] === 0) return false;
    const r = rgba[di], g = rgba[di + 1], b = rgba[di + 2];
    const maxc = Math.max(r, g, b), minc = Math.min(r, g, b);
    return maxc > 236 && minc > 224 && maxc - minc < 18;
  };
  const seenPocket = new Uint8Array(cw * ch);
  for (let start = 0; start < cw * ch; start++) {
    if (seenPocket[start] || !isPocketBg(start)) continue;
    let ph = 0, pt = 0;
    seenPocket[start] = 1;
    q[pt++] = start;
    while (ph < pt) {
      const p = q[ph++];
      const x = p % cw, y = (p / cw) | 0;
      const tryPush = (np) => {
        if (!seenPocket[np] && isPocketBg(np)) {
          seenPocket[np] = 1;
          q[pt++] = np;
        }
      };
      if (x > 0) tryPush(p - 1);
      if (x + 1 < cw) tryPush(p + 1);
      if (y > 0) tryPush(p - cw);
      if (y + 1 < ch) tryPush(p + cw);
    }
    if (pt >= 90) {
      for (let k = 0; k < pt; k++) rgba[q[k] * 4 + 3] = 0;
    }
  }

  // Prune tiny isolated opaque specks/smudges disconnected from main character
  const seenOp = new Uint8Array(cw * ch);
  for (let start = 0; start < cw * ch; start++) {
    if (seenOp[start] || rgba[start * 4 + 3] === 0) continue;
    let ph = 0, pt = 0;
    seenOp[start] = 1;
    q[pt++] = start;
    while (ph < pt) {
      const p = q[ph++];
      const x = p % cw, y = (p / cw) | 0;
      const tryOp = (np) => {
        if (!seenOp[np] && rgba[np * 4 + 3] > 0) {
          seenOp[np] = 1;
          q[pt++] = np;
        }
      };
      if (x > 0) tryOp(p - 1);
      if (x + 1 < cw) tryOp(p + 1);
      if (y > 0) tryOp(p - cw);
      if (y + 1 < ch) tryOp(p + cw);
    }
    if (pt < 260) {
      let cminX = cw, cmaxX = 0;
      for (let k = 0; k < pt; k++) {
        const cx = q[k] % cw;
        if (cx < cminX) cminX = cx;
        if (cx > cmaxX) cmaxX = cx;
      }
      if (pt < 90 || cmaxX - cminX < 40) {
        for (let k = 0; k < pt; k++) rgba[q[k] * 4 + 3] = 0;
      }
    }
  }

  // Fringe cleanup on edge pixels adjacent to transparency (2 passes for crisp dark ink edges)
  for (let pass = 0; pass < 2; pass++) {
    const toClear = [];
    for (let y = 1; y < ch - 1; y++) {
      for (let x = 1; x < cw - 1; x++) {
        const p = y * cw + x;
        const di = p * 4;
        if (rgba[di + 3] === 0) continue;
        const hasTrans =
          rgba[((y - 1) * cw + x) * 4 + 3] === 0 ||
          rgba[((y + 1) * cw + x) * 4 + 3] === 0 ||
          rgba[(y * cw + x - 1) * 4 + 3] === 0 ||
          rgba[(y * cw + x + 1) * 4 + 3] === 0;
        if (!hasTrans) continue;
        const r = rgba[di], g = rgba[di + 1], b = rgba[di + 2];
        const maxc = Math.max(r, g, b), minc = Math.min(r, g, b);
        const lum = (r + g + b) / 3;
        if (lum > 202 && maxc - minc < 24) {
          toClear.push(p);
        } else if (pass === 0 && lum > 110 && maxc - minc < 22) {
          rgba[di] = Math.round(r * 0.35);
          rgba[di + 1] = Math.round(g * 0.35);
          rgba[di + 2] = Math.round(b * 0.35);
        }
      }
    }
    for (const p of toClear) rgba[p * 4 + 3] = 0;
  }

  // Subtle midtone lift so dark cyberpunk gear stays punchy against night asphalt
  for (let p = 0; p < cw * ch; p++) {
    const di = p * 4;
    if (rgba[di + 3] === 0) continue;
    const lum = (rgba[di] + rgba[di + 1] + rgba[di + 2]) / 3;
    if (lum > 48 && lum < 215) {
      rgba[di] = Math.min(255, Math.round(rgba[di] * 1.12 + 4));
      rgba[di + 1] = Math.min(255, Math.round(rgba[di + 1] * 1.12 + 4));
      rgba[di + 2] = Math.min(255, Math.round(rgba[di + 2] * 1.12 + 4));
    }
  }

  // Tight bounding box
  let bx0 = cw, by0 = ch, bx1 = -1, by1 = -1;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (rgba[(y * cw + x) * 4 + 3] > 0) {
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
    }
  }
  return { cw, ch, rgba, bx0, by0, bx1, by1 };
}

function splitGridCells(filePath, cols, rows) {
  const { w, h, rgb } = decodeJpgToRgb(filePath);
  const rowBounds = [];
  if (rows === 1) {
    rowBounds.push([0, h]);
  } else {
    const rowCounts = new Int32Array(h);
    for (let y = 0; y < h; y++) {
      let cnt = 0;
      for (let x = 0; x < w; x++) if (isNonWhite(rgb, (y * w + x) * 3)) cnt++;
      rowCounts[y] = cnt;
    }
    const splitY = findValley(rowCounts, h * 0.5, h * 0.14);
    rowBounds.push([0, splitY], [splitY, h]);
  }

  const cells = [];
  for (const [ry0, ry1] of rowBounds) {
    const colCounts = new Int32Array(w);
    for (let x = 0; x < w; x++) {
      let cnt = 0;
      for (let y = ry0; y < ry1; y++) if (isNonWhite(rgb, (y * w + x) * 3)) cnt++;
      colCounts[x] = cnt;
    }
    const xs = [0];
    for (let k = 1; k < cols; k++) {
      xs.push(findValley(colCounts, (w * k) / cols, (w / cols) * 0.36));
    }
    xs.push(w);
    for (let k = 0; k < cols; k++) {
      cells.push(extractCellRgba(rgb, w, xs[k], ry0, xs[k + 1], ry1));
    }
  }
  return cells;
}

function downsampleCell(c, scale) {
  const sw = c.bx1 - c.bx0 + 1;
  const sh = c.by1 - c.by0 + 1;
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const tmp = Buffer.alloc(dw * dh * 4);
  const invS = 1 / scale;
  for (let dy = 0; dy < dh; dy++) {
    const sy0 = c.by0 + dy * invS;
    const sy1 = Math.min(c.by1 + 1, c.by0 + (dy + 1) * invS);
    for (let dx = 0; dx < dw; dx++) {
      const sx0 = c.bx0 + dx * invS;
      const sx1 = Math.min(c.bx1 + 1, c.bx0 + (dx + 1) * invS);

      let aSum = 0, wSum = 0, rSum = 0, gSum = 0, bSum = 0, darkCount = 0, opCount = 0;
      let drSum = 0, dgSum = 0, dbSum = 0;
      const iy0 = Math.floor(sy0), iy1 = Math.min(c.ch - 1, Math.floor(sy1));
      const ix0 = Math.floor(sx0), ix1 = Math.min(c.cw - 1, Math.floor(sx1));
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const wt = wx * wy;
          const si = (sy * c.cw + sx) * 4;
          const a = c.rgba[si + 3] / 255;
          wSum += wt;
          aSum += wt * a;
          if (a > 0.5) {
            const r = c.rgba[si], g = c.rgba[si + 1], b = c.rgba[si + 2];
            rSum += wt * r;
            gSum += wt * g;
            bSum += wt * b;
            opCount += wt;
            if (r + g + b < 150) {
              darkCount += wt;
              drSum += wt * r;
              dgSum += wt * g;
              dbSum += wt * b;
            }
          }
        }
      }
      const di = (dy * dw + dx) * 4;
      const alphaFrac = wSum > 0 ? aSum / wSum : 0;
      if (alphaFrac >= 0.42 && opCount > 0) {
        if (darkCount >= opCount * 0.36 && darkCount > 0) {
          tmp[di] = Math.round(drSum / darkCount);
          tmp[di + 1] = Math.round(dgSum / darkCount);
          tmp[di + 2] = Math.round(dbSum / darkCount);
        } else {
          tmp[di] = Math.round(rSum / opCount);
          tmp[di + 1] = Math.round(gSum / opCount);
          tmp[di + 2] = Math.round(bSum / opCount);
        }
        tmp[di + 3] = 255;
      }
    }
  }

  for (let dy = 1; dy < dh - 1; dy++) {
    for (let dx = 1; dx < dw - 1; dx++) {
      const di = (dy * dw + dx) * 4;
      if (tmp[di + 3] === 0) continue;
      let nb = 0;
      if (tmp[((dy - 1) * dw + dx) * 4 + 3] > 0) nb++;
      if (tmp[((dy + 1) * dw + dx) * 4 + 3] > 0) nb++;
      if (tmp[(dy * dw + dx - 1) * 4 + 3] > 0) nb++;
      if (tmp[(dy * dw + dx + 1) * 4 + 3] > 0) nb++;
      if (nb === 0) tmp[di + 3] = 0;
    }
  }

  // Seal any accidental tiny interior pinholes (<= 16 px) surrounded by opaque sprite body
  const vis = new Uint8Array(dw * dh);
  const bq = new Int32Array(dw * dh);
  let bqh = 0, bqt = 0;
  for (let dx = 0; dx < dw; dx++) {
    for (const dy of [0, dh - 1]) {
      const p = dy * dw + dx;
      if (!vis[p] && tmp[p * 4 + 3] === 0) { vis[p] = 1; bq[bqt++] = p; }
    }
  }
  for (let dy = 0; dy < dh; dy++) {
    for (const dx of [0, dw - 1]) {
      const p = dy * dw + dx;
      if (!vis[p] && tmp[p * 4 + 3] === 0) { vis[p] = 1; bq[bqt++] = p; }
    }
  }
  while (bqh < bqt) {
    const p = bq[bqh++];
    const px = p % dw, py = (p / dw) | 0;
    for (const [nx, ny] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
      if (nx < 0 || nx >= dw || ny < 0 || ny >= dh) continue;
      const np = ny * dw + nx;
      if (!vis[np] && tmp[np * 4 + 3] === 0) { vis[np] = 1; bq[bqt++] = np; }
    }
  }
  for (let start = 0; start < dw * dh; start++) {
    if (vis[start] || tmp[start * 4 + 3] > 0) continue;
    let hh = 0, ht = 0;
    vis[start] = 1;
    bq[ht++] = start;
    while (hh < ht) {
      const p = bq[hh++];
      const px = p % dw, py = (p / dw) | 0;
      for (const [nx, ny] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
        if (nx < 0 || nx >= dw || ny < 0 || ny >= dh) continue;
        const np = ny * dw + nx;
        if (!vis[np] && tmp[np * 4 + 3] === 0) { vis[np] = 1; bq[ht++] = np; }
      }
    }
    if (ht <= 16) {
      let rS = 0, gS = 0, bS = 0, cnt = 0;
      for (let k = 0; k < ht; k++) {
        const p = bq[k], px = p % dw, py = (p / dw) | 0;
        for (const [nx, ny] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
          if (nx < 0 || nx >= dw || ny < 0 || ny >= dh) continue;
          const ni = (ny * dw + nx) * 4;
          if (tmp[ni + 3] > 0) { rS += tmp[ni]; gS += tmp[ni + 1]; bS += tmp[ni + 2]; cnt++; }
        }
      }
      if (cnt > 0) {
        const rr = Math.round(rS / cnt), gg = Math.round(gS / cnt), bb = Math.round(bS / cnt);
        for (let k = 0; k < ht; k++) {
          const di = bq[k] * 4;
          tmp[di] = rr; tmp[di + 1] = gg; tmp[di + 2] = bb; tmp[di + 3] = 255;
        }
      }
    }
  }
  return { dw, dh, tmp };
}

function pasteIntoAtlas(atlas, atlasW, atlasH, f, tmpObj, anchorMode, specId) {
  const { dw, dh, tmp } = tmpObj;
  let tx0 = dw, tx1 = -1, ty0 = dh, ty1 = -1;
  let torsoSumX = 0, torsoN = 0;
  for (let dy = 0; dy < dh; dy++) {
    for (let dx = 0; dx < dw; dx++) {
      if (tmp[(dy * dw + dx) * 4 + 3] === 0) continue;
      if (dx < tx0) tx0 = dx;
      if (dx > tx1) tx1 = dx;
      if (dy < ty0) ty0 = dy;
      if (dy > ty1) ty1 = dy;
      const inBand = anchorMode === "walk"
        ? (dy >= dh * 0.14 && dy <= dh * 0.46) // голова и торс: плавное скольжение без горизонтального дёргания при шаге
        : (dy >= dh * 0.48 && dy <= dh * 0.94);
      if (inBand) {
        torsoSumX += dx;
        torsoN++;
      }
    }
  }
  const coreCenterX = torsoN > 0 ? Math.round(torsoSumX / torsoN) : Math.round((tx0 + tx1) / 2);
  let anchorOffsetX = coreCenterX;
  if (anchorMode === "main") {
    anchorOffsetX = f === 5 ? Math.round(coreCenterX - (specId === "cutter" ? 8 : 4)) : f === 7 ? Math.round((tx0 + tx1) / 2) : coreCenterX;
  }
  const pasteX = f * CELL_W + ANCHOR_X - anchorOffsetX;
  const pasteY = ANCHOR_Y - ty1;

  for (let dy = 0; dy < dh; dy++) {
    const ay = pasteY + dy;
    if (ay < 0 || ay >= atlasH) continue;
    for (let dx = 0; dx < dw; dx++) {
      const si = (dy * dw + dx) * 4;
      if (tmp[si + 3] === 0) continue;
      const ax = pasteX + dx;
      if (ax < f * CELL_W || ax >= (f + 1) * CELL_W) continue;
      const ai = (ay * atlasW + ax) * 4;
      atlas[ai] = tmp[si];
      atlas[ai + 1] = tmp[si + 1];
      atlas[ai + 2] = tmp[si + 2];
      atlas[ai + 3] = 255;
    }
  }
}

function buildAtlas(spec) {
  const cells = splitGridCells(spec.src, 4, 2);
  const idle = cells[0];
  const idleH = Math.max(1, idle.by1 - idle.by0 + 1);
  const scale = spec.targetH / idleH;

  const atlasW = CELL_W * FRAMES;
  const atlasH = CELL_H;
  const atlas = Buffer.alloc(atlasW * atlasH * 4);

  for (let f = 0; f < FRAMES; f++) {
    pasteIntoAtlas(atlas, atlasW, atlasH, f, downsampleCell(cells[f], scale), "main", spec.id);
  }

  fs.mkdirSync("src/assets/sprites", { recursive: true });
  const outPath = `src/assets/sprites/${spec.id}.png`;
  fs.writeFileSync(outPath, encodePngRgba(atlasW, atlasH, atlas));
  console.log(`Built ${outPath} (${atlasW}x${atlasH}, scale=${scale.toFixed(3)})`);
  return { id: spec.id, atlasW, atlasH, atlas };
}

function splitStripComponents(filePath, expectedCount) {
  const { w, h, rgb } = decodeJpgToRgb(filePath);
  const fg = (p) => isNonWhite(rgb, p * 3);
  const vis = new Uint8Array(w * h);
  const q = new Int32Array(w * h);
  const comps = [];
  for (let s = 0; s < w * h; s++) {
    if (vis[s] || !fg(s)) continue;
    let qh = 0, qt = 0;
    vis[s] = 1;
    q[qt++] = s;
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    const pts = [];
    while (qh < qt) {
      const p = q[qh++];
      pts.push(p);
      const x = p % w, y = (p / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && !vis[p - 1] && fg(p - 1)) { vis[p - 1] = 1; q[qt++] = p - 1; }
      if (x + 1 < w && !vis[p + 1] && fg(p + 1)) { vis[p + 1] = 1; q[qt++] = p + 1; }
      if (y > 0 && !vis[p - w] && fg(p - w)) { vis[p - w] = 1; q[qt++] = p - w; }
      if (y + 1 < h && !vis[p + w] && fg(p + w)) { vis[p + w] = 1; q[qt++] = p + w; }
    }
    if (qt > 800) comps.push({ x0, x1, y0, y1, cx: (x0 + x1) / 2, pts });
  }
  comps.sort((a, b) => a.cx - b.cx);
  if (comps.length !== expectedCount) {
    return splitGridCells(filePath, expectedCount, 1);
  }
  const pad = 40;
  return comps.map((c) => {
    const bw = c.x1 - c.x0 + 1;
    const bh = c.y1 - c.y0 + 1;
    const cw = bw + pad * 2;
    const ch = bh + pad * 2;
    const subRgb = Buffer.alloc(cw * ch * 3, 255);
    const keepMask = new Uint8Array(cw * ch);
    for (const p of c.pts) {
      const ox = (p % w) - c.x0 + pad;
      const oy = ((p / w) | 0) - c.y0 + pad;
      keepMask[oy * cw + ox] = 1;
    }
    // Expand 4px border around component so crisp white/AA fringe extracts identically
    for (let y = Math.max(0, c.y0 - 4); y <= Math.min(h - 1, c.y1 + 4); y++) {
      for (let x = Math.max(0, c.x0 - 4); x <= Math.min(w - 1, c.x1 + 4); x++) {
        const dx = x - c.x0 + pad;
        const dy = y - c.y0 + pad;
        let near = false;
        for (let oy = -3; oy <= 3 && !near; oy++) {
          for (let ox = -3; ox <= 3; ox++) {
            const nx = dx + ox, ny = dy + oy;
            if (nx >= 0 && nx < cw && ny >= 0 && ny < ch && keepMask[ny * cw + nx]) { near = true; break; }
          }
        }
        if (!near) continue;
        const si = (y * w + x) * 3;
        const di = (dy * cw + dx) * 3;
        subRgb[di] = rgb[si];
        subRgb[di + 1] = rgb[si + 1];
        subRgb[di + 2] = rgb[si + 2];
      }
    }
    return extractCellRgba(subRgb, cw, 0, 0, cw, ch);
  });
}

function makeBlankCell(cw, ch) {
  return { cw, ch, rgba: Buffer.alloc(cw * ch * 4), bx0: cw, by0: ch, bx1: -1, by1: -1 };
}

function cloneCell(c, padX = 0, padY = 0) {
  const cw = c.cw + padX * 2;
  const ch = c.ch + padY * 2;
  const out = makeBlankCell(cw, ch);
  for (let y = 0; y < c.ch; y++) {
    for (let x = 0; x < c.cw; x++) {
      const si = (y * c.cw + x) * 4;
      if (c.rgba[si + 3] === 0) continue;
      const di = ((y + padY) * cw + (x + padX)) * 4;
      out.rgba[di] = c.rgba[si];
      out.rgba[di + 1] = c.rgba[si + 1];
      out.rgba[di + 2] = c.rgba[si + 2];
      out.rgba[di + 3] = c.rgba[si + 3];
    }
  }
  return recomputeBBox(out);
}

function recomputeBBox(c) {
  let bx0 = c.cw, by0 = c.ch, bx1 = -1, by1 = -1;
  for (let y = 0; y < c.ch; y++) {
    for (let x = 0; x < c.cw; x++) {
      if (c.rgba[(y * c.cw + x) * 4 + 3] > 0) {
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
    }
  }
  c.bx0 = bx0; c.by0 = by0; c.bx1 = bx1; c.by1 = by1;
  return c;
}

function getOpaqueSpans(c, y) {
  const spans = [];
  if (y < 0 || y >= c.ch) return spans;
  let inS = false, s0 = 0;
  for (let x = 0; x < c.cw; x++) {
    const on = c.rgba[(y * c.cw + x) * 4 + 3] > 0;
    if (on && !inS) { inS = true; s0 = x; }
    else if (!on && inS) { inS = false; spans.push([s0, x - 1]); }
  }
  if (inS) spans.push([s0, c.cw - 1]);
  return spans;
}

function copyMaskedRegion(c, mask) {
  const out = makeBlankCell(c.cw, c.ch);
  for (let p = 0; p < c.cw * c.ch; p++) {
    if (!mask[p]) continue;
    const i = p * 4;
    if (c.rgba[i + 3] === 0) continue;
    out.rgba[i] = c.rgba[i];
    out.rgba[i + 1] = c.rgba[i + 1];
    out.rgba[i + 2] = c.rgba[i + 2];
    out.rgba[i + 3] = c.rgba[i + 3];
  }
  return recomputeBBox(out);
}

function clearMaskedRegion(c, mask) {
  for (let p = 0; p < c.cw * c.ch; p++) {
    if (mask[p]) {
      const i = p * 4;
      c.rgba[i] = 0; c.rgba[i + 1] = 0; c.rgba[i + 2] = 0; c.rgba[i + 3] = 0;
    }
  }
}

function rotateComposite(dst, layer, pivX, pivY, deg, shiftX = 0, shiftY = 0, tint = [1, 1, 1], behind = false) {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const tw = dst.cw, th = dst.ch;
  const tmp = Buffer.alloc(tw * th * 4);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const dx = x - (pivX + shiftX);
      const dy = y - (pivY + shiftY);
      const sx = pivX + dx * cos + dy * sin;
      const sy = pivY - dx * sin + dy * cos;
      const ix = Math.round(sx), iy = Math.round(sy);
      if (ix < 0 || ix >= layer.cw || iy < 0 || iy >= layer.ch) continue;
      const si = (iy * layer.cw + ix) * 4;
      if (layer.rgba[si + 3] < 128) continue;
      const di = (y * tw + x) * 4;
      tmp[di] = Math.min(255, Math.max(0, Math.round(layer.rgba[si] * tint[0])));
      tmp[di + 1] = Math.min(255, Math.max(0, Math.round(layer.rgba[si + 1] * tint[1])));
      tmp[di + 2] = Math.min(255, Math.max(0, Math.round(layer.rgba[si + 2] * tint[2])));
      tmp[di + 3] = 255;
    }
  }
  for (let p = 0; p < tw * th; p++) {
    const i = p * 4;
    if (tmp[i + 3] === 0) continue;
    if (behind && dst.rgba[i + 3] > 0) continue;
    dst.rgba[i] = tmp[i];
    dst.rgba[i + 1] = tmp[i + 1];
    dst.rgba[i + 2] = tmp[i + 2];
    dst.rgba[i + 3] = 255;
  }
}

function scaleCellTint(c, mask, rgbMult) {
  for (let p = 0; p < c.cw * c.ch; p++) {
    if (mask && !mask[p]) continue;
    const i = p * 4;
    if (c.rgba[i + 3] === 0) continue;
    const r = c.rgba[i], g = c.rgba[i + 1], b = c.rgba[i + 2];
    if (r + g + b < 72) continue; // preserve dark ink outlines
    c.rgba[i] = Math.min(255, Math.max(0, Math.round(r * rgbMult[0])));
    c.rgba[i + 1] = Math.min(255, Math.max(0, Math.round(g * rgbMult[1])));
    c.rgba[i + 2] = Math.min(255, Math.max(0, Math.round(b * rgbMult[2])));
  }
}

function drawInkEdgeAndStroke(c, p0x, p0y, p1x, p1y, radius = 2.6, col = [14, 16, 20]) {
  const steps = Math.ceil(Math.hypot(p1x - p0x, p1y - p0y) * 2);
  const r2 = radius * radius;
  for (let s = 0; s <= steps; s++) {
    const t = steps > 0 ? s / steps : 0;
    const cx = p0x + (p1x - p0x) * t;
    const cy = p0y + (p1y - p0y) * t;
    for (let dy = -Math.ceil(radius); dy <= Math.ceil(radius); dy++) {
      for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const px = Math.round(cx + dx), py = Math.round(cy + dy);
        if (px < 0 || px >= c.cw || py < 0 || py >= c.ch) continue;
        const i = (py * c.cw + px) * 4;
        if (c.rgba[i + 3] === 0) continue;
        c.rgba[i] = col[0]; c.rgba[i + 1] = col[1]; c.rgba[i + 2] = col[2]; c.rgba[i + 3] = 255;
      }
    }
  }
}

function addCrispOutline(c, col = [14, 16, 20], thickness = 2) {
  for (let pass = 0; pass < thickness; pass++) {
    const add = [];
    for (let y = 1; y < c.ch - 1; y++) {
      for (let x = 1; x < c.cw - 1; x++) {
        const p = y * c.cw + x;
        if (c.rgba[p * 4 + 3] > 0) continue;
        if (
          c.rgba[(p - 1) * 4 + 3] > 0 ||
          c.rgba[(p + 1) * 4 + 3] > 0 ||
          c.rgba[(p - c.cw) * 4 + 3] > 0 ||
          c.rgba[(p + c.cw) * 4 + 3] > 0
        ) add.push(p);
      }
    }
    for (const p of add) {
      const i = p * 4;
      c.rgba[i] = col[0]; c.rgba[i + 1] = col[1]; c.rgba[i + 2] = col[2]; c.rgba[i + 3] = 255;
    }
  }
}

function pruneTinyIslands(c, minPts = 220) {
  const cw = c.cw, ch = c.ch;
  const vis = new Uint8Array(cw * ch);
  const q = new Int32Array(cw * ch);
  for (let s = 0; s < cw * ch; s++) {
    if (vis[s] || c.rgba[s * 4 + 3] === 0) continue;
    let qh = 0, qt = 0;
    vis[s] = 1; q[qt++] = s;
    while (qh < qt) {
      const p = q[qh++];
      const x = p % cw, y = (p / cw) | 0;
      if (x > 0 && !vis[p - 1] && c.rgba[(p - 1) * 4 + 3] > 0) { vis[p - 1] = 1; q[qt++] = p - 1; }
      if (x + 1 < cw && !vis[p + 1] && c.rgba[(p + 1) * 4 + 3] > 0) { vis[p + 1] = 1; q[qt++] = p + 1; }
      if (y > 0 && !vis[p - cw] && c.rgba[(p - cw) * 4 + 3] > 0) { vis[p - cw] = 1; q[qt++] = p - cw; }
      if (y + 1 < ch && !vis[p + cw] && c.rgba[(p + cw) * 4 + 3] > 0) { vis[p + cw] = 1; q[qt++] = p + cw; }
    }
    if (qt < minPts) {
      for (let k = 0; k < qt; k++) {
        const i = q[k] * 4;
        c.rgba[i] = 0; c.rgba[i + 1] = 0; c.rgba[i + 2] = 0; c.rgba[i + 3] = 0;
      }
    }
  }
}

function findTorsoAndGapMasks(c, shoulderFracY, armpitMaxFracY, forkMinFracY, shoulderOffX = 0) {
  const sw = c.bx1 - c.bx0 + 1;
  const sh = c.by1 - c.by0 + 1;
  const shoulderY = Math.round(c.by0 + sh * shoulderFracY);
  const armpitMaxY = Math.round(c.by0 + sh * armpitMaxFracY);
  const forkMinY = Math.round(c.by0 + sh * forkMinFracY);

  // Measure torso span at belt/waist (~0.48 * sh) taking widest continuous central span
  const waistY = Math.round(c.by0 + sh * 0.48);
  const wSpans = getOpaqueSpans(c, waistY).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
  const waistSpan = wSpans[0] || [c.bx0, c.bx1];
  const torsoCx = Math.round((waistSpan[0] + waistSpan[1]) / 2);

  // Left/near arm mask: scan downward where left span is separated by white space from torso
  const nearArmMask = new Uint8Array(c.cw * c.ch);
  let armpitY = Math.round(c.by0 + sh * 0.34);
  let armpitRightX = waistSpan[0];
  let foundGap = false;
  let armBottomY = armpitY;
  for (let y = shoulderY; y <= armpitMaxY; y++) {
    const sp = getOpaqueSpans(c, y);
    if (sp.length >= 2) {
      const left = sp[0];
      const next = sp[1];
      if (left[1] < waistSpan[0] + 18 && next[0] - left[1] >= 2) {
        if (!foundGap) {
          foundGap = true;
          armpitY = y;
          armpitRightX = left[1];
        }
        armBottomY = y;
        for (let x = left[0]; x <= left[1]; x++) nearArmMask[y * c.cw + x] = 1;
      }
    }
  }
  // Extend nearArmMask upward around the shoulder joint cleanly all the way up to collar/shoulder top
  const shoulderCapTopY = Math.round(c.by0 + sh * (shoulderFracY - 0.06));
  const pivX = Math.round(armpitRightX - 8 + shoulderOffX);
  const pivY = Math.round(armpitY - Math.round(sh * 0.055));
  for (let y = shoulderCapTopY; y < armpitY; y++) {
    const t = (y - shoulderCapTopY) / Math.max(1, armpitY - shoulderCapTopY);
    const seamX = Math.round(armpitRightX + 4 + (1 - t) * 14);
    const sp = getOpaqueSpans(c, y);
    if (sp.length > 0) {
      for (let x = sp[0][0]; x <= Math.min(seamX, sp[sp.length - 1][1]); x++) {
        if (c.rgba[(y * c.cw + x) * 4 + 3] > 0) nearArmMask[y * c.cw + x] = 1;
      }
    }
  }
  // Catch hanging fingertips/gloves below armBottomY
  for (let y = armBottomY + 1; y <= Math.min(c.by1, armpitMaxY + Math.round(sh * 0.08)); y++) {
    const sp = getOpaqueSpans(c, y);
    if (sp.length >= 2 && sp[0][1] < waistSpan[0] + 12) {
      for (let x = sp[0][0]; x <= sp[0][1]; x++) nearArmMask[y * c.cw + x] = 1;
    }
  }

  // Build torso-chest right edge cleanly from neck down to belt (`torsoRightByY`) using lower rib anchor
  let ribRightX = waistSpan[1];
  for (let y = Math.round(c.by0 + sh * 0.36); y <= Math.round(c.by0 + sh * 0.52); y++) {
    const sp = getOpaqueSpans(c, y);
    const body = sp.find((s) => s[0] <= torsoCx && s[1] >= torsoCx);
    if (body && (sp.length >= 2 || body[1] < ribRightX + 20)) {
      if (sp.length >= 2) ribRightX = Math.min(ribRightX, body[1]);
    }
  }
  // Far/right arm mask: EVERYTHING projecting strictly past chest right edge (even high fists & low Cutter fingertips down to 0.60*sh)
  const farArmMask = new Uint8Array(c.cw * c.ch);
  const farScanY0 = Math.round(c.by0 + sh * 0.14);
  const farScanY1 = Math.round(c.by0 + sh * 0.60);
  for (let y = farScanY0; y <= farScanY1; y++) {
    const sp = getOpaqueSpans(c, y);
    const body = sp.find((s) => s[0] <= torsoCx + 24 && s[1] >= torsoCx - 24);
    const edgeLimit = body && sp.length >= 2 ? Math.min(body[1], ribRightX + 8) : ribRightX + 2;
    for (const s of sp) {
      if (s[0] > edgeLimit + 2) {
        if (s[0] > ribRightX - 8) {
          for (let x = s[0]; x <= s[1]; x++) farArmMask[y * c.cw + x] = 1;
        }
      } else if (s === body && s[1] > edgeLimit + 8 && y >= Math.round(c.by0 + sh * 0.25)) {
        for (let x = edgeLimit; x <= s[1]; x++) farArmMask[y * c.cw + x] = 1;
      }
    }
  }

  // Leg fork Y separating back leg (left span) vs front leg (right span)
  let forkY = Math.round(c.by0 + sh * 0.72);
  for (let y = forkMinY; y < Math.round(c.by0 + sh * 0.88); y++) {
    const sp = getOpaqueSpans(c, y);
    if (sp.length >= 2) { forkY = y; break; }
  }
  const backLegMask = new Uint8Array(c.cw * c.ch);
  const frontLegMask = new Uint8Array(c.cw * c.ch);
  let forkSplitX = torsoCx;
  const fSp = getOpaqueSpans(c, forkY);
  if (fSp.length >= 2) forkSplitX = Math.round((fSp[0][1] + fSp[1][0]) / 2);

  for (let y = forkY; y <= c.by1; y++) {
    const sp = getOpaqueSpans(c, y);
    if (sp.length >= 2) {
      for (let x = sp[0][0]; x <= sp[0][1]; x++) backLegMask[y * c.cw + x] = 1;
      for (let x = sp[sp.length - 1][0]; x <= sp[sp.length - 1][1]; x++) frontLegMask[y * c.cw + x] = 1;
    } else if (sp.length === 1) {
      const mid = (sp[0][0] + sp[0][1]) / 2;
      const tgt = mid < forkSplitX ? backLegMask : frontLegMask;
      for (let x = sp[0][0]; x <= sp[0][1]; x++) tgt[y * c.cw + x] = 1;
    }
  }

  return {
    sw, sh, waistSpan, torsoCx, ribRightX,
    shoulderY, armpitY, armpitRightX, pivX, pivY,
    nearArmMask, farArmMask,
    forkY, forkSplitX, backLegMask, frontLegMask,
  };
}

function extractRunnerForwardArmTemplate(rawCells) {
  // Use Cell 2's naturally bent forward-pumping sprint arm (zero pistol, zero satchel, crisp teal sleeve + fingerless glove)
  const c2 = cloneCell(rawCells[2], 44, 24);
  const sh = c2.by1 - c2.by0 + 1;
  const info = findTorsoAndGapMasks(c2, 0.28, 0.50, 0.58, -6);
  const arm = copyMaskedRegion(c2, info.farArmMask);
  // Add only a small 11px circular shoulder cap centered at the pivot so NO torso/harness lump swings backward on rotation
  const pivX = info.ribRightX - 4;
  const pivY = Math.round(c2.by0 + sh * 0.28);
  for (let dy = -11; dy <= 11; dy++) {
    for (let dx = -11; dx <= 11; dx++) {
      if (dx * dx + dy * dy > 121) continue;
      const x = pivX + dx, y = pivY + dy;
      if (x < 0 || x >= c2.cw || y < 0 || y >= c2.ch) continue;
      const i = (y * c2.cw + x) * 4;
      if (c2.rgba[i + 3] === 0) continue;
      arm.rgba[i] = c2.rgba[i];
      arm.rgba[i + 1] = c2.rgba[i + 1];
      arm.rgba[i + 2] = c2.rgba[i + 2];
      arm.rgba[i + 3] = 255;
    }
  }
  pruneTinyIslands(arm, 80);
  recomputeBBox(arm);
  return { arm, sh, pivX, pivY };
}

function stampScaledRotatedArm(dst, src, srcPivX, srcPivY, dstPivX, dstPivY, scale, deg, tint = [1, 1, 1], behind = false) {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const tw = dst.cw, th = dst.ch;
  const tmp = Buffer.alloc(tw * th * 4);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const dx = (x - dstPivX) / scale;
      const dy = (y - dstPivY) / scale;
      const sx = srcPivX + dx * cos + dy * sin;
      const sy = srcPivY - dx * sin + dy * cos;
      const ix = Math.round(sx), iy = Math.round(sy);
      if (ix < 0 || ix >= src.cw || iy < 0 || iy >= src.ch) continue;
      const si = (iy * src.cw + ix) * 4;
      if (src.rgba[si + 3] < 128) continue;
      const di = (y * tw + x) * 4;
      tmp[di] = Math.min(255, Math.max(0, Math.round(src.rgba[si] * tint[0])));
      tmp[di + 1] = Math.min(255, Math.max(0, Math.round(src.rgba[si + 1] * tint[1])));
      tmp[di + 2] = Math.min(255, Math.max(0, Math.round(src.rgba[si + 2] * tint[2])));
      tmp[di + 3] = 255;
    }
  }
  for (let p = 0; p < tw * th; p++) {
    const i = p * 4;
    if (tmp[i + 3] === 0) continue;
    if (behind && dst.rgba[i + 3] > 0) continue;
    dst.rgba[i] = tmp[i];
    dst.rgba[i + 1] = tmp[i + 1];
    dst.rgba[i + 2] = tmp[i + 2];
    dst.rgba[i + 3] = 255;
  }
}

function extractRunnerPistol() {
  const cells = splitGridCells("src/assets/images/sheet_runner_1795773742123.jpg", 4, 2);
  const c5 = cloneCell(cells[5], 12, 12);
  const sh = c5.by1 - c5.by0 + 1;
  // Isolate horizontal cyber-pistol on c5 (right of hand knuckle edge, stripping warm orange muzzle flash)
  const gun = makeBlankCell(c5.cw, c5.ch);
  const scanY0 = Math.round(c5.by0 + sh * 0.21);
  const scanY1 = Math.round(c5.by0 + sh * 0.44);
  const gunMinX = Math.round(c5.bx0 + (c5.bx1 - c5.bx0) * 0.65);
  for (let y = scanY0; y <= scanY1; y++) {
    for (let x = gunMinX; x <= c5.bx1; x++) {
      const i = (y * c5.cw + x) * 4;
      if (c5.rgba[i + 3] === 0) continue;
      const r = c5.rgba[i], g = c5.rgba[i + 1], b = c5.rgba[i + 2];
      // Exclude warm yellow/orange muzzle flash
      if (r > b + 24 && r > 118) continue;
      gun.rgba[i] = Math.min(255, Math.round(r * 1.14 + (b >= r ? 12 : 0)));
      gun.rgba[i + 1] = Math.min(255, Math.round(g * 1.14 + (b >= r ? 14 : 0)));
      gun.rgba[i + 2] = Math.min(255, Math.round(b * 1.16 + (b >= r ? 16 : 0)));
      gun.rgba[i + 3] = 255;
    }
  }
  pruneTinyIslands(gun, 60);
  recomputeBBox(gun);
  addCrispOutline(gun, [12, 16, 20], 1);
  recomputeBBox(gun);
  const gw = gun.bx1 - gun.bx0 + 1;
  const gh = gun.by1 - gun.by0 + 1;
  // Grip pivot anchored near heel of grip so entire barrel & slide extend forward cleanly past fist
  const gripX = Math.round(gun.bx0 + gw * 0.14);
  const gripY = Math.round(gun.by0 + gh * 0.70);
  return { gun, gw, gh, gripX, gripY };
}

function findMaskHandTip(c, mask, preferSide, sh) {
  const minY = Math.round(c.by0 + sh * 0.24);
  const maxY = Math.round(c.by0 + sh * 0.56);
  let sumX = 0, sumY = 0, cnt = 0;
  let extX = preferSide === "left" ? c.cw : -1;
  for (let y = minY; y <= maxY; y++) {
    for (let x = 0; x < c.cw; x++) {
      const p = y * c.cw + x;
      if (!mask[p] || c.rgba[p * 4 + 3] === 0) continue;
      if (preferSide === "left" && x < extX) extX = x;
      if (preferSide === "right" && x > extX) extX = x;
    }
  }
  if (extX < 0 || extX >= c.cw) return { x: Math.round((c.bx0 + c.bx1) / 2), y: Math.round(c.by0 + sh * 0.40) };
  for (let y = minY; y <= maxY; y++) {
    for (let x = 0; x < c.cw; x++) {
      const p = y * c.cw + x;
      if (!mask[p] || c.rgba[p * 4 + 3] === 0) continue;
      if (Math.abs(x - extX) <= 18) {
        sumX += x; sumY += y; cnt++;
      }
    }
  }
  return cnt > 0
    ? { x: Math.round(sumX / cnt), y: Math.round(sumY / cnt) }
    : { x: extX, y: Math.round(c.by0 + sh * 0.42) };
}

function buildRunnerRunCells() {
  const raw = splitStripComponents("src/assets/images/run_runner_step_right_1795866714127.jpg", 4);
  const fwdArmTmpl = extractRunnerForwardArmTemplate(raw);
  const pistol = extractRunnerPistol();

  // Compute exact gloved fist center inside fwdArmTmpl.arm (far-right / top-right tip of bent pumping arm)
  let fwdHandSumX = 0, fwdHandSumY = 0, fwdHandCnt = 0;
  const fwdMaxX = fwdArmTmpl.arm.bx1;
  for (let y = fwdArmTmpl.arm.by0; y <= fwdArmTmpl.arm.by1; y++) {
    for (let x = Math.max(fwdArmTmpl.arm.bx0, fwdMaxX - 24); x <= fwdMaxX; x++) {
      const i = (y * fwdArmTmpl.arm.cw + x) * 4;
      if (fwdArmTmpl.arm.rgba[i + 3] === 0) continue;
      if (y <= fwdArmTmpl.arm.by0 + Math.round((fwdArmTmpl.arm.by1 - fwdArmTmpl.arm.by0) * 0.65)) {
        fwdHandSumX += x; fwdHandSumY += y; fwdHandCnt++;
      }
    }
  }
  const tmplHandX = fwdHandCnt > 0 ? fwdHandSumX / fwdHandCnt : fwdMaxX - 10;
  const tmplHandY = fwdHandCnt > 0 ? fwdHandSumY / fwdHandCnt : fwdArmTmpl.arm.by0 + 16;

  const rightOrder = [3, 0, 1, 2];
  const rightCells = rightOrder.map((idx, fIdx) => {
    const c = cloneCell(raw[idx], 44, 24);
    const sh = c.by1 - c.by0 + 1;
    const info = findTorsoAndGapMasks(c, 0.28, 0.50, 0.58, -6);
    const trailHand = findMaskHandTip(c, info.nearArmMask, "left", sh);
    // Stamp pistol angled down-back in Runner's trailing near fist (matching Cell 1 sprite pose, clearing back knee cleanly)
    const pScale = (sh / 380) * 0.72;
    const gunDeg = fIdx === 0 ? 104 : fIdx === 1 ? 116 : fIdx === 2 ? 122 : 114;
    const handOffX = fIdx === 0 ? -3 : 2;
    const handOffY = fIdx === 0 ? 8 : 8;
    stampScaledRotatedArm(c, pistol.gun, pistol.gripX, pistol.gripY, trailHand.x + handOffX, trailHand.y + handOffY, pScale, gunDeg, [1.0, 1.0, 1.0], false);
    drawInkEdgeAndStroke(c, trailHand.x + handOffX - 4, trailHand.y + handOffY - 2, trailHand.x + handOffX + 2, trailHand.y + handOffY + 2, 3.8, [24, 28, 34]);
    addCrispOutline(c, [12, 16, 20], 1);
    return recomputeBBox(c);
  });

  // Clean back-arm fallback from raw[0] for upright comp frame (where original near arm hugged hip pouches)
  const raw0Clone = cloneCell(raw[0], 44, 24);
  const raw0Info = findTorsoAndGapMasks(raw0Clone, 0.28, 0.50, 0.58, -6);
  const raw0BackArm = copyMaskedRegion(raw0Clone, raw0Info.nearArmMask);

  const makeLeftFrom = (srcCell, mode) => {
    const c = cloneCell(srcCell);
    const info = findTorsoAndGapMasks(c, 0.28, 0.50, 0.58, -6);
    const beltY = Math.round(c.by0 + info.sh * 0.50);
    const hipY = Math.round(c.by0 + info.sh * 0.58);

    const pocketBandY0 = Math.round(c.by0 + info.sh * 0.53);
    const pocketBandY1 = Math.round(c.by0 + info.sh * 0.68);
    const pocketLayer = makeBlankCell(c.cw, c.ch);
    const frontHipMask = new Uint8Array(c.cw * c.ch);
    const rearHipMask = new Uint8Array(c.cw * c.ch);

    for (let y = beltY; y <= c.by1; y++) {
      const split = Math.round(info.forkSplitX + (y < info.forkY ? ((y - info.forkY) / Math.max(1, info.forkY - beltY)) * 18 : 0));
      for (let x = 0; x < c.cw; x++) {
        const p = y * c.cw + x;
        if (c.rgba[p * 4 + 3] === 0) continue;
        if (y >= info.forkY) {
          if (info.frontLegMask[p]) frontHipMask[p] = 1;
          else if (info.backLegMask[p]) rearHipMask[p] = 1;
        } else {
          if (x >= split) frontHipMask[p] = 1;
          else rearHipMask[p] = 1;
        }
      }
    }

    if (mode !== "comp") {
      for (let y = pocketBandY0; y <= pocketBandY1; y++) {
        const px0 = Math.round(info.torsoCx - 12);
        const px1 = Math.round(info.torsoCx + 36);
        for (let x = px0; x <= px1; x++) {
          const i = (y * c.cw + x) * 4;
          if (c.rgba[i + 3] === 0) continue;
          pocketLayer.rgba[i] = c.rgba[i];
          pocketLayer.rgba[i + 1] = c.rgba[i + 1];
          pocketLayer.rgba[i + 2] = c.rgba[i + 2];
          pocketLayer.rgba[i + 3] = 255;
        }
      }
      recomputeBBox(pocketLayer);
    }

    // Darken far leg stepping forward, subtly lift near leg swinging back so left/right stride depth swaps visibly
    scaleCellTint(c, frontHipMask, [0.64, 0.67, 0.74]);
    for (let p = 0; p < c.cw * c.ch; p++) {
      if (!rearHipMask[p]) continue;
      const i = p * 4;
      if (c.rgba[i + 3] === 0) continue;
      const r = c.rgba[i], g = c.rgba[i + 1], b = c.rgba[i + 2];
      if (r + g + b < 68) continue;
      c.rgba[i] = Math.min(255, Math.round(r * 1.26 + 8));
      c.rgba[i + 1] = Math.min(255, Math.round(g * 1.30 + 10));
      c.rgba[i + 2] = Math.min(255, Math.round(b * 1.24 + 9));
    }

    if (pocketLayer.bx1 >= pocketLayer.bx0 && mode !== "high") {
      const rxCenter = Math.round(info.torsoCx - (mode === "wide" ? 34 : 20));
      const ryCenter = Math.round(hipY + 18);
      const pCx = Math.round((pocketLayer.bx0 + pocketLayer.bx1) / 2);
      const pCy = Math.round((pocketLayer.by0 + pocketLayer.by1) / 2);
      for (let py = pocketLayer.by0; py <= pocketLayer.by1; py++) {
        for (let px = pocketLayer.bx0; px <= pocketLayer.bx1; px++) {
          const si = (py * c.cw + px) * 4;
          if (pocketLayer.rgba[si + 3] === 0) continue;
          const dx = px - pCx, dy = py - pCy;
          if ((dx * dx) / 360 + (dy * dy) / 440 > 1) continue;
          const tx = Math.round(rxCenter + dx * 0.8), ty = Math.round(ryCenter + dy * 0.8);
          if (tx < 0 || tx >= c.cw || ty < 0 || ty >= c.ch) continue;
          const ti = (ty * c.cw + tx) * 4;
          if (c.rgba[ti + 3] === 0) continue;
          c.rgba[ti] = Math.min(255, Math.round(pocketLayer.rgba[si] * 1.14));
          c.rgba[ti + 1] = Math.min(255, Math.round(pocketLayer.rgba[si + 1] * 1.14));
          c.rgba[ti + 2] = Math.min(255, Math.round(pocketLayer.rgba[si + 2] * 1.14));
        }
      }
    }

    drawInkEdgeAndStroke(c, info.torsoCx + 8, beltY + 16, info.forkSplitX - 16, info.forkY + 6, 2.0, [12, 16, 20]);

    // Copy full rear arm before clearing exposed lower near arm; in comp, carve hanging sleeve cleanly left of hip/pouches
    const backArmLayer = mode === "comp" ? cloneCell(raw0BackArm) : copyMaskedRegion(c, info.nearArmMask);
    const armClearY0 = Math.round(c.by0 + info.sh * 0.30);
    for (let y = armClearY0; y < c.ch; y++) {
      for (let x = 0; x < c.cw; x++) {
        const p = y * c.cw + x;
        const isCompArm = mode === "comp" && x <= 152 && y <= Math.round(c.by0 + info.sh * 0.56);
        if (!info.nearArmMask[p] && !isCompArm) continue;
        const i = p * 4;
        c.rgba[i] = 0; c.rgba[i + 1] = 0; c.rgba[i + 2] = 0; c.rgba[i + 3] = 0;
      }
    }
    clearMaskedRegion(c, info.farArmMask);
    pruneTinyIslands(c, 320);

    // Tuck darkened far arm neatly behind jacket back with continuous shoulder overlap
    if (backArmLayer.bx1 >= backArmLayer.bx0) {
      if (mode === "comp") {
        const dstX = Math.round(info.waistSpan[0] + 24);
        const dstY = Math.round(c.by0 + info.sh * 0.30);
        stampScaledRotatedArm(c, backArmLayer, raw0Info.pivX, raw0Info.pivY, dstX, dstY, 0.94, 8, [0.66, 0.70, 0.78], true);
      } else {
        const backDeg = mode === "high" ? 8 : 5;
        rotateComposite(c, backArmLayer, info.pivX, info.pivY, backDeg, 10, -2, [0.66, 0.70, 0.78], true);
      }
    }

    // Attach near-side bent sprint arm shifted cleanly forward; comp extends arm forward (-6deg) so hand+pistol never detach
    const shoulderJointX = mode === "comp" ? Math.round(info.waistSpan[0] + 8) : Math.round(info.waistSpan[0] - 2);
    const shoulderJointY = Math.round(c.by0 + info.sh * (mode === "comp" ? 0.28 : 0.27));
    const armScale = (info.sh / fwdArmTmpl.sh) * 1.03;
    const armDeg = mode === "comp" ? 4 : mode === "low" ? 24 : mode === "high" ? 18 : 22;
    stampScaledRotatedArm(
      c,
      fwdArmTmpl.arm,
      fwdArmTmpl.pivX,
      fwdArmTmpl.pivY,
      shoulderJointX,
      shoulderJointY,
      armScale,
      armDeg,
      [1.10, 1.10, 1.10],
      false
    );

    // Map fist grip analytically from rotated forward arm & attach cyber-pistol directly inside fist (never clamped away!)
    const rad = (armDeg * Math.PI) / 180;
    const ldx = (tmplHandX - fwdArmTmpl.pivX) * armScale;
    const ldy = (tmplHandY - fwdArmTmpl.pivY) * armScale;
    const fistX = Math.round(shoulderJointX + ldx * Math.cos(rad) - ldy * Math.sin(rad));
    const fistY = Math.round(shoulderJointY + ldx * Math.sin(rad) + ldy * Math.cos(rad));
    const pScale = (info.sh / 380) * 0.72;
    const gunFwdDeg = mode === "comp" ? -4 : mode === "low" ? -4 : mode === "high" ? -10 : -2;
    stampScaledRotatedArm(c, pistol.gun, pistol.gripX, pistol.gripY, fistX - 2, fistY + 2, pScale, gunFwdDeg, [1.0, 1.0, 1.0], false);
    drawInkEdgeAndStroke(c, fistX - 4, fistY, fistX + 2, fistY + 3, 4.0, [24, 28, 34]);

    pruneTinyIslands(c, 320);
    addCrispOutline(c, [12, 16, 20], 1);
    return recomputeBBox(c);
  };

  // Pass clean unarmed raw[3,0,1,2] into makeLeftFrom, then return [...leftCells, ...rightCells]
  const rawRightClean = rightOrder.map((idx) => cloneCell(raw[idx], 44, 24));
  const leftCells = [
    makeLeftFrom(rawRightClean[0], "comp"),
    makeLeftFrom(rawRightClean[1], "low"),
    makeLeftFrom(rawRightClean[2], "high"),
    makeLeftFrom(rawRightClean[3], "wide"),
  ];
  return [...leftCells, ...rightCells];
}

function getCutterShortsAndArmInfo(c) {
  const info = findTorsoAndGapMasks(c, 0.25, 0.56, 0.62, -2);
  // Expand nearArmMask & farArmMask aggressively across Cutter's slender torso so ZERO stray sleeve/hand spans survive
  const gloveLimitX = Math.min(info.armpitRightX - 2, info.waistSpan[0] - 4);
  const scanNearY1 = Math.round(c.by0 + info.sh * 0.62);
  for (let y = Math.round(c.by0 + info.sh * 0.42); y <= scanNearY1; y++) {
    const sp = getOpaqueSpans(c, y);
    for (const s of sp) {
      if (s[0] < gloveLimitX) {
        for (let x = s[0]; x <= Math.min(gloveLimitX, s[1]); x++) {
          if (c.rgba[(y * c.cw + x) * 4 + 3] > 0) info.nearArmMask[y * c.cw + x] = 1;
        }
      }
    }
  }
  // Measure minimum right chest boundary across ribs/waist (0.40..0.52*sh) where arm separates from body
  let chestRightX = info.waistSpan[1];
  for (let y = Math.round(c.by0 + info.sh * 0.40); y <= Math.round(c.by0 + info.sh * 0.52); y++) {
    const sp = getOpaqueSpans(c, y);
    const body = sp.find((s) => s[0] <= info.torsoCx + 10 && s[1] >= info.torsoCx - 10);
    if (body && sp.length >= 2) chestRightX = Math.min(chestRightX, body[1]);
  }
  info.chestRightX = chestRightX;
  // Clear hanging far right arm all the way down past 0.67*sh so zero detached fingertip specks remain in Passing (Cell 0)
  const scanFarY1 = Math.round(c.by0 + info.sh * 0.67);
  for (let y = Math.round(c.by0 + info.sh * 0.25); y <= scanFarY1; y++) {
    const t = (y - (c.by0 + info.sh * 0.25)) / Math.max(1, info.sh * 0.20);
    const cutX = Math.round(chestRightX + (1 - Math.min(1, t)) * 12 + (y > c.by0 + info.sh * 0.53 ? 10 : 2));
    for (let x = cutX; x < c.cw; x++) {
      if (c.rgba[(y * c.cw + x) * 4 + 3] > 0) info.farArmMask[y * c.cw + x] = 1;
    }
  }
  return info;
}

function findShortsBottomPerColumn(c, info) {
  const shortsTopY = Math.round(c.by0 + info.sh * 0.52);
  const maxShortsY = Math.round(c.by0 + info.sh * 0.635);
  const edgeY = new Int32Array(c.cw).fill(Math.round(c.by0 + info.sh * 0.565));
  for (let x = 0; x < c.cw; x++) {
    let lastCloth = shortsTopY;
    for (let y = shortsTopY; y <= maxShortsY; y++) {
      const i = (y * c.cw + x) * 4;
      if (c.rgba[i + 3] === 0) continue;
      const r = c.rgba[i], g = c.rgba[i + 1], b = c.rgba[i + 2];
      const isWarmSkin = r > 88 && r > g * 1.12 && r > b * 1.28;
      if (isWarmSkin) {
        edgeY[x] = y;
        break;
      }
      lastCloth = y;
      edgeY[x] = lastCloth + 1;
    }
  }
  return edgeY;
}

function clearExposedCutterLegsBelowShorts(c, info, shortsEdgeY) {
  const hardCutY = Math.round(c.by0 + info.sh * 0.635);
  for (let y = Math.round(c.by0 + info.sh * 0.53); y < c.ch; y++) {
    for (let x = 0; x < c.cw; x++) {
      const i = (y * c.cw + x) * 4;
      if (c.rgba[i + 3] === 0) continue;
      if (y >= hardCutY || y >= shortsEdgeY[x]) {
        c.rgba[i] = 0; c.rgba[i + 1] = 0; c.rgba[i + 2] = 0; c.rgba[i + 3] = 0;
      }
    }
  }
}

function clipRotatedLayerOutOfBackPocket(layer, c, info) {
  const clipMaxY = Math.round(c.by0 + info.sh * 0.645);
  const minAllowedX = Math.round(info.waistSpan[0] + 10);
  for (let y = 0; y < clipMaxY; y++) {
    for (let x = 0; x < minAllowedX; x++) {
      const i = (y * layer.cw + x) * 4;
      layer.rgba[i] = 0; layer.rgba[i + 1] = 0; layer.rgba[i + 2] = 0; layer.rgba[i + 3] = 0;
    }
  }
  return layer;
}

function articulateCutterRightPose(basePass, baseContact, mode) {
  if (mode === "passing") return cloneCell(basePass, 48, 28);
  if (mode === "contact") return cloneCell(baseContact, 48, 28);

  const c = cloneCell(baseContact, 48, 28);
  const info = getCutterShortsAndArmInfo(c);
  const shortsEdgeY = findShortsBottomPerColumn(c, info);
  const hipY = Math.round(c.by0 + info.sh * 0.56);
  const rearHipX = Math.round(info.torsoCx - 8);
  const frontHipX = Math.round(info.torsoCx + 12);

  // Copy leg layers starting 16px inside shorts edge so rotation stays sealed behind shorts without gaps
  const backLegLayer = copyMaskedRegion(c, info.backLegMask);
  const frontLegLayer = copyMaskedRegion(c, info.frontLegMask);
  const thighScanTop = Math.round(c.by0 + info.sh * 0.55);
  for (let y = thighScanTop; y < info.forkY; y++) {
    const sp = getOpaqueSpans(c, y);
    if (!sp.length) continue;
    const split = Math.round(info.forkSplitX + ((y - info.forkY) / Math.max(1, info.forkY - thighScanTop)) * 12);
    for (let x = Math.max(info.waistSpan[0] + 12, sp[0][0]); x <= sp[sp.length - 1][1]; x++) {
      if (y < shortsEdgeY[x] - 6) continue;
      const i = (y * c.cw + x) * 4;
      if (c.rgba[i + 3] === 0) continue;
      if (x <= split + 10) {
        backLegLayer.rgba[i] = c.rgba[i]; backLegLayer.rgba[i + 1] = c.rgba[i + 1]; backLegLayer.rgba[i + 2] = c.rgba[i + 2]; backLegLayer.rgba[i + 3] = 255;
      }
      if (x >= split - 10) {
        frontLegLayer.rgba[i] = c.rgba[i]; frontLegLayer.rgba[i + 1] = c.rgba[i + 1]; frontLegLayer.rgba[i + 2] = c.rgba[i + 2]; frontLegLayer.rgba[i + 3] = 255;
      }
    }
  }
  recomputeBBox(backLegLayer);
  recomputeBBox(frontLegLayer);

  clearExposedCutterLegsBelowShorts(c, info, shortsEdgeY);

  // Cleanly adjust far arm swing without dragging glove edge against shorts
  const farArm = copyMaskedRegion(c, info.farArmMask);
  clearMaskedRegion(c, info.farArmMask);
  const farRot = mode === "reach" ? 4 : 5;
  rotateComposite(c, farArm, info.chestRightX - 6, Math.round(c.by0 + info.sh * 0.28), farRot, 1, 2, [1, 1, 1], true);

  // Reach: legs narrowing toward Contact as front foot swings up slightly (-3px); Down: knees bend/settle slightly deeper under torso
  const backRot = mode === "reach" ? -5 : -7;
  const frontRot = mode === "reach" ? 3 : 7;
  const backShiftX = mode === "down" ? 4 : 2;
  const backShiftY = mode === "down" ? -4 : -1;
  const frontShiftX = mode === "down" ? -2 : 0;
  const frontShiftY = mode === "reach" ? -3 : -2;

  const rotBufBack = makeBlankCell(c.cw, c.ch);
  rotateComposite(rotBufBack, backLegLayer, rearHipX, hipY, backRot, backShiftX, backShiftY, [1, 1, 1], false);
  clipRotatedLayerOutOfBackPocket(rotBufBack, c, info);

  const rotBufFront = makeBlankCell(c.cw, c.ch);
  rotateComposite(rotBufFront, frontLegLayer, frontHipX, hipY, frontRot, frontShiftX, frontShiftY, [1, 1, 1], false);
  clipRotatedLayerOutOfBackPocket(rotBufFront, c, info);

  // Composite rotated legs strictly BEHIND shorts/cargo pocket so shorts cleanly overlap thighs
  for (let p = 0; p < c.cw * c.ch; p++) {
    const i = p * 4;
    if (c.rgba[i + 3] > 0) continue;
    const srcBuf = rotBufFront.rgba[i + 3] > 0 ? rotBufFront.rgba : rotBufBack.rgba[i + 3] > 0 ? rotBufBack.rgba : null;
    if (!srcBuf) continue;
    c.rgba[i] = srcBuf[i]; c.rgba[i + 1] = srcBuf[i + 1]; c.rgba[i + 2] = srcBuf[i + 2]; c.rgba[i + 3] = 255;
  }

  addCrispOutline(c, [14, 14, 18], 1);
  pruneTinyIslands(c, 360);
  return recomputeBBox(c);
}

function buildCutterArticulatedFwdArm(tmplArm, tmplInfo, by0, sh, dstCw, dstCh, dstShoX, dstShoY, upperDeg, foreDeg) {
  // Split at ~0.415*sh (elbow/rolled sleeve cuff) so entire muscular forearm + fingerless glove swings cleanly into open air
  const cuffY = Math.round(by0 + sh * 0.415);
  const cuffSpans = getOpaqueSpans(tmplArm, cuffY);
  const cuffCx = cuffSpans.length
    ? Math.round((cuffSpans[0][0] + cuffSpans[cuffSpans.length - 1][1]) / 2)
    : tmplInfo.pivX;

  const upperLayer = makeBlankCell(tmplArm.cw, tmplArm.ch);
  const foreLayer = makeBlankCell(tmplArm.cw, tmplArm.ch);
  for (let y = 0; y < tmplArm.ch; y++) {
    for (let x = 0; x < tmplArm.cw; x++) {
      const i = (y * tmplArm.cw + x) * 4;
      if (tmplArm.rgba[i + 3] === 0) continue;
      if (y <= cuffY + 8) {
        upperLayer.rgba[i] = tmplArm.rgba[i]; upperLayer.rgba[i + 1] = tmplArm.rgba[i + 1];
        upperLayer.rgba[i + 2] = tmplArm.rgba[i + 2]; upperLayer.rgba[i + 3] = 255;
      }
      if (y >= cuffY - 6) {
        foreLayer.rgba[i] = tmplArm.rgba[i]; foreLayer.rgba[i + 1] = tmplArm.rgba[i + 1];
        foreLayer.rgba[i + 2] = tmplArm.rgba[i + 2]; foreLayer.rgba[i + 3] = 255;
      }
    }
  }
  recomputeBBox(upperLayer);
  recomputeBBox(foreLayer);

  const out = makeBlankCell(dstCw, dstCh);
  stampScaledRotatedArm(out, upperLayer, tmplInfo.pivX, tmplInfo.pivY, dstShoX, dstShoY, 1.0, upperDeg, [1.06, 1.05, 1.05], false);

  const radU = (upperDeg * Math.PI) / 180;
  const edx = cuffCx - tmplInfo.pivX;
  const edy = cuffY - tmplInfo.pivY;
  const elbX = Math.round(dstShoX + edx * Math.cos(radU) - edy * Math.sin(radU));
  const elbY = Math.round(dstShoY + edx * Math.sin(radU) + edy * Math.cos(radU));

  stampScaledRotatedArm(out, foreLayer, cuffCx, cuffY, elbX, elbY, 1.0, foreDeg, [1.06, 1.05, 1.05], false);
  return recomputeBBox(out);
}

function makeCutterLeftFromRight(rightCell, tmplArm, tmplInfo, tmplBy0, tmplSh, mode) {
  const c = cloneCell(rightCell);
  const info = getCutterShortsAndArmInfo(c);
  const shortsHemY = Math.round(c.by0 + info.sh * 0.56);

  const frontHipMask = new Uint8Array(c.cw * c.ch);
  const rearHipMask = new Uint8Array(c.cw * c.ch);
  for (let y = shortsHemY; y <= c.by1; y++) {
    const split = Math.round(info.forkSplitX + (y < info.forkY ? ((y - info.forkY) / Math.max(1, info.forkY - shortsHemY)) * 12 : 0));
    for (let x = 0; x < c.cw; x++) {
      const p = y * c.cw + x;
      if (c.rgba[p * 4 + 3] === 0) continue;
      if (y >= info.forkY) {
        if (info.frontLegMask[p]) frontHipMask[p] = 1;
        else if (info.backLegMask[p]) rearHipMask[p] = 1;
      } else {
        if (x >= split) frontHipMask[p] = 1;
        else rearHipMask[p] = 1;
      }
    }
  }
  scaleCellTint(c, frontHipMask, [0.76, 0.77, 0.84]);
  scaleCellTint(c, rearHipMask, [1.14, 1.10, 1.06]);

  // Clear 100% of BOTH existing arms (near arm below shoulder top + all far right arm spans)
  for (let y = Math.round(info.armpitY - 6); y < c.ch; y++) {
    for (let x = 0; x < c.cw; x++) {
      const p = y * c.cw + x;
      if (!info.nearArmMask[p]) continue;
      const i = p * 4;
      c.rgba[i] = 0; c.rgba[i + 1] = 0; c.rgba[i + 2] = 0; c.rgba[i + 3] = 0;
    }
  }
  clearMaskedRegion(c, info.farArmMask);
  pruneTinyIslands(c, 500);

  // 1) Far arm trailing backward behind back/shorts (darkened depth, rendered behind torso)
  if (tmplArm.bx1 >= tmplArm.bx0) {
    const farBackDeg = mode === "passing" ? 12 : mode === "reach" ? 18 : mode === "contact" ? 24 : 15;
    const dstBackX = Math.round(info.waistSpan[0] + 12);
    const dstBackY = Math.round(c.by0 + info.sh * 0.27);
    stampScaledRotatedArm(c, tmplArm, tmplInfo.pivX, tmplInfo.pivY, dstBackX, dstBackY, 0.98, farBackDeg, [0.60, 0.62, 0.72], true);
  }

  // 2) Near arm clearly swinging forward into open space ahead of chest/belt (crimson sleeve + bare forearm + glove)
  if (tmplArm.bx1 >= tmplArm.bx0) {
    const dstShoX = Math.round(info.waistSpan[0] + 14);
    const dstShoY = Math.round(c.by0 + info.sh * 0.27);
    const upperDeg = mode === "passing" ? -24 : mode === "reach" ? -32 : mode === "contact" ? -38 : -28;
    const foreDeg = mode === "passing" ? -72 : mode === "reach" ? -84 : mode === "contact" ? -92 : -78;
    const fwdLayer = buildCutterArticulatedFwdArm(tmplArm, tmplInfo, tmplBy0, tmplSh, c.cw, c.ch, dstShoX, dstShoY, upperDeg, foreDeg);
    for (let y = 0; y < c.ch; y++) {
      for (let x = 0; x < c.cw; x++) {
        const i = (y * c.cw + x) * 4;
        if (fwdLayer.rgba[i + 3] === 0) continue;
        c.rgba[i] = fwdLayer.rgba[i]; c.rgba[i + 1] = fwdLayer.rgba[i + 1];
        c.rgba[i + 2] = fwdLayer.rgba[i + 2]; c.rgba[i + 3] = 255;
      }
    }
  }

  addCrispOutline(c, [14, 14, 18], 1);
  pruneTinyIslands(c, 500);
  return recomputeBBox(c);
}

function buildCutterWalkCells() {
  const raw = splitStripComponents("src/assets/images/walk_cutter_step_right_1795866717099.jpg", 4);
  const pass = raw[0];
  const contact = raw[2];
  const rightCells = [
    articulateCutterRightPose(pass, contact, "passing"),
    articulateCutterRightPose(pass, contact, "reach"),
    articulateCutterRightPose(pass, contact, "contact"),
    articulateCutterRightPose(pass, contact, "down"),
  ];

  // Clean single-arm template extracted from Cell 2 rightCells[2] (crimson sleeve + bare forearm + fingerless glove)
  const tmplCell = cloneCell(contact, 48, 28);
  const tmplInfo = getCutterShortsAndArmInfo(tmplCell);
  const tmplArm = copyMaskedRegion(tmplCell, tmplInfo.nearArmMask);
  pruneTinyIslands(tmplArm, 120);
  recomputeBBox(tmplArm);

  const leftCells = [
    makeCutterLeftFromRight(rightCells[0], tmplArm, tmplInfo, tmplCell.by0, tmplInfo.sh, "passing"),
    makeCutterLeftFromRight(rightCells[1], tmplArm, tmplInfo, tmplCell.by0, tmplInfo.sh, "reach"),
    makeCutterLeftFromRight(rightCells[2], tmplArm, tmplInfo, tmplCell.by0, tmplInfo.sh, "contact"),
    makeCutterLeftFromRight(rightCells[3], tmplArm, tmplInfo, tmplCell.by0, tmplInfo.sh, "down"),
  ];
  return [...leftCells, ...rightCells];
}

function buildWalkAtlas(spec) {
  const gridCache = new Map();
  let procCells = null;
  let frameCount = spec.frames.length;
  if (spec.builder === "runner_run") {
    procCells = buildRunnerRunCells();
    frameCount = procCells.length;
  } else if (spec.builder === "cutter_walk") {
    procCells = buildCutterWalkCells();
    frameCount = procCells.length;
  }

  const atlasW = CELL_W * frameCount;
  const atlasH = CELL_H;
  const atlas = Buffer.alloc(atlasW * atlasH * 4);

  if (procCells) {
    const refIdx = spec.builder === "cutter_walk" ? 4 : 0;
    const refH = Math.max(1, procCells[refIdx].by1 - procCells[refIdx].by0 + 1);
    const scale = spec.targetH / refH;
    for (let f = 0; f < frameCount; f++) {
      pasteIntoAtlas(atlas, atlasW, atlasH, f, downsampleCell(procCells[f], scale), "walk", spec.id);
    }
  } else {
    for (let f = 0; f < spec.frames.length; f++) {
      const entry = spec.frames[f];
      const cacheKey = `${entry.src}:${entry.cols}x${entry.rows}`;
      let cells = gridCache.get(cacheKey);
      if (!cells) {
        cells = splitGridCells(entry.src, entry.cols, entry.rows);
        gridCache.set(cacheKey, cells);
      }
      const refCell = cells[entry.refCell ?? 0];
      const refH = Math.max(1, refCell.by1 - refCell.by0 + 1);
      const scale = spec.targetH / refH;
      pasteIntoAtlas(atlas, atlasW, atlasH, f, downsampleCell(cells[entry.cell], scale), "walk", spec.id);
    }
  }

  fs.mkdirSync("src/assets/sprites", { recursive: true });
  const outPath = `src/assets/sprites/${spec.id}.png`;
  fs.writeFileSync(outPath, encodePngRgba(atlasW, atlasH, atlas));
  console.log(`Built ${outPath} (${atlasW}x${atlasH})`);
  return { id: spec.id, atlasW, atlasH, atlas };
}

const built = [...SHEETS.map(buildAtlas), ...WALK_SHEETS.map(buildWalkAtlas)];

// Render a dark-background contact sheet preview with baseline & crosshairs for visual inspection
const pw = CELL_W * FRAMES;
const ph = CELL_H * built.length;
const preview = Buffer.alloc(pw * ph * 4);
for (let y = 0; y < ph; y++) {
  for (let x = 0; x < pw; x++) {
    const i = (y * pw + x) * 4;
    const cellX = x % CELL_W, cellY = y % CELL_H;
    const isLine = cellY === ANCHOR_Y || cellX === ANCHOR_X;
    preview[i] = isLine ? 65 : 22;
    preview[i + 1] = isLine ? 45 : 28;
    preview[i + 2] = isLine ? 45 : 36;
    preview[i + 3] = 255;
  }
}
built.forEach((b, row) => {
  for (let y = 0; y < CELL_H; y++) {
    for (let x = 0; x < pw; x++) {
      const si = (y * pw + x) * 4;
      if (b.atlas[si + 3] === 0) continue;
      const di = ((row * CELL_H + y) * pw + x) * 4;
      preview[di] = b.atlas[si];
      preview[di + 1] = b.atlas[si + 1];
      preview[di + 2] = b.atlas[si + 2];
      preview[di + 3] = 255;
    }
  }
});
fs.mkdirSync(".playwright-cli", { recursive: true });
fs.writeFileSync(".playwright-cli/sheets-preview.png", encodePngRgba(pw, ph, preview));
console.log("Wrote .playwright-cli/sheets-preview.png");
