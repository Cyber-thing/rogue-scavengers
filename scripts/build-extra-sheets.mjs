import { execFileSync } from "node:child_process";
import fs from "node:fs";
import zlib from "node:zlib";

const CELL_W = 148;
const CELL_H = 112;
const ANCHOR_X = 74;
const ANCHOR_Y = 104;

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
  i++;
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
    raw[rowOff] = 0;
    rgba.copy(raw, rowOff + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function isNonWhite(rgb, idx) {
  return rgb[idx] < 235 || rgb[idx + 1] < 235 || rgb[idx + 2] < 235;
}

function findValley(counts, approx, radius) {
  const lo = Math.max(1, Math.floor(approx - radius));
  const hi = Math.min(counts.length - 2, Math.ceil(approx + radius));
  let bestIdx = Math.round(approx);
  let bestScore = Infinity;
  for (let i = lo; i <= hi; i++) {
    const score = counts[i] * 1000 + Math.abs(i - approx) * 0.01;
    if (score < bestScore) { bestScore = score; bestIdx = i; }
  }
  return bestIdx;
}

function makeBlankCell(cw, ch) {
  return { cw, ch, rgba: Buffer.alloc(cw * ch * 4), bx0: cw, by0: ch, bx1: -1, by1: -1 };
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
    visited[p] = 1; q[qt++] = p;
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
    seenPocket[start] = 1; q[pt++] = start;
    while (ph < pt) {
      const p = q[ph++], x = p % cw, y = (p / cw) | 0;
      const tryPush = (np) => { if (!seenPocket[np] && isPocketBg(np)) { seenPocket[np] = 1; q[pt++] = np; } };
      if (x > 0) tryPush(p - 1);
      if (x + 1 < cw) tryPush(p + 1);
      if (y > 0) tryPush(p - cw);
      if (y + 1 < ch) tryPush(p + cw);
    }
    if (pt >= 90) for (let k = 0; k < pt; k++) rgba[q[k] * 4 + 3] = 0;
  }

  const seenOp = new Uint8Array(cw * ch);
  for (let start = 0; start < cw * ch; start++) {
    if (seenOp[start] || rgba[start * 4 + 3] === 0) continue;
    let ph = 0, pt = 0;
    seenOp[start] = 1; q[pt++] = start;
    while (ph < pt) {
      const p = q[ph++], x = p % cw, y = (p / cw) | 0;
      const tryOp = (np) => { if (!seenOp[np] && rgba[np * 4 + 3] > 0) { seenOp[np] = 1; q[pt++] = np; } };
      if (x > 0) tryOp(p - 1);
      if (x + 1 < cw) tryOp(p + 1);
      if (y > 0) tryOp(p - cw);
      if (y + 1 < ch) tryOp(p + cw);
    }
    if (pt < 260) {
      let cminX = cw, cmaxX = 0;
      for (let k = 0; k < pt; k++) { const cx = q[k] % cw; if (cx < cminX) cminX = cx; if (cx > cmaxX) cmaxX = cx; }
      if (pt < 90 || cmaxX - cminX < 40) for (let k = 0; k < pt; k++) rgba[q[k] * 4 + 3] = 0;
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    const toClear = [];
    for (let y = 1; y < ch - 1; y++) {
      for (let x = 1; x < cw - 1; x++) {
        const p = y * cw + x, di = p * 4;
        if (rgba[di + 3] === 0) continue;
        const hasTrans =
          rgba[((y - 1) * cw + x) * 4 + 3] === 0 ||
          rgba[((y + 1) * cw + x) * 4 + 3] === 0 ||
          rgba[(y * cw + x - 1) * 4 + 3] === 0 ||
          rgba[(y * cw + x + 1) * 4 + 3] === 0;
        if (!hasTrans) continue;
        const r = rgba[di], g = rgba[di + 1], b = rgba[di + 2];
        const maxc = Math.max(r, g, b), minc = Math.min(r, g, b), lum = (r + g + b) / 3;
        if (lum > 202 && maxc - minc < 24) toClear.push(p);
        else if (pass === 0 && lum > 110 && maxc - minc < 22) {
          rgba[di] = Math.round(r * 0.35);
          rgba[di + 1] = Math.round(g * 0.35);
          rgba[di + 2] = Math.round(b * 0.35);
        }
      }
    }
    for (const p of toClear) rgba[p * 4 + 3] = 0;
  }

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
  return recomputeBBox({ cw, ch, rgba });
}

function splitGridCells(filePath, cols, rows) {
  const { w, h, rgb } = decodeJpgToRgb(filePath);
  const rowBounds = [];
  if (rows === 1) rowBounds.push([0, h]);
  else {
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
    for (let k = 1; k < cols; k++) xs.push(findValley(colCounts, (w * k) / cols, (w / cols) * 0.36));
    xs.push(w);
    for (let k = 0; k < cols; k++) cells.push(extractCellRgba(rgb, w, xs[k], ry0, xs[k + 1], ry1));
  }
  return cells;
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
    vis[s] = 1; q[qt++] = s;
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    const pts = [];
    while (qh < qt) {
      const p = q[qh++]; pts.push(p);
      const x = p % w, y = (p / w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && !vis[p - 1] && fg(p - 1)) { vis[p - 1] = 1; q[qt++] = p - 1; }
      if (x + 1 < w && !vis[p + 1] && fg(p + 1)) { vis[p + 1] = 1; q[qt++] = p + 1; }
      if (y > 0 && !vis[p - w] && fg(p - w)) { vis[p - w] = 1; q[qt++] = p - w; }
      if (y + 1 < h && !vis[p + w] && fg(p + w)) { vis[p + w] = 1; q[qt++] = p + w; }
    }
    if (qt > 800) comps.push({ x0, x1, y0, y1, cx: (x0 + x1) / 2, pts });
  }
  comps.sort((a, b) => a.cx - b.cx);
  if (comps.length !== expectedCount) return splitGridCells(filePath, expectedCount, 1);
  const pad = 40;
  return comps.map((c) => {
    const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1, cw = bw + pad * 2, ch = bh + pad * 2;
    const subRgb = Buffer.alloc(cw * ch * 3, 255);
    const keepMask = new Uint8Array(cw * ch);
    for (const p of c.pts) keepMask[((p / w | 0) - c.y0 + pad) * cw + (p % w - c.x0 + pad)] = 1;
    for (let y = Math.max(0, c.y0 - 4); y <= Math.min(h - 1, c.y1 + 4); y++) {
      for (let x = Math.max(0, c.x0 - 4); x <= Math.min(w - 1, c.x1 + 4); x++) {
        const dx = x - c.x0 + pad, dy = y - c.y0 + pad;
        let near = false;
        for (let oy = -3; oy <= 3 && !near; oy++) {
          for (let ox = -3; ox <= 3; ox++) {
            const nx = dx + ox, ny = dy + oy;
            if (nx >= 0 && nx < cw && ny >= 0 && ny < ch && keepMask[ny * cw + nx]) { near = true; break; }
          }
        }
        if (!near) continue;
        const si = (y * w + x) * 3, di = (dy * cw + dx) * 3;
        subRgb[di] = rgb[si]; subRgb[di + 1] = rgb[si + 1]; subRgb[di + 2] = rgb[si + 2];
      }
    }
    return extractCellRgba(subRgb, cw, 0, 0, cw, ch);
  });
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
    out.rgba[i] = c.rgba[i]; out.rgba[i + 1] = c.rgba[i + 1]; out.rgba[i + 2] = c.rgba[i + 2]; out.rgba[i + 3] = c.rgba[i + 3];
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

function stampScaledRotatedArm(dst, src, srcPivX, srcPivY, dstPivX, dstPivY, scale, deg, tint = [1, 1, 1], behind = false) {
  const rad = (deg * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad);
  const tw = dst.cw, th = dst.ch;
  const tmp = Buffer.alloc(tw * th * 4);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const dx = (x - dstPivX) / scale, dy = (y - dstPivY) / scale;
      const ix = Math.round(srcPivX + dx * cos + dy * sin);
      const iy = Math.round(srcPivY - dx * sin + dy * cos);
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
    dst.rgba[i] = tmp[i]; dst.rgba[i + 1] = tmp[i + 1]; dst.rgba[i + 2] = tmp[i + 2]; dst.rgba[i + 3] = 255;
  }
}

