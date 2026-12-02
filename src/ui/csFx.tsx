import { useEffect, useRef } from "react";
import type { Zone } from "../game/cutscene";

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];

interface P {
  x: number; y: number; vx: number; vy: number; life: number; max: number; size: number;
  col: string; kind: "ember" | "spark" | "smoke" | "dust" | "debris"; rot: number; vr: number;
}

interface FxProps {
  ar: number; rain?: number; tint?: string; zones?: Zone[]; burst?: { x: number; y: number; n: number };
}

/** Дождь + частицы поверх картинки. Размер холста фиксирован по пропорциям кадра, масштабируется CSS. */
export function FxCanvas({ ar, rain = 0, tint = "200,215,255", zones = [], burst }: FxProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const W = 880, H = Math.round(W / ar);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    const lite = reduced();
    const rainK = lite ? rain * 0.5 : rain;

    // спрайт мягкого пятна для дыма / свечения
    const spr = document.createElement("canvas");
    spr.width = spr.height = 64;
    const sg = spr.getContext("2d")!;
    const gr = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64);

    // капли дождя
    type D = { x: number; y: number; len: number; spd: number; near: boolean };
    const mkDrop = (init: boolean): D => {
      const near = Math.random() > 0.72;
      return { x: rnd(-120, W + 40), y: init ? rnd(-40, H) : rnd(-80, -10), len: near ? rnd(22, 40) : rnd(9, 20), spd: near ? rnd(1100, 1600) : rnd(620, 960), near };
    };
    const drops: D[] = Array.from({ length: Math.round((W * H) / 1500 * rainK) }, () => mkDrop(true));

    const parts: P[] = [];
    const acc = zones.map(() => 0);
    const spawn = (z: Zone) => {
      const x = (z.x + Math.random() * z.w) / 100 * W, y = (z.y + Math.random() * z.h) / 100 * H;
      const col = z.c ? pick(z.c) : "#ffffff";
      if (z.kind === "ember") parts.push({ x, y, vx: rnd(-8, 12), vy: -rnd(18, 60), life: 0, max: rnd(1.6, 3.8), size: rnd(0.9, 2.4), col, kind: "ember", rot: Math.random() * 6, vr: 0 });
      else if (z.kind === "spark") { const a = rnd(0, Math.PI * 2), s = rnd(60, 300); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 0, max: rnd(0.22, 0.6), size: rnd(1, 2), col, kind: "spark", rot: 0, vr: 0 }); }
      else if (z.kind === "smoke") parts.push({ x, y, vx: rnd(-6, 10), vy: -rnd(10, 26), life: 0, max: rnd(3, 5.5), size: rnd(22, 46), col: "#c8c0d8", kind: "smoke", rot: 0, vr: 0 });
      else parts.push({ x, y, vx: rnd(-30, -6), vy: rnd(-6, 14), life: 0, max: rnd(2, 4), size: rnd(0.8, 1.6), col: "#ffb0d8", kind: "dust", rot: 0, vr: 0 });
    };
    if (burst) {
      for (let i = 0; i < burst.n; i++) {
        const a = rnd(Math.PI * 0.55, Math.PI * 1.7), s = rnd(160, 900);
        parts.push({
          x: (burst.x + rnd(-4, 4)) / 100 * W, y: (burst.y + rnd(-8, 8)) / 100 * H,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 - 120, life: 0, max: rnd(1.1, 2.2), size: rnd(3, 13),
          col: Math.random() < 0.3 ? "#ff6ab0" : "#2a1826", kind: "debris", rot: rnd(0, 6), vr: rnd(-9, 9),
        });
      }
      for (let i = 0; i < 70; i++) {
        const a = rnd(0, Math.PI * 2), s = rnd(200, 760);
        parts.push({ x: burst.x / 100 * W, y: burst.y / 100 * H, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rnd(0.25, 0.7), size: rnd(1, 2.4), col: pick(["#ffffff", "#ffd0e8", "#ff4a90", "#ffe28a"]), kind: "spark", rot: 0, vr: 0 });
      }
    }

    let raf = 0, last = performance.now();
    const [tr, tg, tb] = tint.split(",").map(Number);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      g.clearRect(0, 0, W, H);

      // дождь
      if (drops.length) {
        g.lineCap = "round";
        for (let pass = 0; pass < 2; pass++) {
          const nearPass = pass === 1;
          g.strokeStyle = `rgba(${tr},${tg},${tb},${nearPass ? 0.42 : 0.2})`;
          g.lineWidth = nearPass ? 1.5 : 1;
          g.beginPath();
          for (const d of drops) {
            if (d.near !== nearPass) continue;
            d.y += d.spd * dt; d.x -= d.spd * 0.2 * dt;
            if (d.y - d.len > H) { const n = mkDrop(false); d.x = n.x; d.y = n.y; d.len = n.len; d.spd = n.spd; d.near = n.near; }
            g.moveTo(d.x, d.y); g.lineTo(d.x + d.len * 0.2, d.y - d.len);
          }
          g.stroke();
        }
      }

      // источники частиц
      zones.forEach((z, i) => {
        acc[i] += z.rate * dt * (lite ? 0.5 : 1);
        while (acc[i] >= 1) { acc[i] -= 1; if (parts.length < 420) spawn(z); }
      });

      g.globalCompositeOperation = "lighter";
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        if (p.life >= p.max) { parts.splice(i, 1); continue; }
        const k = p.life / p.max;
        if (p.kind === "spark") { p.vy += 620 * dt; p.vx *= 1 - dt * 1.4; }
        else if (p.kind === "debris") { p.vy += 1100 * dt; p.vx *= 1 - dt * 0.6; p.rot += p.vr * dt; }
        else if (p.kind === "ember") { p.vx += Math.sin(p.life * 4 + p.y * 0.03) * 22 * dt; }
        else if (p.kind === "smoke") { p.size += 9 * dt; }
        p.x += p.vx * dt; p.y += p.vy * dt;

        if (p.kind === "ember") {
          const a = (1 - k) * (0.6 + 0.4 * Math.sin(p.life * 22 + p.x));
          g.globalAlpha = Math.max(0, a * 0.28); g.fillStyle = p.col; g.drawImage(spr, p.x - p.size * 3, p.y - p.size * 3, p.size * 6, p.size * 6);
          g.globalAlpha = Math.max(0, a); g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        } else if (p.kind === "spark") {
          g.globalAlpha = 1 - k; g.strokeStyle = p.col; g.lineWidth = p.size;
          g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); g.stroke();
        } else if (p.kind === "smoke") {
          g.globalAlpha = Math.sin(k * Math.PI) * 0.1; g.drawImage(spr, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
        } else if (p.kind === "dust") {
          g.globalAlpha = Math.sin(k * Math.PI) * 0.5; g.fillStyle = p.col; g.fillRect(p.x, p.y, p.size, p.size);
        } else {
          g.globalCompositeOperation = "source-over";
          g.globalAlpha = Math.min(1, (1 - k) * 1.4);
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
          g.fillStyle = p.col; g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
          g.strokeStyle = "rgba(255,90,170,.8)"; g.lineWidth = 1; g.strokeRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
          g.restore();
          g.globalCompositeOperation = "lighter";
        }
      }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={ref} width={W} height={H} className="cs-canvas" aria-hidden="true" />;
}

