import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import "../biz.css";
import { BAL, DL } from "../game/consts";
import { BIZ } from "../game/content";
import { meta } from "../game/state";
import { Snd } from "../game/audio";
import { bizBuy, closeModal, enterHub, startRun } from "../game/economy";
import { BIZ_MAX_LEVEL, BIZ_ORDER, BIZ_PLOTS, BIZ_WIRE_X, BIZ_ZONES, STREET_H, STREET_W, hitTestBizPlot, zoneAt, type BizId } from "../game/art/bizStreet";
import { BIZ_IMG, GLOW, maskUrl } from "../game/art/bizAssets";
import { Btn, useGame } from "./common";
import { cn } from "../utils/cn";

/* ===================== ЭКРАН «УЛУЧШИТЬ СВАЛКУ» =====================
   Одна картинка улицы в 4 состояниях (s1…s4). Каждое здание показывает кадр СВОЕГО уровня в своей зоне,
   а при прокачке меняется через глитч. Под каждым зданием — окошко: что даёт сейчас, что будет дальше и кнопка.

   Рендер: зоны склеиваются в один canvas только при смене уровня (дёшево для GPU и для слабых телефонов),
   свечение — один лёгкий оверлей (canvas, режим screen): запечённый bloom по зонам + вывески, мигающие
   независимо, + мелкие лампочки. Мерцание — по тем же таблицам ключевых кадров, что и неон в хабе. */

type Levels = Record<BizId, number>;
interface Fx { from: number; to: number; key: number }
type Kind = "warm" | "red" | "cool";
type ZoneGlow = Partial<Record<Kind, HTMLCanvasElement>>;
interface Scene { levels: Levels; glow: Record<BizId, ZoneGlow> }

const lvOf = (id: BizId) => Math.max(0, Math.min(BIZ_MAX_LEVEL, (meta.biz?.[id] as number) | 0));
const readLevels = (): Levels => ({ laundry: lvOf("laundry"), clinic: lvOf("clinic"), pawn: lvOf("pawn"), noodle: lvOf("noodle") });
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const pctX = (x: number) => (x / STREET_W) * 100 + "%";
const pctY = (y: number) => (y / STREET_H) * 100 + "%";
const rectStyle = (r: { x: number; y: number; w: number; h: number }): CSSProperties => ({ left: pctX(r.x), top: pctY(r.y), width: (r.w / STREET_W) * 100 + "%", height: (r.h / STREET_H) * 100 + "%" });
const mkCanvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

/* ------------------------------ загрузка картинок ------------------------------ */
const imgCache = new Map<string, Promise<HTMLImageElement>>();
const loadImg = (src: string) => {
  let p = imgCache.get(src);
  if (!p) { p = new Promise<HTMLImageElement>((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(im); im.src = src; }); imgCache.set(src, p); }
  return p;
};
function useStreetImages() {
  const [imgs, setImgs] = useState<HTMLImageElement[]>([]);
  useEffect(() => {
    let dead = false;
    Promise.all(BIZ_IMG.map(loadImg)).then((a) => { if (!dead) setImgs(a); });
    return () => { dead = true; };
  }, []);
  return imgs;
}

/* --------------------- склейка зон + свечение по зонам --------------------- */
const GW = 660, GH = 265; // свечение рисуется втрое мельче картинки — оно мягкое, а canvas остаётся лёгким
/* Слой k виден там, где его маска, минус всё, что поверх него лежит (последовательная нормализация) */
async function composeScene(levels: Levels, imgs: HTMLImageElement[], dest: HTMLCanvasElement): Promise<Scene> {
  const W = dest.width, H = dest.height;
  const masks: Partial<Record<BizId, HTMLImageElement>> = {
    clinic: await loadImg(maskUrl(1, levels.laundry, levels.clinic)),
    pawn: await loadImg(maskUrl(2, levels.clinic, levels.pawn)),
    noodle: await loadImg(maskUrl(3, levels.pawn, levels.noodle)),
  };
  const off = mkCanvas(W, H), octx = off.getContext("2d")!, tmp = mkCanvas(W, H), tctx = tmp.getContext("2d")!;
  const glow: Record<BizId, ZoneGlow> = { laundry: {}, clinic: {}, pawn: {}, noodle: {} };
  for (let k = 0; k < BIZ_ORDER.length; k++) {
    const id = BIZ_ORDER[k], m = masks[id], lv = levels[id];
    if (!m) octx.drawImage(imgs[lv], 0, 0, W, H);
    else {
      tctx.globalCompositeOperation = "source-over"; tctx.clearRect(0, 0, W, H);
      tctx.drawImage(imgs[lv], 0, 0, W, H);
      tctx.globalCompositeOperation = "destination-in"; tctx.drawImage(m, 0, 0, W, H);
      octx.drawImage(tmp, 0, 0);
    }
    for (const l of GLOW[lv]?.layers ?? []) {
      const c = mkCanvas(GW, GH), cx = c.getContext("2d")!;
      cx.drawImage(await loadImg(l.src), 0, 0, GW, GH);
      if (m) { cx.globalCompositeOperation = "destination-in"; cx.drawImage(m, 0, 0, GW, GH); }
      cx.globalCompositeOperation = "destination-out";
      for (let j = k + 1; j < BIZ_ORDER.length; j++) { const mj = masks[BIZ_ORDER[j]]; if (mj) cx.drawImage(mj, 0, 0, GW, GH); }
      glow[id][l.kind] = c;
    }
  }
  // одним движением — без мигания пустого кадра
  dest.getContext("2d")!.drawImage(off, 0, 0);
  return { levels: { ...levels }, glow };
}