function rotateComposite(dst, layer, pivX, pivY, deg, shiftX = 0, shiftY = 0, tint = [1, 1, 1], behind = false) {
  stampScaledRotatedArm(dst, layer, pivX, pivY, pivX + shiftX, pivY + shiftY, 1, deg, tint, behind);
}

function scaleCellTint(c, mask, rgbMult) {
  for (let p = 0; p < c.cw * c.ch; p++) {
    if (mask && !mask[p]) continue;
    const i = p * 4;
    if (c.rgba[i + 3] === 0) continue;
    const r = c.rgba[i], g = c.rgba[i + 1], b = c.rgba[i + 2];
    if (r + g + b < 72) continue;
    c.rgba[i] = Math.min(255, Math.max(0, Math.round(r * rgbMult[0])));
    c.rgba[i + 1] = Math.min(255, Math.max(0, Math.round(g * rgbMult[1])));
    c.rgba[i + 2] = Math.min(255, Math.max(0, Math.round(b * rgbMult[2])));
  }
}

function addCrispOutline(c, col = [14, 16, 20], thickness = 1) {
  for (let pass = 0; pass < thickness; pass++) {
    const add = [];
    for (let y = 1; y < c.ch - 1; y++) {
      for (let x = 1; x < c.cw - 1; x++) {
        const p = y * c.cw + x;
        if (c.rgba[p * 4 + 3] > 0) continue;
        if (c.rgba[(p - 1) * 4 + 3] > 0 || c.rgba[(p + 1) * 4 + 3] > 0 || c.rgba[(p - c.cw) * 4 + 3] > 0 || c.rgba[(p + c.cw) * 4 + 3] > 0) add.push(p);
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
      const p = q[qh++], x = p % cw, y = (p / cw) | 0;
      if (x > 0 && !vis[p - 1] && c.rgba[(p - 1) * 4 + 3] > 0) { vis[p - 1] = 1; q[qt++] = p - 1; }
      if (x + 1 < cw && !vis[p + 1] && c.rgba[(p + 1) * 4 + 3] > 0) { vis[p + 1] = 1; q[qt++] = p + 1; }
      if (y > 0 && !vis[p - cw] && c.rgba[(p - cw) * 4 + 3] > 0) { vis[p - cw] = 1; q[qt++] = p - cw; }
      if (y + 1 < ch && !vis[p + cw] && c.rgba[(p + cw) * 4 + 3] > 0) { vis[p + cw] = 1; q[qt++] = p + cw; }
    }
    if (qt < minPts) for (let k = 0; k < qt; k++) { const i = q[k] * 4; c.rgba[i] = 0; c.rgba[i + 1] = 0; c.rgba[i + 2] = 0; c.rgba[i + 3] = 0; }
  }
}

function downsampleCell(c, scale) {
  const sw = c.bx1 - c.bx0 + 1, sh = c.by1 - c.by0 + 1;
  const dw = Math.max(1, Math.round(sw * scale)), dh = Math.max(1, Math.round(sh * scale));
  const tmp = Buffer.alloc(dw * dh * 4), invS = 1 / scale;
  for (let dy = 0; dy < dh; dy++) {
    const sy0 = c.by0 + dy * invS, sy1 = Math.min(c.by1 + 1, c.by0 + (dy + 1) * invS);
    for (let dx = 0; dx < dw; dx++) {
      const sx0 = c.bx0 + dx * invS, sx1 = Math.min(c.bx1 + 1, c.bx0 + (dx + 1) * invS);
      let aSum = 0, wSum = 0, rSum = 0, gSum = 0, bSum = 0, darkCount = 0, opCount = 0, drSum = 0, dgSum = 0, dbSum = 0;
      const iy0 = Math.floor(sy0), iy1 = Math.min(c.ch - 1, Math.floor(sy1));
      const ix0 = Math.floor(sx0), ix1 = Math.min(c.cw - 1, Math.floor(sx1));
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const wt = wx * wy, si = (sy * c.cw + sx) * 4, a = c.rgba[si + 3] / 255;
          wSum += wt; aSum += wt * a;
          if (a > 0.5) {
            const r = c.rgba[si], g = c.rgba[si + 1], b = c.rgba[si + 2];
            rSum += wt * r; gSum += wt * g; bSum += wt * b; opCount += wt;
            if (r + g + b < 150) { darkCount += wt; drSum += wt * r; dgSum += wt * g; dbSum += wt * b; }
          }
        }
      }
      const di = (dy * dw + dx) * 4;
      if (wSum > 0 && aSum / wSum >= 0.42 && opCount > 0) {
        if (darkCount >= opCount * 0.36 && darkCount > 0) {
          tmp[di] = Math.round(drSum / darkCount); tmp[di + 1] = Math.round(dgSum / darkCount); tmp[di + 2] = Math.round(dbSum / darkCount);
        } else {
          tmp[di] = Math.round(rSum / opCount); tmp[di + 1] = Math.round(gSum / opCount); tmp[di + 2] = Math.round(bSum / opCount);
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
  // Seal tiny interior pinholes <= 16px
  const vis = new Uint8Array(dw * dh), bq = new Int32Array(dw * dh);
  let bqh = 0, bqt = 0;
  for (let dx = 0; dx < dw; dx++) for (const dy of [0, dh - 1]) { const p = dy * dw + dx; if (!vis[p] && tmp[p * 4 + 3] === 0) { vis[p] = 1; bq[bqt++] = p; } }
  for (let dy = 0; dy < dh; dy++) for (const dx of [0, dw - 1]) { const p = dy * dw + dx; if (!vis[p] && tmp[p * 4 + 3] === 0) { vis[p] = 1; bq[bqt++] = p; } }
  while (bqh < bqt) {
    const p = bq[bqh++], px = p % dw, py = (p / dw) | 0;
    for (const [nx, ny] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
      if (nx < 0 || nx >= dw || ny < 0 || ny >= dh) continue;
      const np = ny * dw + nx;
      if (!vis[np] && tmp[np * 4 + 3] === 0) { vis[np] = 1; bq[bqt++] = np; }
    }
  }
  for (let start = 0; start < dw * dh; start++) {
    if (vis[start] || tmp[start * 4 + 3] > 0) continue;
    let hh = 0, ht = 0; vis[start] = 1; bq[ht++] = start;
    while (hh < ht) {
      const p = bq[hh++], px = p % dw, py = (p / dw) | 0;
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
        for (let k = 0; k < ht; k++) { const di = bq[k] * 4; tmp[di] = rr; tmp[di + 1] = gg; tmp[di + 2] = bb; tmp[di + 3] = 255; }
      }
    }
  }
  return { dw, dh, tmp };
}

function pasteIntoAtlas(atlas, atlasW, atlasH, f, tmpObj, anchorOffsetXOverride = null) {
  const { dw, dh, tmp } = tmpObj;
  let tx0 = dw, tx1 = -1, ty1 = -1, torsoSumX = 0, torsoN = 0;
  for (let dy = 0; dy < dh; dy++) {
    for (let dx = 0; dx < dw; dx++) {
      if (tmp[(dy * dw + dx) * 4 + 3] === 0) continue;
      if (dx < tx0) tx0 = dx; if (dx > tx1) tx1 = dx; if (dy > ty1) ty1 = dy;
      if (dy >= dh * 0.14 && dy <= dh * 0.46) { torsoSumX += dx; torsoN++; }
    }
  }
  const coreCenterX = torsoN > 0 ? Math.round(torsoSumX / torsoN) : Math.round((tx0 + tx1) / 2);
  const anchorOffsetX = anchorOffsetXOverride != null ? anchorOffsetXOverride : coreCenterX;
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
      atlas[ai] = tmp[si]; atlas[ai + 1] = tmp[si + 1]; atlas[ai + 2] = tmp[si + 2]; atlas[ai + 3] = 255;
    }
  }
}

