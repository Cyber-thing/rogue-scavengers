const sharp = require('sharp'); const fs = require('fs');
const DIR = '/home/user/sandbox/src/assets/biz';
const W = 1979, H = 794, S = 4, w = Math.ceil(W / S), h = Math.ceil(H / S);
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
function boxBlur(src, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let acc = 0; const row = y * w; for (let x = -r; x <= r; x++) acc += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { tmp[row + x] = acc / n; acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = acc / n; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  return out;
}
const gauss = (s, sigma) => { const r = Math.max(1, Math.round(sigma * 0.85)); return boxBlur(boxBlur(boxBlur(s, r), r), r); };
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

async function writeMask(ind, file) {
  const small = gauss(ind, 1.1), big = gauss(ind, 16), rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) { const t = smooth(540, 660, y * S); for (let x = 0; x < w; x++) { const i = y*w+x, a = (1 - t) * small[i] + t * big[i]; rgba[i*4] = rgba[i*4+1] = rgba[i*4+2] = 255; rgba[i*4+3] = Math.round(a * 255); } }
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 9 }).toFile(file);
}
function seamDP(A, B, c0, c1, x0) {
  const lo = Math.floor(c0 / S), hi = Math.ceil(c1 / S), cx = Math.round(x0 / S), n = hi - lo + 1;
  const cost = new Float32Array(n * h);
  for (let y = 0; y < h; y++) for (let k = 0; k < n; k++) { const i = (y * w + lo + k) * 3; cost[y*n+k] = (Math.abs(A[i]-B[i]) + Math.abs(A[i+1]-B[i+1]) + Math.abs(A[i+2]-B[i+2])) / 765 + 0.03 * Math.abs(lo + k - cx) / n * 4; }
  const E = new Float32Array(n * h), from = new Int8Array(n * h);
  for (let k = 0; k < n; k++) E[k] = cost[k];
  for (let y = 1; y < h; y++) for (let k = 0; k < n; k++) {
    let best = E[(y-1)*n+k], d = 0;
    if (k > 0 && E[(y-1)*n+k-1] + 0.035 < best) { best = E[(y-1)*n+k-1] + 0.035; d = -1; }
    if (k < n - 1 && E[(y-1)*n+k+1] + 0.035 < best) { best = E[(y-1)*n+k+1] + 0.035; d = 1; }
    E[y*n+k] = cost[y*n+k] + best; from[y*n+k] = d;
  }
  let k = 0, bv = 1e9; for (let q = 0; q < n; q++) if (E[(h-1)*n+q] < bv) { bv = E[(h-1)*n+q]; k = q; }
  const path = new Float32Array(h); for (let y = h - 1; y >= 0; y--) { path[y] = lo + k; k += from[y*n+k]; }
  const sm = new Float32Array(h); for (let y = 0; y < h; y++) { let s = 0, c = 0; for (let d = -5; d <= 5; d++) { const yy = Math.min(h-1, Math.max(0, y + d)); s += path[yy]; c++; } sm[y] = s / c; }
  return sm;
}
(async () => {
  const imgs = {};
  for (let L = 1; L <= 4; L++) imgs[L] = (await sharp(`${DIR}/s${L}.webp`).resize(w, h, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer());
  const seams = {};
  for (const [bi, c0, c1, x0] of [[1, 560, 690, 606], [2, 1010, 1150, 1072]]) {
    for (let a = 1; a <= 4; a++) for (let b = 1; b <= 4; b++) {
      const ind = new Float32Array(w * h);
      let path;
      if (a === b) path = new Float32Array(h).fill(Math.round(x0 / S));
      else path = seamDP(imgs[a], imgs[b], c0, c1, x0);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ind[y*w+x] = (x + 0.5) > path[y] ? 1 : 0;
      await writeMask(ind, `${DIR}/mk/m${bi}_${a}${b}.png`);
      seams[`${bi}_${a}${b}`] = [Math.min(...path) * S | 0, Math.max(...path) * S | 0];
    }
  }
  // pawn | bar: фиксированная ступенчатая граница
  const BAR = [[1690,395],[1979,395],[1979,794],[1380,794],[1380,612],[1515,612],[1515,470],[1690,470]];
  const ind = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ind[y*w+x] = inPoly((x + .5) * S, (y + .5) * S, BAR) ? 1 : 0;
  await writeMask(ind, `${DIR}/mk/m3.png`);
  console.log(JSON.stringify(seams));
  // тест
  const outs = [];
  for (const combo of [[1,4,3,1],[4,2,1,4],[3,1,4,2]]) {
    const base = await sharp(`${DIR}/s${combo[0]}.webp`).png().toBuffer(); const layers = [];
    for (let k = 1; k < 4; k++) {
      const rgb = await sharp(`${DIR}/s${combo[k]}.webp`).removeAlpha().raw().toBuffer();
      const mf = k === 1 ? `m1_${combo[0]}${combo[1]}` : k === 2 ? `m2_${combo[1]}${combo[2]}` : 'm3';
      const al = await sharp(`${DIR}/mk/${mf}.png`).ensureAlpha().extractChannel(3).resize(W, H, { kernel: 'cubic' }).extractChannel(0).raw().toBuffer();
      const rgba = Buffer.alloc(W * H * 4); for (let i = 0; i < W * H; i++) { rgba[i*4] = rgb[i*3]; rgba[i*4+1] = rgb[i*3+1]; rgba[i*4+2] = rgb[i*3+2]; rgba[i*4+3] = al[i]; }
      layers.push({ input: await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(), left: 0, top: 0 });
    }
    outs.push(await sharp(await sharp(base).composite(layers).png().toBuffer()).resize(1500).png().toBuffer());
  }
  await sharp({ create: { width: 1500, height: 1806, channels: 3, background: '#000' } }).composite(outs.map((b, i) => ({ input: b, top: i * 602, left: 0 }))).jpeg({ quality: 86 }).toFile('/home/user/sandbox/tmp_view/mix2.jpg');
})();
