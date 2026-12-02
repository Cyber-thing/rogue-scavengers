import { useEffect, useRef, type RefObject } from "react";
import type { Box, Pt, ScreenRect } from "./hubData";

/* ===================== Canvas-эффекты хаба: помехи на экранах, глитч, пыль, дым, общий шум ===================== */
const S = 0.5;

export interface MoteZone { p: number; x: number; y: number; w: number; h: number }
export interface FxSpec {
  w: number; h: number; // размер картинки в «картиночных» координатах
  screens: ScreenRect[];
  masks: { box: Box; url: string; cutter: boolean }[]; // силуэты бойцов (если есть), чтобы снег не заходил на них
  motes: MoteZone[]; // последняя зона — «весь кадр»
  puff: Pt | null; // дым (только когда открыта Резак)
  ember: Pt | null; // искры у лампы
}

const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function HubFx({ bg, cutter, spec }: { bg: string; cutter: boolean; spec: FxSpec }) {
  const noiseRef = useRef<HTMLCanvasElement>(null);
  const glitchRef = useRef<HTMLCanvasElement>(null);
  const dustRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const cfg = useRef({ cutter });
  cfg.current.cutter = cutter;
  useEffect(() => { if (imgRef.current) imgRef.current.src = bg; }, [bg]);

  const CW = Math.round(spec.w * S), CH = Math.round(spec.h * S);

  useEffect(() => {
    const nc = noiseRef.current, gc = glitchRef.current, dc = dustRef.current;
    if (!nc || !gc || !dc) return;
    const n = nc.getContext("2d")!, g = gc.getContext("2d")!, d = dc.getContext("2d")!;
    const { w: IW, h: IH, screens: SCREENS } = spec;
    const img = new Image();
    img.src = bg;
    imgRef.current = img;

    // Силуэты бойцов: помехи и глитч рисуются «на фоне», за спинами персонажей.
    const mkCut = (cutterFlag: boolean) => {
      const cv = document.createElement("canvas"); cv.width = CW; cv.height = CH;
      const cx = cv.getContext("2d")!;
      for (const m of spec.masks.filter((m) => m.cutter === cutterFlag)) {
        const im = new Image();
        im.onload = () => {
          for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) cx.drawImage(im, m.box.x * S + dx, m.box.y * S + dy, m.box.w * S, m.box.h * S);
        };
        im.src = m.url;
      }
      return cv;
    };
    const cutBase = mkCut(false);
    const cutCutter = mkCut(true);
    const hasMasks = spec.masks.length > 0;
    const carve = (ctx: CanvasRenderingContext2D) => {
      if (!hasMasks) return;
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(cutBase, 0, 0);
      if (cfg.current.cutter) ctx.drawImage(cutCutter, 0, 0);
      ctx.restore();
    };
    const reduce = reducedMotion();

    const frames = SCREENS.map((s) => n.createImageData(Math.max(1, Math.round(s.w * S)), Math.max(1, Math.round(s.h * S))));

    // пылинки в конусах света ламп
    const motes = Array.from({ length: 90 }, () => {
      const zone = Math.random();
      let acc = 0, z = spec.motes[spec.motes.length - 1];
      for (const c of spec.motes) { acc += c.p; if (zone < acc) { z = c; break; } }
      const x = z.x + Math.random() * z.w;
      const y = z.y + Math.random() * z.h;
      return { x, y, vx: (Math.random() - 0.5) * 7, vy: (Math.random() - 0.5) * 5 - 1.5, r: 0.6 + Math.random() * 1.1, a: 0.12 + Math.random() * 0.35, ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 1.6 };
    });
    const puffs: { x: number; y: number; vx: number; vy: number; age: number; life: number }[] = [];
    const embers: { x: number; y: number; vx: number; vy: number; age: number; life: number }[] = [];
    let puffT = 0, emberT = 0;

    let raf = 0, last = 0, t = 0, glitchUntil = 0, nextGlitch = 1200, hadGlitch = false;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (ts - last < 41) return;
      const dt = Math.min(0.1, (ts - last) / 1000);
      last = ts; t += dt;

      /* --- помехи (снег) --- */
      SCREENS.forEach((s, i) => {
        const im = frames[i], px = im.data, dens = s.kind === "riot" ? 0.2 : s.kind === "city" ? 0.3 : 0.38, amax = s.kind === "riot" ? 85 : 130;
        for (let p = 0; p < px.length; p += 4) {
          if (Math.random() < dens) {
            const v = 70 + Math.random() * 185;
            if (s.kind === "riot") { px[p] = v; px[p + 1] = v * 0.4; px[p + 2] = v * 0.4; }
            else { px[p] = v * 0.55; px[p + 1] = v * 0.95; px[p + 2] = v; }
            px[p + 3] = Math.random() * amax * s.k;
          } else px[p + 3] = 0;
        }
        const x = Math.round(s.x * S), y = Math.round(s.y * S);
        n.putImageData(im, x, y);
        // бегущая полоса развёртки
        const by = y + ((t * (0.22 + (i % 3) * 0.07) + i * 0.37) % 1) * im.height;
        n.fillStyle = s.kind === "riot" ? "rgba(255,120,110,.10)" : "rgba(170,240,255,.13)";
        n.fillRect(x, by, im.width, Math.max(2, im.height * 0.09));
        if (Math.random() < 0.12) {
          n.fillStyle = "rgba(255,255,255,.28)";
          n.fillRect(x, y + Math.random() * im.height, im.width * (0.3 + Math.random() * 0.7), 1);
        }
      });

      carve(n);

      /* --- глитч-срезы: кусок самой картинки, сдвинутый вбок --- */
      const nowMs = ts;
      if (!reduce && nowMs > nextGlitch && glitchUntil < nowMs) {
        glitchUntil = nowMs + 120 + Math.random() * 220;
        nextGlitch = glitchUntil + 1400 + Math.random() * 3600;
      }
      if (hadGlitch) { g.clearRect(0, 0, CW, CH); hadGlitch = false; }
      if (nowMs < glitchUntil && img.complete && img.naturalWidth) {
        const kx = img.naturalWidth / IW, ky = img.naturalHeight / IH; // картинка может быть другого разрешения
        const targets = [SCREENS[0]];
        if (Math.random() < 0.5) targets.push(SCREENS[1 + Math.floor(Math.random() * (SCREENS.length - 1))]);
        for (const s of targets) {
          g.save();
          g.beginPath(); g.rect(s.x * S, s.y * S, s.w * S, s.h * S); g.clip();
          const k = 2 + Math.floor(Math.random() * 3);
          for (let j = 0; j < k; j++) {
            const sh = 3 + Math.random() * 14, sy = s.y + Math.random() * (s.h - sh), dx = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 22) * (s.w / 300 + 0.4);
            g.drawImage(img, s.x * kx, sy * ky, s.w * kx, sh * ky, (s.x + dx) * S, sy * S, s.w * S, sh * S);
            g.fillStyle = Math.random() < 0.5 ? "rgba(255,40,70,.16)" : "rgba(40,230,255,.16)";
            g.fillRect(s.x * S, sy * S, s.w * S, sh * S);
          }
          g.restore();
        }
        carve(g);
        hadGlitch = true;
      }

      /* --- пыль, дым, искры --- */
      d.clearRect(0, 0, CW, CH);
      for (const m of motes) {
        m.x += m.vx * dt; m.y += m.vy * dt;
        if (m.x < 0) m.x = IW; else if (m.x > IW) m.x = 0;
        if (m.y < 20) m.y = IH * 0.78; else if (m.y > IH * 0.8) m.y = 30;
        const a = m.a * (0.55 + 0.45 * Math.sin(t * m.sp + m.ph));
        d.fillStyle = `rgba(255,214,150,${a.toFixed(3)})`;
        d.fillRect(m.x * S, m.y * S, m.r, m.r);
      }
      puffT -= dt;
      if (spec.puff && puffT <= 0 && cfg.current.cutter) { puffT = 0.45 + Math.random() * 0.5; puffs.push({ x: spec.puff[0] + Math.random() * 8, y: spec.puff[1], vx: (Math.random() - 0.3) * 7, vy: -(10 + Math.random() * 9), age: 0, life: 3 + Math.random() * 1.5 }); }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.age += dt;
        if (p.age > p.life) { puffs.splice(i, 1); continue; }
        p.x += (p.vx + Math.sin(p.age * 1.7 + i) * 4) * dt; p.y += p.vy * dt;
        const k = p.age / p.life, r = (5 + k * 20) * S, al = 0.16 * Math.sin(Math.min(1, k) * Math.PI);
        const gr = d.createRadialGradient(p.x * S, p.y * S, 0, p.x * S, p.y * S, r);
        gr.addColorStop(0, `rgba(210,220,230,${al.toFixed(3)})`); gr.addColorStop(1, "rgba(210,220,230,0)");
        d.fillStyle = gr; d.fillRect(p.x * S - r, p.y * S - r, r * 2, r * 2);
      }
      emberT -= dt;
      if (spec.ember && emberT <= 0) { emberT = 0.35 + Math.random() * 0.8; embers.push({ x: spec.ember[0] + Math.random() * 6, y: spec.ember[1], vx: (Math.random() - 0.5) * 8, vy: -(14 + Math.random() * 16), age: 0, life: 1.4 + Math.random() * 1.2 }); }
      for (let i = embers.length - 1; i >= 0; i--) {
        const p = embers[i]; p.age += dt;
        if (p.age > p.life) { embers.splice(i, 1); continue; }
        p.x += (p.vx + Math.sin(p.age * 5 + i) * 6) * dt; p.y += p.vy * dt;
        d.fillStyle = `rgba(255,${160 + Math.random() * 50 | 0},70,${(0.8 * (1 - p.age / p.life)).toFixed(3)})`;
        d.fillRect(p.x * S, p.y * S, 1.5, 1.5);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <canvas ref={noiseRef} width={CW} height={CH} className="fx fx-canvas fx-noise" aria-hidden="true" />
      <canvas ref={glitchRef} width={CW} height={CH} className="fx fx-canvas" aria-hidden="true" />
      <canvas ref={dustRef} width={CW} height={CH} className="fx fx-canvas fx-dust" aria-hidden="true" />
    </>
  );
}