/* ---------- High-resolution cyber SMG ("ПП Шершень") & muzzle flash ---------- */
function buildHiResSmg(withFlash = false) {
  // ~76x36 hi-res cell (downsampled ~0.22x -> ~17x8px crisp 16-bit SMG)
  const cw = 110, ch = 52;
  const c = makeBlankCell(cw, ch);
  const rect = (x0, y0, w, h, rgb) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      if (x < 0 || x >= cw || y < 0 || y >= ch) continue;
      const i = (y * cw + x) * 4;
      c.rgba[i] = rgb[0]; c.rgba[i + 1] = rgb[1]; c.rgba[i + 2] = rgb[2]; c.rgba[i + 3] = 255;
    }
  };
  // Stock & rear frame
  rect(4, 14, 14, 14, [66, 52, 42]);
  rect(6, 15, 10, 4, [96, 76, 62]);
  // Main gun body (dark steel receiver + top rail highlight)
  rect(16, 12, 48, 15, [48, 54, 64]);
  rect(18, 12, 44, 4, [132, 144, 160]); // bright upper rail
  rect(20, 17, 36, 6, [68, 76, 88]);
  // Pistol grip (anchor around x=24, y=28)
  rect(18, 26, 13, 19, [34, 38, 46]);
  rect(21, 28, 7, 14, [52, 58, 68]);
  // Extended curved magazine
  rect(42, 26, 10, 21, [30, 34, 42]);
  rect(44, 28, 5, 17, [74, 82, 94]);
  // Barrel shroud + silencer/muzzle tip + glowing amber sight
  rect(64, 15, 16, 8, [96, 106, 118]);
  rect(64, 15, 14, 3, [156, 168, 184]);
  rect(56, 9, 7, 4, [232, 168, 56]); // amber optic sight
  rect(28, 19, 8, 3, [111, 224, 230]); // cyan status LED
  if (withFlash) {
    // Multi-layered crisp muzzle flare at x=80..108, y=12..26 (center y=19)
    for (let dx = 0; dx < 28; dx++) {
      const t = dx / 27;
      const hh = Math.max(1, Math.round((1 - t * 0.78) * 9 + (dx % 4 === 0 ? 3 : 0)));
      const col = t < 0.25 ? [255, 252, 230] : t < 0.6 ? [255, 224, 110] : [236, 96, 44];
      rect(80 + dx, 19 - hh, 1, hh * 2, col);
    }
    rect(80, 16, 11, 6, [255, 255, 255]);
  }
  addCrispOutline(c, [12, 14, 20], 2);
  return { gun: recomputeBBox(c), gripX: 24, gripY: 31, muzzleX: 82, muzzleY: 19 };
}