/* ---------------------- мерцание (таблицы ключевых кадров как в hub.css) ---------------------- */
type KF = number[][];
const NEON: KF = [[0, 1], [.08, 1], [.084, .15], [.092, 1], [.098, .4], [.104, 1], [.38, 1], [.383, .05], [.40, .05], [.404, .9], [.412, .1], [.425, 1], [.71, 1], [.715, .5], [.723, 1], [1, 1]];
const AMBER: KF = [[0, 1], [.22, .94], [.226, .55], [.232, .98], [.61, 1], [.614, .8], [.62, 1], [.84, .9], [1, 1]];
const SCREEN: KF = [[0, .6], [.09, 1], [.18, .4], [.31, .9], [.44, .55], [.57, 1], [.66, .45], [.79, .95], [.91, .65]];
const POWER: KF = [[0, 0], [.06, .9], [.09, .1], [.17, .75], [.21, .05], [.34, 1], [.37, .25], [.49, 1], [.53, .6], [.58, 1]];
const kfLin = (T: KF, u: number) => {
  for (let i = 1; i < T.length; i++) if (u <= T[i][0]) { const [p0, v0] = T[i - 1], [p1, v1] = T[i]; return v0 + ((v1 - v0) * (u - p0)) / (p1 - p0 || 1); }
  return T[T.length - 1][1];
};
const kfStep = (T: KF, u: number) => { let v = T[0][1]; for (const [p, val] of T) { if (u >= p) v = val; else break; } return v; };
const POWER_MS = 1500;

