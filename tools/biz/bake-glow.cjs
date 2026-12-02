const sharp = require('sharp');
const fs = require('fs');
const OUT = '/home/user/sandbox/src/assets/biz';
fs.mkdirSync(OUT, { recursive: true });
const W = 1979, H = 794, S = 2, w = Math.ceil(W / S), h = Math.ceil(H / S);

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let acc = 0; const row = y * w;
    for (let x = -r; x <= r; x++) acc += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { tmp[row + x] = acc / n; acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = acc / n; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}
const gauss = (src, sigma) => { const r = Math.max(1, Math.round(sigma * 0.85)); return boxBlur(boxBlur(boxBlur(src, w, h, r), w, h, r), w, h, r); };
function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let hh = 0;
  if (d > 0) { if (mx === r) hh = ((g - b) / d) % 6; else if (mx === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4; hh *= 60; if (hh < 0) hh += 360; }
  return [hh, mx ? d / mx : 0, mx / 255];
}

/* Вывески: прямоугольники в пикселях исходной картинки 1979×794 */
const SIGNS = {
  2: [ ['clinic','red',[600,150,190,115]], ['laundry','amber',[325,340,235,110]], ['pawn','amber',[1220,335,270,120]], ['noodle','red',[1570,505,240,70]], ['noodle','amber',[1855,645,50,45]] ],
  3: [ ['clinic','red',[595,140,255,100]], ['laundry','amber',[295,325,270,115]], ['pawn','amber',[1180,355,350,115]], ['noodle','red',[1540,500,250,75]], ['noodle','amber',[1850,640,95,60]] ],
  4: [ ['clinic','red',[675,130,265,105]], ['laundry','amber',[285,275,360,120]], ['laundry','cool',[325,410,170,130]], ['pawn','amber',[1210,380,345,110]], ['noodle','red',[1530,505,365,80]], ['noodle','amber',[1885,640,70,55]] ],
};
const GAIN = [1.0, 2.1, 3.4], SIG = [3, 9, 24];

function bloom(channels, presence) { // channels: [Float32 r,g,b] 0..1 sparse source
  const out = [0, 1, 2].map(() => new Float32Array(w * h));
  for (let c = 0; c < 3; c++) {
    const src = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) src[i] = presence[i] ? channels[c][i] : 0;
    SIG.forEach((s, k) => { const b = gauss(src, s); for (let i = 0; i < w * h; i++) out[c][i] += b[i] * GAIN[k] * (k === 0 ? 0.8 : k === 1 ? 0.7 : 0.55); });
  }
  return out;
}
const toRgb8 = (b, x0 = 0, y0 = 0, cw = w, ch = h) => {
  const buf = Buffer.alloc(cw * ch * 3); let mx = 0;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) for (let c = 0; c < 3; c++) {
    const v = Math.min(1, b[c][(y + y0) * w + x + x0]); const q = Math.round(Math.pow(v, 0.9) * 255); buf[(y * cw + x) * 3 + c] = q; if (q > mx) mx = q;
  }
  return { buf, mx };
};