function buildHiResPistol() {
  const cw = 84, ch = 48;
  const c = makeBlankCell(cw, ch);
  const rect = (x0, y0, w, h, rgb) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      if (x < 0 || x >= cw || y < 0 || y >= ch) continue;
      const i = (y * cw + x) * 4;
      c.rgba[i] = rgb[0]; c.rgba[i + 1] = rgb[1]; c.rgba[i + 2] = rgb[2]; c.rgba[i + 3] = 255;
    }
  };
  // Heavy cyberpunk pistol matching Runner's Frame 5 pistol (dark steel frame + silver top slide + cyan LED)
  rect(14, 13, 46, 11, [54, 62, 74]);
  rect(16, 13, 42, 4, [152, 166, 184]);
  rect(52, 16, 14, 6, [112, 124, 138]); // barrel tip
  rect(20, 24, 13, 17, [30, 34, 42]);   // grip
  rect(23, 25, 7, 13, [48, 54, 66]);
  rect(34, 24, 10, 5, [36, 40, 48]);    // trigger guard
  rect(24, 18, 8, 3, [111, 224, 230]);  // cyan indicator
  rect(44, 10, 6, 3, [232, 168, 56]);   // front sight
  addCrispOutline(c, [12, 14, 20], 2);
  return { gun: recomputeBBox(c), gripX: 25, gripY: 28 };
}

/* ======================================================================
   1. RUNNER CALM WALK (runner_walk.png — 8 frames)
   Uses upright Cell 3 of run_runner_step_right + Runner pistol in hand
   ====================================================================== */