/* ====== Помехи старого телевизора. Используется на весь экран и для зерна поверх кадров. ====== */
export function StaticCanvas({ res = 176, className = "", bars = true, grain = false }: { res?: number; className?: string; bars?: boolean; grain?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const CW = res, CH = Math.round(res * 9 / 16);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    const im = g.createImageData(CW, CH), px = im.data;
    let raf = 0, last = 0, roll = 0;
    const COLS = ["#c8c8c8", "#c8c800", "#00c8c8", "#00c800", "#c800c8", "#c80000", "#0000c8"];
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (ts - last < (grain ? 60 : 34)) return;
      last = ts;
      for (let p = 0; p < px.length; p += 4) {
        const v = Math.random() * 255;
        if (grain) { px[p] = px[p + 1] = px[p + 2] = v; px[p + 3] = Math.random() < 0.35 ? 70 : 0; }
        else {
          const tint = Math.random();
          px[p] = v * (tint > 0.93 ? 1.0 : 0.92); px[p + 1] = v * (tint > 0.96 ? 0.6 : 0.94); px[p + 2] = v * (tint > 0.9 ? 1 : 0.98); px[p + 3] = 255;
        }
      }
      g.putImageData(im, 0, 0);
      if (!grain) {
        roll = (roll + 0.045) % 1.4;
        const ry = (roll - 0.2) * CH;
        g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(0, ry, CW, CH * 0.12);
        g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(0, ry + CH * 0.12, CW, CH * 0.035);
        if (bars) {
          if (Math.random() < 0.5) { g.fillStyle = `rgba(255,255,255,${rnd(0.2, 0.7).toFixed(2)})`; g.fillRect(0, rnd(0, CH), CW, rnd(1, 5)); }
          if (Math.random() < 0.09) { const bw = CW / COLS.length; COLS.forEach((cl, i) => { g.fillStyle = cl; g.globalAlpha = 0.75; g.fillRect(i * bw, CH * 0.3, bw + 1, CH * 0.22); }); g.globalAlpha = 1; }
          if (Math.random() < 0.3) { const y = rnd(0, CH * 0.9), h = rnd(3, 14); g.drawImage(c, 0, y, CW, h, rnd(-12, 12), y, CW, h); }
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} width={CW} height={CH} className={"cs-noise " + className} aria-hidden="true" />;
}