(async () => {
  const meta = { levels: {} };
  for (let L = 1; L <= 4; L++) {
    const { data } = await sharp(`/tmp/work/s${L}.png`).resize(w, h, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
    const N = w * h, Y = new Float32Array(N), ch = [0, 1, 2].map(() => new Float32Array(N));
    for (let i = 0; i < N; i++) { const r = data[i*3], g = data[i*3+1], b = data[i*3+2]; Y[i] = 0.299*r + 0.587*g + 0.114*b; ch[0][i] = r/255; ch[1][i] = g/255; ch[2][i] = b/255; }
    const Yb = boxBlur(Y, w, h, 7);
    const mask = new Uint8Array(N), kind = new Uint8Array(N); // kind 0 warm,1 red,2 cool
    for (let i = 0; i < N; i++) {
      const r = data[i*3], g = data[i*3+1], b = data[i*3+2], [hh, s, v] = hsv(r, g, b), lc = Y[i] - Yb[i];
      const bright = Y[i] > 170 && lc > 34, neonRed = r > 185 && g < 105 && b < 125 && (r - Math.max(g, b)) > 95, cyan = hh > 150 && hh < 250 && s > 0.35 && v > 0.62 && lc > 20;
      if (bright || neonRed || cyan) mask[i] = 1;
      kind[i] = (r > 140 && g < 0.62 * r && b < 0.7 * r) ? 1 : (cyan || (hh > 140 && hh < 260 && s > 0.3)) ? 2 : 0;
    }
    // компоненты (с дилатацией, чтобы буквы вывески слипались)
    const dil = 3, m2 = new Uint8Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y*w+x]) for (let dy = -dil; dy <= dil; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -dil; dx <= dil; dx++) { const xx = x + dx; if (xx >= 0 && xx < w) m2[yy*w+xx] = 1; } }
    const lab = new Int32Array(N).fill(-1), comps = [];
    for (let i = 0; i < N; i++) {
      if (!m2[i] || lab[i] >= 0) continue;
      const id = comps.length, st = [i]; lab[i] = id; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const px = [];
      while (st.length) { const p = st.pop(), x = p % w, y = (p / w) | 0; if (mask[p]) px.push(p); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = yy*w+xx; if (m2[q] && lab[q] < 0) { lab[q] = id; st.push(q); } } }
      comps.push({ x0, y0, x1, y1, px });
    }
    const lamps = [], compact = new Uint8Array(N);
    for (const c of comps) {
      const bw = (c.x1 - c.x0 + 1) * S, bh = (c.y1 - c.y0 + 1) * S;
      if (c.px.length < 3) { continue; }
      if (bw <= 40 && bh <= 40) {
        let peak = 0, sx = 0, sy = 0, sw = 0, sr = 0, sg = 0, sb = 0;
        for (const p of c.px) { const y = Y[p]; if (y > peak) peak = y; sx += (p % w) * y; sy += ((p / w) | 0) * y; sw += y; sr += ch[0][p]; sg += ch[1][p]; sb += ch[2][p]; }
        sr /= c.px.length; sg /= c.px.length; sb /= c.px.length;
        for (const p of c.px) compact[p] = 1;
        if (peak < 185) continue;
        const [hh, ss] = hsv(sr*255, sg*255, sb*255);
        const tone = (ss > 0.6 && (hh < 18 || hh > 340)) ? 1 : (hh > 140 && hh < 260 && ss > 0.3) ? 2 : 0;
        lamps.push([Math.round(sx/sw*S + S/2), Math.round(sy/sw*S + S/2), Math.max(bw, bh), tone]);
      }
    }
    // слои
    const layers = [], signs = [];
    const inRect = (i, r) => { const x = (i % w) * S, y = ((i / w) | 0) * S; return x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]; };
    const signRects = (SIGNS[L] || []);
    const owner = new Int16Array(N).fill(-1);
    signRects.forEach((s, k) => { for (let i = 0; i < N; i++) if (mask[i] && owner[i] < 0 && inRect(i, s[2])) owner[i] = k; });
    const names = ['warm', 'red', 'cool'];
    for (let k = 0; k < 3; k++) {
      const pres = new Uint8Array(N); let cnt = 0;
      for (let i = 0; i < N; i++) if (mask[i] && !compact[i] && owner[i] < 0 && kind[i] === k) { pres[i] = 1; cnt++; }
      if (cnt < 12) continue;
      const b = bloom(ch, pres), { buf, mx } = toRgb8(b);
      if (mx < 20) continue;
      const file = `g${L}_${names[k]}.webp`;
      await sharp(buf, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 74, effort: 5 }).toFile(`${OUT}/${file}`);
      layers.push({ file, kind: names[k] });
    }
    for (let k = 0; k < signRects.length; k++) {
      const [zone, tone, r] = signRects[k], pres = new Uint8Array(N); let cnt = 0;
      for (let i = 0; i < N; i++) if (owner[i] === k) { pres[i] = 1; cnt++; }
      if (cnt < 6) { console.log('empty sign', L, zone, r); continue; }
      const b = bloom(ch, pres), M = 70;
      const ex = Math.max(0, Math.floor((r[0] - M) / S)), ey = Math.max(0, Math.floor((r[1] - M) / S)), ex1 = Math.min(w, Math.ceil((r[0] + r[2] + M) / S)), ey1 = Math.min(h, Math.ceil((r[1] + r[3] + M) / S));
      const { buf } = toRgb8(b, ex, ey, ex1 - ex, ey1 - ey), file = `g${L}_sign${k}.webp`;
      await sharp(buf, { raw: { width: ex1 - ex, height: ey1 - ey, channels: 3 } }).webp({ quality: 74, effort: 5 }).toFile(`${OUT}/${file}`);
      signs.push({ file, zone, tone, x: ex * S, y: ey * S, w: (ex1 - ex) * S, h: (ey1 - ey) * S });
    }
    meta.levels[L] = { layers, signs, lamps };
    console.log('L' + L, 'lamps', lamps.length, 'layers', layers.map(l => l.file).join(','), 'signs', signs.length);
    // основная картинка
    await sharp(`/tmp/work/s${L}.png`).webp({ quality: 88, effort: 5 }).toFile(`${OUT}/s${L}.webp`);
  }
  fs.writeFileSync('/tmp/work/glowmeta.json', JSON.stringify(meta));
})();