function segmentRunnerWalkBase(rawCell) {
  const c = cloneCell(rawCell, 48, 28);
  const sh = c.by1 - c.by0 + 1;
  const waistY = Math.round(c.by0 + sh * 0.48);
  const wSpans = getOpaqueSpans(c, waistY).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
  const waistSpan = wSpans[0] || [c.bx0, c.bx1];
  const torsoCx = Math.round((waistSpan[0] + waistSpan[1]) / 2);

  // Isolate near (left) arm & far (right) arm
  const nearArmMask = new Uint8Array(c.cw * c.ch);
  let armpitY = Math.round(c.by0 + sh * 0.34), armpitRightX = waistSpan[0], foundGap = false;
  for (let y = Math.round(c.by0 + sh * 0.27); y <= Math.round(c.by0 + sh * 0.56); y++) {
    const sp = getOpaqueSpans(c, y);
    if (sp.length >= 2 && sp[0][1] < waistSpan[0] + 18 && sp[1][0] - sp[0][1] >= 2) {
      if (!foundGap) { foundGap = true; armpitY = y; armpitRightX = sp[0][1]; }
      for (let x = sp[0][0]; x <= sp[0][1]; x++) nearArmMask[y * c.cw + x] = 1;
    }
  }
  const shoTopY = Math.round(c.by0 + sh * 0.21);
  for (let y = shoTopY; y < armpitY; y++) {
    const t = (y - shoTopY) / Math.max(1, armpitY - shoTopY);
    const seamX = Math.round(armpitRightX + 4 + (1 - t) * 12);
    const sp = getOpaqueSpans(c, y);
    if (sp.length > 0) for (let x = sp[0][0]; x <= Math.min(seamX, sp[sp.length - 1][1]); x++) {
      if (c.rgba[(y * c.cw + x) * 4 + 3] > 0) nearArmMask[y * c.cw + x] = 1;
    }
  }

  let ribRightX = waistSpan[1];
  for (let y = Math.round(c.by0 + sh * 0.36); y <= Math.round(c.by0 + sh * 0.52); y++) {
    const sp = getOpaqueSpans(c, y);
    const body = sp.find((s) => s[0] <= torsoCx && s[1] >= torsoCx);
    if (body && sp.length >= 2) ribRightX = Math.min(ribRightX, body[1]);
  }
  const farArmMask = new Uint8Array(c.cw * c.ch);
  for (let y = Math.round(c.by0 + sh * 0.16); y <= Math.round(c.by0 + sh * 0.60); y++) {
    const sp = getOpaqueSpans(c, y);
    const body = sp.find((s) => s[0] <= torsoCx + 24 && s[1] >= torsoCx - 24);
    const edgeLimit = body && sp.length >= 2 ? Math.min(body[1], ribRightX + 6) : ribRightX + 2;
    for (const s of sp) {
      if (s[0] > edgeLimit + 1 && s[0] > ribRightX - 8) {
        for (let x = s[0]; x <= s[1]; x++) farArmMask[y * c.cw + x] = 1;
      } else if (s === body && s[1] > edgeLimit + 6 && y >= Math.round(c.by0 + sh * 0.25)) {
        for (let x = edgeLimit; x <= s[1]; x++) farArmMask[y * c.cw + x] = 1;
      }
    }
  }

  // Isolate legs below fork
  let forkY = Math.round(c.by0 + sh * 0.70);
  for (let y = Math.round(c.by0 + sh * 0.56); y < Math.round(c.by0 + sh * 0.88); y++) {
    const sp = getOpaqueSpans(c, y);
    if (sp.length >= 2) { forkY = y; break; }
  }
  const fSp = getOpaqueSpans(c, forkY);
  const forkSplitX = fSp.length >= 2 ? Math.round((fSp[0][1] + fSp[1][0]) / 2) : torsoCx;
  const backLegMask = new Uint8Array(c.cw * c.ch);
  const frontLegMask = new Uint8Array(c.cw * c.ch);
  const hipTopY = Math.round(c.by0 + sh * 0.50);
  for (let y = hipTopY; y <= c.by1; y++) {
    const sp = getOpaqueSpans(c, y);
    const split = Math.round(forkSplitX + (y < forkY ? ((y - forkY) / Math.max(1, forkY - hipTopY)) * 10 : 0));
    if (y >= forkY && sp.length >= 2) {
      for (let x = sp[0][0]; x <= sp[0][1]; x++) backLegMask[y * c.cw + x] = 1;
      for (let x = sp[sp.length - 1][0]; x <= sp[sp.length - 1][1]; x++) frontLegMask[y * c.cw + x] = 1;
    } else {
      for (const s of sp) for (let x = s[0]; x <= s[1]; x++) {
        if (x < split + 20) backLegMask[y * c.cw + x] = 1;
        if (x >= split - 20) frontLegMask[y * c.cw + x] = 1;
      }
    }
  }

  const nearArm = copyMaskedRegion(c, nearArmMask);
  const farArm = copyMaskedRegion(c, farArmMask);
  const backLeg = copyMaskedRegion(c, backLegMask);
  const frontLeg = copyMaskedRegion(c, frontLegMask);

  // Clear legs below shorts/belt hem & clear both arms on torso core
  const bodyCore = cloneCell(c);
  for (let y = Math.round(c.by0 + sh * 0.605); y < c.ch; y++) {
    for (let x = 0; x < c.cw; x++) {
      const i = (y * c.cw + x) * 4;
      bodyCore.rgba[i] = 0; bodyCore.rgba[i + 1] = 0; bodyCore.rgba[i + 2] = 0; bodyCore.rgba[i + 3] = 0;
    }
  }
  clearMaskedRegion(bodyCore, nearArmMask);
  clearMaskedRegion(bodyCore, farArmMask);
  pruneTinyIslands(bodyCore, 300);

  return {
    c, bodyCore, nearArm, farArm, backLeg, frontLeg,
    sh, torsoCx, waistSpan,
    nearShoX: Math.round(armpitRightX - 8), nearShoY: Math.round(armpitY - sh * 0.05),
    farShoX: Math.round(ribRightX - 4), farShoY: Math.round(c.by0 + sh * 0.27),
    rearHipX: Math.round(torsoCx - 10), frontHipX: Math.round(torsoCx + 10),
    hipY: Math.round(c.by0 + sh * 0.56),
  };
}