/* ===================== Общий лёгкий шум по всей картинке + редкие помехи ===================== */
export function HubStatic({ stageRef, w, h, res }: { stageRef: RefObject<HTMLDivElement | null>; w: number; h: number; res: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const CW = res, CH = Math.round((res * h) / w);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const im = ctx.createImageData(CW, CH), px = im.data;
    const reduce = reducedMotion();
    const stage = () => stageRef.current;

    let raf = 0, last = 0;
    let burstUntil = 0, nextBurst = performance.now() + 2500 + Math.random() * 3500;
    let burstStart = 0;

    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (ts - last < 55) return; // ~18 fps — «плёночное» зерно
      last = ts;

      if (!reduce && ts > nextBurst && ts > burstUntil) {
        burstStart = ts;
        burstUntil = ts + 180 + Math.random() * 380;
        nextBurst = burstUntil + 3500 + Math.random() * 7500;
      }
      const burst = ts < burstUntil;
      const st = stage();

      // лёгкое постоянное зерно; во время помехи — гуще и ярче
      const dens = burst ? 0.5 : 0.2, amax = burst ? 120 : 30;
      for (let p = 0; p < px.length; p += 4) {
        if (Math.random() < dens) {
          const v = Math.random() * 255;
          px[p] = v; px[p + 1] = v; px[p + 2] = v;
          px[p + 3] = Math.random() * amax;
        } else px[p + 3] = 0;
      }
      ctx.putImageData(im, 0, 0);

      if (burst) {
        const k = 3 + Math.floor(Math.random() * 5);
        for (let i = 0; i < k; i++) {
          const y = Math.random() * CH, hh = 1 + Math.random() * Math.max(2, CH * 0.03);
          ctx.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.22)" : Math.random() < 0.5 ? "rgba(255,60,90,.2)" : "rgba(60,230,255,.22)";
          ctx.fillRect(0, y, CW, hh);
        }
        // широкая тёмная полоса, ползущая вниз
        const prog = Math.min(1, (ts - burstStart) / Math.max(1, burstUntil - burstStart));
        ctx.fillStyle = "rgba(0,0,0,.18)";
        ctx.fillRect(0, prog * CH, CW, CH * 0.06);
        if (st) {
          st.dataset.glitch = "1";
          st.style.setProperty("--gx", ((Math.random() - 0.5) * 7).toFixed(1) + "px");
          st.style.setProperty("--gy", ((Math.random() - 0.5) * 1.6).toFixed(1) + "px");
        }
      } else if (st && st.dataset.glitch) {
        delete st.dataset.glitch;
        st.style.removeProperty("--gx");
        st.style.removeProperty("--gy");
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      const st = stage();
      if (st) { delete st.dataset.glitch; st.style.removeProperty("--gx"); st.style.removeProperty("--gy"); }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={ref} width={CW} height={CH} className="fx fx-canvas fx-static" aria-hidden="true" />;
}