/* Мелкие лампочки: каждая мерцает по-своему. */
interface Lamp { x: number; y: number; r: number; tone: number; ph: number; sp: number; mode: number }
const LAMPS: Record<BizId, Lamp[]>[] = [0, 1, 2, 3].map((lv) => {
  const out: Record<BizId, Lamp[]> = { laundry: [], clinic: [], pawn: [], noodle: [] };
  for (const [x, y, size, tone] of GLOW[lv]?.lamps ?? []) {
    const h = ((x * 73856093) ^ (y * 19349663)) >>> 0, q = (h % 1000) / 1000;
    out[zoneAt(x, y)].push({ x, y, r: Math.max(20, Math.min(54, size * 1.7 + 14)), tone, ph: q * 6.283, sp: 0.5 + ((h >> 10) % 100) / 77, mode: size <= 22 && tone === 1 ? 2 : q > 0.82 ? 1 : 0 });
  }
  return out;
});
function makeSprites(): HTMLCanvasElement[] {
  return [[255, 196, 110], [255, 72, 52], [120, 226, 255]].map(([r, g, b]) => {
    const c = mkCanvas(64, 64), x = c.getContext("2d")!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${Math.min(255, r + 40)},${Math.min(255, g + 60)},${Math.min(255, b + 70)},.95)`);
    gr.addColorStop(0.16, `rgba(${r},${g},${b},.7)`);
    gr.addColorStop(0.5, `rgba(${r},${g},${b},.17)`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return c;
  });
}

/* ------------------------------- ГЛИТЧ-ЭФФЕКТ ------------------------------- */
const GLITCH_MS = 1300;
const rnd = Math.random;

function GlitchLayer({ id, fx, imgs, stageRef, onDone }: { id: BizId; fx: Fx; imgs: HTMLImageElement[]; stageRef: RefObject<HTMLDivElement | null>; onDone: (id: BizId, key: number, to: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const plot = BIZ_PLOTS.find((p) => p.id === id)!;

  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d");
    const A = imgs[fx.from], B = imgs[fx.to];
    if (!cv || !ctx || !A || !B) { doneRef.current(id, fx.key, fx.to); return; }
    const stageW = stageRef.current?.clientWidth || 1000;
    const k = Math.min(1, (stageW * Math.min(2, window.devicePixelRatio || 1)) / STREET_W);
    const cw = Math.max(2, Math.round(plot.w * k)), ch = Math.max(2, Math.round(plot.h * k));
    cv.width = cw; cv.height = ch;
    const zone = BIZ_ZONES[id];
    const draw = (src: HTMLImageElement, sy: number, sh: number, dx: number) => ctx.drawImage(src, plot.x, plot.y + sy, plot.w, sh, dx * k, sy * k, cw, sh * k);
    const t0 = performance.now();
    let raf = 0, last = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 42) return; // ~24 кадров/с — «рваный» ритм
      last = now;
      const T = (now - t0) / GLITCH_MS;
      ctx.save();
      // эффект не вылезает за пределы зоны своего здания
      ctx.beginPath();
      zone.forEach(([x, y], i) => (i ? ctx.lineTo((x - plot.x) * k, (y - plot.y) * k) : ctx.moveTo((x - plot.x) * k, (y - plot.y) * k)));
      ctx.closePath(); ctx.clip();
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      if (T >= 1) {
        draw(B, 0, plot.h, 0);
        ctx.restore();
        cancelAnimationFrame(raf);
        doneRef.current(id, fx.key, fx.to);
        return;
      }
      const power = Math.sin(Math.PI * T); // 0 → 1 → 0
      const pNew = T < 0.16 ? 0 : T > 0.8 ? 1 : (T - 0.16) / 0.64;
      const base = rnd() < pNew * (0.4 + 0.6 * pNew) ? B : A;
      draw(base, 0, plot.h, 0);

      // сдвинутые полосы (срезы кадра) с красной / голубой «подсветкой каналов»
      const strips = Math.round(2 + power * 10);
      for (let i = 0; i < strips; i++) {
        const sh = 5 + rnd() * 40, sy = rnd() * (plot.h - sh), dx = (rnd() < 0.5 ? -1 : 1) * (12 + rnd() * 90 * (0.3 + power));
        draw(rnd() < 0.5 ? A : B, sy, sh, dx);
        ctx.globalAlpha = 0.18 + rnd() * 0.22;
        ctx.fillStyle = rnd() < 0.5 ? "#ff2a5a" : "#27f2ff";
        ctx.fillRect(0, sy * k, cw, sh * k);
        ctx.globalAlpha = 1;
      }
      // разъезд каналов: призрачная копия со сдвигом
      if (rnd() < 0.55 * power + 0.1) {
        ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.22;
        ctx.drawImage(rnd() < 0.5 ? A : B, plot.x, plot.y, plot.w, plot.h, (rnd() < 0.5 ? -1 : 1) * (6 + rnd() * 16) * k, 0, cw, ch);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      }
      // цифровой «снег» блоками
      const blocks = Math.round(power * 9);
      for (let i = 0; i < blocks; i++) {
        ctx.globalAlpha = 0.25 + rnd() * 0.4;
        ctx.fillStyle = ["#ffffff", "#27f2ff", "#ff2a5a", "#ffb340"][(rnd() * 4) | 0];
        ctx.fillRect(rnd() * cw, rnd() * ch, (10 + rnd() * 70) * k, (2 + rnd() * 9) * k);
      }
      // вспышка и строчная развёртка
      ctx.globalAlpha = 1;
      if (rnd() < 0.16 * power + 0.03) { ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.fillRect(0, 0, cw, ch); }
      ctx.fillStyle = "rgba(0,0,0,.16)";
      for (let y = 0; y < ch; y += 3) ctx.fillRect(0, y, cw, 1);
      ctx.restore();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx.key, imgs]);

  return <canvas ref={ref} className="bz-glitch" style={rectStyle(plot)} aria-hidden="true" />;
}

/* ------------------------- СЦЕНА: картинка + свечение ------------------------- */
function StreetScene({ shown, shownRef, fxRef, surgeRef, imgs, stageRef }: { shown: Levels; shownRef: RefObject<Levels>; fxRef: RefObject<Partial<Record<BizId, Fx>>>; surgeRef: RefObject<Record<BizId, number> | null>; imgs: HTMLImageElement[]; stageRef: RefObject<HTMLDivElement | null> }) {
  const baseRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<Scene | null>(null);

  // склейка зон — только при смене уровней
  useEffect(() => {
    if (!imgs.length || !baseRef.current) return;
    let dead = false;
    const cv = baseRef.current;
    if (!cv.width || cv.width === 300) {
      const w = Math.min(STREET_W, Math.max(1280, Math.round((stageRef.current?.clientWidth || 1000) * Math.min(2, window.devicePixelRatio || 1))));
      cv.width = w; cv.height = Math.round((w * STREET_H) / STREET_W);
    }
    composeScene(shownRef.current!, imgs, cv).then((sc) => { if (!dead) sceneRef.current = sc; });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.laundry, shown.clinic, shown.pawn, shown.noodle, imgs]);

  // свечение: bloom по зонам + вывески + лампочки
  useEffect(() => {
    const cv = glowRef.current!, ctx = cv.getContext("2d")!, sprites = makeSprites(), K = cv.width / STREET_W, reduce = reducedMotion();
    const signImgs = new Map<string, HTMLImageElement>();
    Object.values(GLOW).forEach((g) => g.signs.forEach((s) => { loadImg(s.src).then((im) => signImgs.set(s.src, im)); }));
    let raf = 0, last = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (ts - last < 38) return; // ~25 кадров/с хватает для мерцания
      last = ts;
      const sc = sceneRef.current;
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (!sc) return;
      const t = ts / 1000;
      ctx.globalCompositeOperation = "lighter";
      for (const id of BIZ_ORDER) {
        if (fxRef.current![id]) continue; // пока здание «глючит» — свет гаснет
        const lv = sc.levels[id], age = ts - (surgeRef.current?.[id] ?? 0);
        const power = reduce || age >= POWER_MS ? 1 : kfStep(POWER, age / POWER_MS);
        const g = sc.glow[id];
        if (g.warm) { ctx.globalAlpha = 0.82 * power * (reduce ? 0.85 : 0.62 + 0.33 * (0.5 + 0.5 * Math.sin(t * 0.43 + 1))); ctx.drawImage(g.warm, 0, 0); }
        if (g.red) { ctx.globalAlpha = 0.8 * power * (reduce ? 1 : kfLin(NEON, (t / 5.7) % 1)); ctx.drawImage(g.red, 0, 0); }
        if (g.cool) { ctx.globalAlpha = 0.72 * power * (reduce ? 1 : kfStep(SCREEN, (t / 3.3) % 1)); ctx.drawImage(g.cool, 0, 0); }
        let si = 0;
        for (const s of GLOW[lv]?.signs ?? []) {
          if (s.zone !== id) continue;
          const im = signImgs.get(s.src), i = si++;
          if (!im) continue;
          const dly = i * 1.9 + s.x * 0.0031;
          let a: number;
          if (reduce) a = 0.55;
          else if (s.tone === "red") a = 0.58 * kfLin(NEON, ((t + dly) / (5.2 + (i % 3) * 1.3)) % 1);
          else if (s.tone === "amber") a = 0.5 * kfLin(AMBER, ((t + dly) / (7.1 + (i % 2) * 2.2)) % 1);
          else a = 0.6 * kfStep(SCREEN, ((t + dly) / 2.9) % 1);
          ctx.globalAlpha = a * power;
          ctx.drawImage(im, s.x * K, s.y * K, s.w * K, s.h * K);
        }
        for (const L of LAMPS[lv][id]) {
          let a: number;
          if (reduce) a = 0.85;
          else if (L.mode === 2) a = (t / 1.5 + L.ph) % 1 < 0.55 ? 1 : 0.1;
          else if (L.mode === 1) { const u = (t * 0.23 + L.ph) % 1; a = u < 0.03 ? 0.15 : u < 0.05 ? 0.8 : u < 0.075 ? 0.3 : 0.75 + 0.25 * Math.sin(t * L.sp + L.ph); }
          else a = 0.72 + 0.28 * Math.sin(t * L.sp + L.ph);
          if (L.tone === 2 && !reduce) a *= 0.78 + 0.22 * Math.sin(t * 8 + L.ph);
          ctx.globalAlpha = Math.min(1, a * power * 0.9);
          ctx.drawImage(sprites[L.tone === 1 ? 1 : L.tone === 2 ? 2 : 0], (L.x - L.r) * K, (L.y - L.r) * K, L.r * 2 * K, L.r * 2 * K);
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [fxRef, surgeRef]);

  return (
    <>
      <canvas ref={baseRef} className="bz-base" aria-hidden="true" />
      <canvas ref={glowRef} className="bz-lamps" width={GW} height={GH} aria-hidden="true" />
    </>
  );
}

/* ----------------------------- ОКОШКО ЗДАНИЯ ----------------------------- */
const lines = (s: string) => s.split(" · ");

function Panel({ id, active, flash, onEnter, onLeave }: { id: BizId; active: boolean; flash: boolean; onEnter: () => void; onLeave: () => void }) {
  const B = BIZ[id], lv = lvOf(id), max = lv >= BIZ_MAX_LEVEL;
  const cost = max ? 0 : BAL.UPG[lv], lack = Math.max(0, cost - meta.laundered);
  return (
    <article className={cn("bz-panel", active && "active", flash && "flash", lv === 0 && "closed", max && "max")} data-biz={id} onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <div className="bz-ph">
        <span className="bz-sign">{B.sign}</span>
        <h3>{B.name}</h3>
        <span className="bz-lv">{lv === 0 ? "ЗАКРЫТО" : max ? "МАКС · LV.3" : `LV.${lv}`}</span>
      </div>
      <div className="pips" aria-label={`Уровень ${lv} из ${BIZ_MAX_LEVEL}`}>{[0, 1, 2].map((i) => <i key={i} className={i < lv ? "on" : ""} />)}</div>
      <p className="bz-blurb">{B.blurb}</p>
      <div className="bz-eff">
        <small>СЕЙЧАС{lv === 0 ? " · БАЗА" : ""}</small>
        <ul>{lines(B.eff(lv)).map((t, i) => <li key={i}>{t}</li>)}</ul>
      </div>
      <div className="bz-eff nx">
        <small>{max ? "ПРОКАЧАНО" : `ДАЛЬШЕ → LV.${lv + 1}`}</small>
        <ul>{max ? <li>Максимальный уровень</li> : lines(B.eff(lv + 1)).map((t, i) => <li key={i}>{t}</li>)}</ul>
      </div>
      <div className="bz-buy">
        {max ? <Btn disabled>Максимум</Btn> : (
          <Btn variant="amber" disabled={lack > 0} onClick={() => bizBuy(id)}>{lv === 0 ? "Открыть" : "Улучшить"} · {DL}{cost}</Btn>
        )}
        {!max && lack > 0 && <div className="bz-need">не хватает {DL}{lack}</div>}
      </div>
    </article>
  );
}

/* ================================= ЭКРАН ================================= */
export function BizModal() {
  const G = useGame();
  const imgs = useStreetImages();
  const stageRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const [shown, setShown] = useState<Levels>(readLevels);
  const [fx, setFx] = useState<Partial<Record<BizId, Fx>>>({});
  const [hover, setHover] = useState<BizId | null>(null);
  const [pinned, setPinned] = useState<BizId | null>(null);
  const [flash, setFlash] = useState<BizId | null>(null);

  const shownRef = useRef(shown), fxRef = useRef(fx), seen = useRef<Levels>({ ...shown }), keyRef = useRef(0);
  shownRef.current = shown; fxRef.current = fx;
  const surge = useRef<Record<BizId, number> | null>(null);
  if (!surge.current) { const n = performance.now(); surge.current = { laundry: n, clinic: n, pawn: n, noodle: n }; }

  // размытый фон за сценой — крошечный canvas, растянутый CSS (дешевле, чем filter: blur)
  useEffect(() => {
    const c = backRef.current, im = imgs[3];
    if (!c || !im) return;
    // два шага уменьшения → плавное размытие без «квадратиков»
    const tiny = mkCanvas(32, 13);
    tiny.getContext("2d")!.drawImage(im, 0, 0, 32, 13);
    const cx = c.getContext("2d")!;
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = "high";
    cx.drawImage(tiny, 0, 0, c.width, c.height);
  }, [imgs]);

  // покупка → здание «глючит» и переключается на следующую картинку
  useEffect(() => {
    for (const id of BIZ_ORDER) {
      const cur = lvOf(id), prev = seen.current[id];
      if (cur === prev) continue;
      seen.current[id] = cur;
      const from = fxRef.current[id]?.to ?? shownRef.current[id];
      if (from === cur || !imgs.length || reducedMotion()) {
        setFx((f) => ({ ...f, [id]: undefined }));
        setShown((s) => ({ ...s, [id]: cur }));
        surge.current![id] = performance.now();
        continue;
      }
      setFx((f) => ({ ...f, [id]: { from, to: cur, key: ++keyRef.current } }));
      try { Snd.glitch(); } catch { /* звук необязателен */ }
    }
  });

  const finish = useCallback((id: BizId, key: number, to: number) => {
    if (fxRef.current[id]?.key !== key) return;
    surge.current![id] = performance.now() + 90;
    setShown((s) => ({ ...s, [id]: to }));
    // оверлей глитча держим ещё миг, пока склеивается новая сцена — без мигания старого кадра
    window.setTimeout(() => setFx((f) => (f[id]?.key === key ? { ...f, [id]: undefined } : f)), 90);
  }, []);

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 750);
    return () => window.clearTimeout(t);
  }, [flash]);

  const pick = (e: React.MouseEvent) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r || !r.width) return null;
    return hitTestBizPlot((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  const active = hover ?? pinned;
  const plot = active ? BIZ_PLOTS.find((p) => p.id === active)! : null;

  return (
    <div className="biz-screen" role="dialog" aria-label="Улучшить Свалку">
      <canvas ref={backRef} className="biz-backdrop" width={128} height={52} aria-hidden="true" />
      <header className="biz-head">
        <h2>УЛУЧШИТЬ СВАЛКУ</h2>
        <div className="biz-cash"><small>ОТМЫТО</small><b>{DL}{meta.laundered}</b></div>
        <span className="biz-hint">Наведи на здание или загляни в окошко под ним · улучшения действуют со следующего забега</span>
        <div className="biz-actions">
          {G.mode === "results"
            ? <><Btn variant="amber" onClick={enterHub}>В хаб</Btn><Btn onClick={startRun}>Новый забег</Btn></>
            : <Btn variant="amber" onClick={closeModal}>Закрыть</Btn>}
        </div>
      </header>

      <div className="biz-body">
        <div className="biz-wrap">
          <div
            ref={stageRef} className={cn("biz-stage", hover && "hot")} role="img" aria-label="Свалка: улица с четырьмя зданиями"
            onMouseMove={(e) => setHover(pick(e))} onMouseLeave={() => setHover(null)}
            onClick={(e) => {
              const id = pick(e);
              if (!id) return;
              setPinned(id); setFlash(id); Snd.click();
              document.querySelector(`[data-biz="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
            }}
          >
            <StreetScene shown={shown} shownRef={shownRef} fxRef={fxRef} surgeRef={surge} imgs={imgs} stageRef={stageRef} />
            {BIZ_ORDER.map((id) => fx[id] && <GlitchLayer key={id} id={id} fx={fx[id]!} imgs={imgs} stageRef={stageRef} onDone={finish} />)}
            <div className="bz-fx bz-vignette" />
            <div className="bz-fx bz-scan" />
            {plot && (
              <div className="bz-brackets" style={rectStyle(plot)} key={plot.id}>
                <i /><i /><i /><i />
                <span>{BIZ[plot.id].name} · {shown[plot.id] === 0 ? "закрыто" : `LV.${shown[plot.id]}`}</span>
              </div>
            )}
          </div>

          <div className="bz-wires" aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              {BIZ_ORDER.map((id, i) => {
                const ax = BIZ_WIRE_X[id] * 100, cx = (i * 2 + 1) * 12.5;
                return <path key={id} className={active === id ? "on" : ""} d={`M ${ax} 0 L ${ax} 28 L ${cx} 72 L ${cx} 100`} />;
              })}
            </svg>
            {BIZ_ORDER.map((id) => <i key={id} className={cn("bz-wire-dot", active === id && "on")} style={{ left: BIZ_WIRE_X[id] * 100 + "%" }} />)}
          </div>

          <div className="biz-panels">
            {BIZ_ORDER.map((id) => (
              <Panel key={id} id={id} active={active === id} flash={flash === id} onEnter={() => setHover(id)} onLeave={() => setHover(null)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