function buildRunnerWalkCells() {
  const runRaw = splitStripComponents("src/assets/images/run_runner_step_right_1795866714127.jpg", 4);
  const uprightBase = runRaw[3];
  const seg = segmentRunnerWalkBase(uprightBase);
  const pistol = buildHiResPistol();

  // Compute hand center at bottom of farArm (front/right hand in viewer direction)
  let farHandSumX = 0, farHandSumY = 0, farHandCnt = 0;
  for (let y = Math.max(seg.farArm.by0, seg.farArm.by1 - 24); y <= seg.farArm.by1; y++) {
    for (let x = seg.farArm.bx0; x <= seg.farArm.bx1; x++) {
      if (seg.farArm.rgba[(y * seg.farArm.cw + x) * 4 + 3] > 0) {
        farHandSumX += x; farHandSumY += y; farHandCnt++;
      }
    }
  }
  const farHandX = farHandCnt > 0 ? farHandSumX / farHandCnt : seg.farShoX + 18;
  const farHandY = farHandCnt > 0 ? farHandSumY / farHandCnt : seg.farArm.by1 - 10;

  // 8 upright walking frames with pistol held forward in Runner's front hand
  const specs = [
    // phase 0..3 (left/far leg forward)
    { fLegDeg: -9,  bLegDeg: 9,  bob: 0,  nearArmDeg: 10,  farArmDeg: -10, gunDeg: 12, fTint: [0.80, 0.82, 0.88], bTint: [1.14, 1.16, 1.14] },
    { fLegDeg: -16, bLegDeg: 16, bob: 2,  nearArmDeg: 15,  farArmDeg: -14, gunDeg: 8,  fTint: [0.76, 0.78, 0.86], bTint: [1.18, 1.20, 1.16] },
    { fLegDeg: -5,  bLegDeg: 5,  bob: -2, nearArmDeg: 5,   farArmDeg: -6,  gunDeg: 14, fTint: [0.84, 0.86, 0.90], bTint: [1.12, 1.14, 1.12] },
    { fLegDeg: 2,   bLegDeg: -2, bob: -1, nearArmDeg: -2,  farArmDeg: 2,   gunDeg: 18, fTint: [0.94, 0.94, 0.96], bTint: [1.02, 1.02, 1.04] },
    // phase 4..7 (right/near leg forward)
    { fLegDeg: 9,   bLegDeg: -9, bob: 0,  nearArmDeg: -10, farArmDeg: 8,   gunDeg: 20, fTint: [1.04, 1.04, 1.04], bTint: [0.88, 0.90, 0.96] },
    { fLegDeg: 16,  bLegDeg: -16,bob: 2,  nearArmDeg: -15, farArmDeg: 12,  gunDeg: 24, fTint: [1.06, 1.06, 1.06], bTint: [0.82, 0.84, 0.92] },
    { fLegDeg: 5,   bLegDeg: -5, bob: -2, nearArmDeg: -5,  farArmDeg: 4,   gunDeg: 18, fTint: [1.02, 1.02, 1.02], bTint: [0.88, 0.90, 0.96] },
    { fLegDeg: -2,  bLegDeg: 2,  bob: -1, nearArmDeg: 2,   farArmDeg: -4,  gunDeg: 14, fTint: [0.96, 0.96, 0.98], bTint: [0.96, 0.96, 0.98] },
  ];

  return specs.map((sp) => {
    const out = makeBlankCell(seg.c.cw, seg.c.ch);
    // 1) Far arm + crisp cyber-pistol held cleanly forward in hand
    stampScaledRotatedArm(out, seg.farArm, seg.farShoX, seg.farShoY, seg.farShoX, seg.farShoY + sp.bob, 1, sp.farArmDeg, [0.96, 0.98, 1.0], false);
    const frad = (sp.farArmDeg * Math.PI) / 180;
    const fdx = farHandX - seg.farShoX, fdy = farHandY - seg.farShoY;
    const fx = Math.round(seg.farShoX + fdx * Math.cos(frad) - fdy * Math.sin(frad));
    const fy = Math.round(seg.farShoY + sp.bob + fdx * Math.sin(frad) + fdy * Math.cos(frad));
    stampScaledRotatedArm(out, pistol.gun, pistol.gripX, pistol.gripY, fx + 7, fy - 1, 1.0, sp.gunDeg, [1, 1, 1], false);

    // 2) Far/back leg & near/front leg (depth order depends on stride)
    if (sp.bLegDeg >= sp.fLegDeg) {
      stampScaledRotatedArm(out, seg.frontLeg, seg.frontHipX, seg.hipY, seg.frontHipX, seg.hipY + sp.bob, 1, sp.fLegDeg, sp.fTint, false);
      stampScaledRotatedArm(out, seg.backLeg, seg.rearHipX, seg.hipY, seg.rearHipX, seg.hipY + sp.bob, 1, sp.bLegDeg, sp.bTint, false);
    } else {
      stampScaledRotatedArm(out, seg.backLeg, seg.rearHipX, seg.hipY, seg.rearHipX, seg.hipY + sp.bob, 1, sp.bLegDeg, sp.bTint, false);
      stampScaledRotatedArm(out, seg.frontLeg, seg.frontHipX, seg.hipY, seg.frontHipX, seg.hipY + sp.bob, 1, sp.fLegDeg, sp.fTint, false);
    }
    // 3) Torso + head core with subtle walk bob
    stampScaledRotatedArm(out, seg.bodyCore, seg.torsoCx, seg.hipY, seg.torsoCx, seg.hipY + sp.bob, 1, 0, [1, 1, 1], false);
    // 4) Near arm counter-swing
    stampScaledRotatedArm(out, seg.nearArm, seg.nearShoX, seg.nearShoY, seg.nearShoX, seg.nearShoY + sp.bob, 1, sp.nearArmDeg, [1.02, 1.02, 1.02], false);

    // Seal any small interior seam gap in hip/thigh joint
    const sy0 = Math.round(seg.c.by0 + seg.sh * 0.48), sy1 = Math.round(seg.c.by0 + seg.sh * 0.68);
    for (let y = sy0; y <= sy1; y++) {
      const spRow = getOpaqueSpans(out, y);
      if (spRow.length < 2) continue;
      for (let k = 0; k < spRow.length - 1; k++) {
        const g0 = spRow[k][1] + 1, g1 = spRow[k + 1][0] - 1;
        if (g1 - g0 + 1 <= 24) {
          for (let x = g0; x <= g1; x++) {
            const i = (y * out.cw + x) * 4;
            out.rgba[i] = 24; out.rgba[i + 1] = 32; out.rgba[i + 2] = 36; out.rgba[i + 3] = 255;
          }
        }
      }
    }

    pruneTinyIslands(out, 260);
    addCrispOutline(out, [12, 16, 20], 1);
    return recomputeBBox(out);
  });
}

/* ======================================================================
   2. SHOOT SHEETS FOR RAT, HULK, CUTTER (2 frames each: Aim & Fire)
   ====================================================================== */
function buildShooterCells(cls, smgAim, smgFire) {
  let srcPath, targetH, smgScale, muzzleOut;
  if (cls === "rat") {
    srcPath = "src/assets/images/sheet_rat_1795773737512.jpg";
    targetH = 78;
  } else if (cls === "hulk") {
    srcPath = "src/assets/images/sheet_hulk_fixed_1795773785535.jpg";
    targetH = 88;
  } else {
    srcPath = "src/assets/images/sheet_cutter_1795773742188.jpg";
    targetH = 78;
  }
  const cells = splitGridCells(srcPath, 4, 2);
  const idleH = Math.max(1, cells[0].by1 - cells[0].by0 + 1);
  const scale = targetH / idleH;

  // Base pose: Frame 5 (torso leaned in combat, legs planted, front arm extended level forward!)
  const makeFrame = (isFire) => {
    const c = cloneCell(cells[5], 44, 24);
    const sh = c.by1 - c.by0 + 1;

    if (cls === "cutter") {
      // Remove bright cyan whip completely outside her shorts, and paint over cyan whip crossing her dark shorts
      const sy0 = Math.round(c.by0 + sh * 0.45), sy1 = Math.round(c.by0 + sh * 0.59);
      const shortsMinX = Math.round(c.bx0 + (c.bx1 - c.bx0) * 0.36);
      const shortsMaxX = Math.round(c.bx0 + (c.bx1 - c.bx0) * 0.54);
      for (let y = 0; y < c.ch; y++) {
        for (let x = 0; x < c.cw; x++) {
          const i = (y * c.cw + x) * 4;
          if (c.rgba[i + 3] === 0) continue;
          const r = c.rgba[i], g = c.rgba[i + 1], b = c.rgba[i + 2];
          const isCyan = (b > r + 8 && g > r + 6) || (b > 95 && g > 95 && r < 90);
          if (isCyan) {
            if (y >= sy0 && y <= sy1 && x >= shortsMinX && x <= shortsMaxX) {
              c.rgba[i] = 28; c.rgba[i + 1] = 30; c.rgba[i + 2] = 38; c.rgba[i + 3] = 255;
            } else {
              c.rgba[i] = 0; c.rgba[i + 1] = 0; c.rgba[i + 2] = 0; c.rgba[i + 3] = 0;
            }
          }
        }
      }
      // Trim trailing whip loop pixels & dark outlines protruding off her shorts
      pruneTinyIslands(c, 550);
      recomputeBBox(c);
      const waistY = Math.round(c.by0 + sh * 0.45);
      const fistCutX = Math.round(c.bx0 + (c.bx1 - c.bx0) * 0.86);
      for (let y = 0; y < c.ch; y++) {
        for (let x = 0; x < c.cw; x++) {
          const i = (y * c.cw + x) * 4;
          if (c.rgba[i + 3] === 0) continue;
          if (y >= sy0 - 4 && y <= sy1 + 8 && (x < shortsMinX - 4 || (x > shortsMaxX + 2 && x < shortsMaxX + 26 && y > sy0 + 4 && y < sy1 - 4))) {
            const r = c.rgba[i], g = c.rgba[i + 1], b = c.rgba[i + 2];
            if (r + g + b < 130) { c.rgba[i + 3] = 0; }
          }
          if (x < c.bx0 + 48 && y > waistY - 30 && y < waistY + 45) {
            const r = c.rgba[i], g = c.rgba[i + 1], b = c.rgba[i + 2];
            if (r + g + b < 110) { c.rgba[i + 3] = 0; }
          }
          if (x > fistCutX && y > Math.round(c.by0 + sh * 0.25)) {
            c.rgba[i + 3] = 0;
          }
        }
      }
      pruneTinyIslands(c, 550);
      recomputeBBox(c);
    }

    // Measure outstretched front fist tip (around y = 0.20..0.44 * sh, rightmost cluster)
    const scanY0 = Math.round(c.by0 + sh * 0.16);
    const scanY1 = Math.round(c.by0 + sh * 0.44);
    let maxX = -1;
    for (let y = scanY0; y <= scanY1; y++) {
      for (let x = 0; x < c.cw; x++) {
        if (c.rgba[(y * c.cw + x) * 4 + 3] > 0 && x > maxX) maxX = x;
      }
    }
    let sx = 0, sy = 0, sn = 0;
    for (let y = scanY0; y <= scanY1; y++) {
      for (let x = Math.max(0, maxX - 24); x <= maxX; x++) {
        if (c.rgba[(y * c.cw + x) * 4 + 3] > 0) { sx += x; sy += y; sn++; }
      }
    }
    const fistX = sn > 0 ? Math.round(sx / sn) : maxX - 10;
    const fistY = sn > 0 ? Math.round(sy / sn) : Math.round(c.by0 + sh * 0.30);

    smgScale = cls === "hulk" ? 1.15 : 0.95;
    const weap = isFire ? smgFire : smgAim;
    const recoilX = isFire ? -6 : 0;
    const gripDstX = fistX - (cls === "hulk" ? 4 : 0) + recoilX;
    const gripDstY = fistY + 4;
    stampScaledRotatedArm(c, weap.gun, weap.gripX, weap.gripY, gripDstX, gripDstY, smgScale, 0, [1, 1, 1], false);
    addCrispOutline(c, [12, 16, 20], 1);
    recomputeBBox(c);

    // Track muzzle position inside hi-res cell
    const muzX = gripDstX + (weap.muzzleX - weap.gripX) * smgScale;
    const muzY = gripDstY + (weap.muzzleY - weap.gripY) * smgScale;
    muzzleOut = { muzX, muzY, c };
    return c;
  };

  const cAim = makeFrame(false);
  const cFire = makeFrame(true);
  // Align both frames identically by torso center X so Aim -> Fire never jumps horizontally!
  const dsAim = downsampleCell(cAim, scale);
  const dsFire = downsampleCell(cFire, scale);

  // Measure torso center of cAim (same logic as pasteIntoAtlas)
  let tSx = 0, tN = 0;
  for (let dy = Math.round(dsAim.dh * 0.14); dy <= Math.round(dsAim.dh * 0.46); dy++) {
    for (let dx = 0; dx < dsAim.dw; dx++) {
      if (dsAim.tmp[(dy * dsAim.dw + dx) * 4 + 3] > 0) { tSx += dx; tN++; }
    }
  }
  const coreX = tN > 0 ? Math.round(tSx / tN) : Math.round(dsAim.dw / 2);

  const atlasW = CELL_W * 2;
  const atlasH = CELL_H;
  const atlas = Buffer.alloc(atlasW * atlasH * 4);
  pasteIntoAtlas(atlas, atlasW, atlasH, 0, dsAim, coreX);
  pasteIntoAtlas(atlas, atlasW, atlasH, 1, dsFire, coreX + 2);

  // Compute exact downsampled muzzle offset relative to (ANCHOR_X, ANCHOR_Y)
  const fireMuzDx = Math.round((muzzleOut.muzX - muzzleOut.c.bx0) * scale) - (coreX + 2);
  const fireMuzDyFromBottom = Math.round((muzzleOut.c.by1 - muzzleOut.muzY) * scale);
  console.log(`${cls}_shoot muzzle offset from feet anchor: dx=${fireMuzDx}px (${(fireMuzDx / (4/3)).toFixed(1)} logic), height=${fireMuzDyFromBottom}px (${(fireMuzDyFromBottom / (4/3)).toFixed(1)} logic)`);

  return { atlasW, atlasH, atlas };
}

/* ================================ RUN BUILD ================================ */
fs.mkdirSync("src/assets/sprites", { recursive: true });

// 1. Runner Walk (78px height matching runner.png & runner_run.png)
{
  const cells = buildRunnerWalkCells();
  const baseCellH = Math.max(1, cells[0].by1 - cells[0].by0 + 1);
  const scale = 78 / baseCellH;
  const atlasW = CELL_W * 8;
  const atlasH = CELL_H;
  const atlas = Buffer.alloc(atlasW * atlasH * 4);
  for (let f = 0; f < 8; f++) {
    pasteIntoAtlas(atlas, atlasW, atlasH, f, downsampleCell(cells[f], scale));
  }
  fs.writeFileSync("src/assets/sprites/runner_walk.png", encodePngRgba(atlasW, atlasH, atlas));
  console.log(`Built src/assets/sprites/runner_walk.png (${atlasW}x${atlasH})`);
}

// 2. Rat, Hulk, Cutter Shoot
const smgAim = buildHiResSmg(false);
const smgFire = buildHiResSmg(true);
for (const cls of ["rat", "hulk", "cutter"]) {
  const { atlasW, atlasH, atlas } = buildShooterCells(cls, smgAim, smgFire);
  const outPath = `src/assets/sprites/${cls}_shoot.png`;
  fs.writeFileSync(outPath, encodePngRgba(atlasW, atlasH, atlas));
  console.log(`Built ${outPath} (${atlasW}x${atlasH})`);
}
