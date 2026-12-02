import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import "../biz.css";
import { BAL, DL } from "../game/consts";
import { BIZ } from "../game/content";
import { meta } from "../game/state";
import { Snd } from "../game/audio";
import { bizBuy, closeModal, enterHub, startRun } from "../game/economy";
import { BIZ_MAX_LEVEL, BIZ_ORDER, BIZ_PLOTS, STREET_H, STREET_W, hitTestBizPlot, type BizId } from "../game/art/bizStreet";
import { BIZ_POP_AT, bizCamera, bizShape, camAt, placePopup, polyPath, type BizCam } from "../game/art/bizView";
import { Btn, useGame } from "./common";
import { cn } from "../utils/cn";
import { GlitchLayer, StreetScene, lines, lvOf, mkCanvas, reducedMotion, rectStyle, useBizScene } from "./bizScene";

/* ===================== ПК: ВСЯ СВАЛКА НА ВЕСЬ ЭКРАН =====================
   Улица занимает весь экран. Наводишь на здание — оно подсвечивается (остальное чуть темнеет) и появляется
   название; кликаешь — под зданием открывается компактное окошко с улучшением. Прокачал — здание меняется через глитч.

   Слои (снизу вверх): размытый фон-достройка (закрывает полосы сверху/снизу, если экран выше улицы) →
   «мир» (улица, свет, глитч, подсветка; ездит за мышью на пару десятков пикселей, пока окошко закрыто) →
   виньетка → шапка / панель зданий / окошко здания. */

const SHAPES = Object.fromEntries(BIZ_ORDER.map((id) => [id, bizShape(id)])) as Record<BizId, ReturnType<typeof bizShape>>;
/** Плашка с названием: у зданий, упирающихся в верх кадра, опускаем ниже — чтобы не уйти под шапку */
const tagDrop = (plotY: number) => (plotY < 50 ? 90 : 26);
const OUT = 600; // «внешний» прямоугольник затемнения выходит за кадр — края не светлеют

function useViewport() {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return vp;
}

/* Фон-достройка: кадр улицы, уменьшенный до крошечного холста; кромки растянуты вверх и вниз — получается
   мягкое продолжение неба и земли. Холст крошечный, растягивает его CSS — это дёшево и без «квадратиков». */
let midCv: HTMLCanvasElement | null = null;
function paintBackdrop(dst: HTMLCanvasElement, src: HTMLCanvasElement, cam: BizCam, vp: { w: number; h: number }) {
  // кадр → совсем крошечный холст (≈1 пиксель на 40 px картинки): растягивая его, получаем мягкие переходы цвета без вертикальных «полос»
  midCv ||= mkCanvas(48, 19);
  const mx = midCv.getContext("2d")!;
  mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = "high";
  mx.clearRect(0, 0, midCv.width, midCv.height);
  mx.drawImage(src, 0, 0, midCv.width, midCv.height);
  dst.width = 96; dst.height = Math.max(24, Math.round((96 * vp.h) / vp.w));
  const g = dst.getContext("2d")!, k = dst.width / vp.w;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.clearRect(0, 0, dst.width, dst.height);
  const x = ((vp.w - cam.w) / 2) * k, y = cam.maxY * k, w = cam.w * k, h = cam.h * k;
  if (y > 0) g.drawImage(midCv, 0, 0, midCv.width, 1.5, x, 0, w, y + 1); // небо продолжается вверх
  if (y + h < dst.height) g.drawImage(midCv, 0, midCv.height - 1.5, midCv.width, 1.5, x, y + h - 1, w, dst.height - (y + h) + 1); // земля — вниз
  g.drawImage(midCv, x, y, w, h);
}

/* ----------------------------- ОКОШКО ЗДАНИЯ ----------------------------- */
function BizPopup({ id, popRef, onClose }: { id: BizId; popRef: React.RefObject<HTMLElement | null>; onClose: () => void }) {
  const B = BIZ[id], lv = lvOf(id), max = lv >= BIZ_MAX_LEVEL;
  const cost = max ? 0 : BAL.UPG[lv], lack = Math.max(0, cost - meta.laundered);
  return (
    <article ref={popRef} className={cn("bz-panel active bzc-pop", lv === 0 && "closed", max && "max")} data-ui data-biz={id} role="dialog" aria-label={B.name}>
      <i className="bzc-caret" />
      <div className="bz-ph">
        <span className="bz-sign">{B.sign}</span>
        <h3>{B.name}</h3>
        <span className="bz-lv">{lv === 0 ? "ЗАКРЫТО" : max ? "МАКС · LV.3" : `LV.${lv}`}</span>
        <button className="bzc-x" onClick={onClose} aria-label="Закрыть окно" title="Закрыть (Esc)">×</button>
      </div>
      <div className="pips" aria-label={`Уровень ${lv} из ${BIZ_MAX_LEVEL}`}>{[0, 1, 2].map((i) => <i key={i} className={i < lv ? "on" : ""} />)}</div>
      <p className="bz-blurb">{B.blurb}</p>
      <div className="bzc-cols">
        <div className="bz-eff">
          <small>СЕЙЧАС{lv === 0 ? " · БАЗА" : ""}</small>
          <ul>{lines(B.eff(lv)).map((t, i) => <li key={i}>{t}</li>)}</ul>
        </div>
        <div className="bz-eff nx">
          <small>{max ? "ПРОКАЧАНО" : `ДАЛЬШЕ → LV.${lv + 1}`}</small>
          <ul>{max ? <li>Максимальный уровень</li> : lines(B.eff(lv + 1)).map((t, i) => <li key={i}>{t}</li>)}</ul>
        </div>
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
export function BizCity() {
  const G = useGame();
  const { imgs, stageRef, shown, shownRef, fx, fxRef, surge, finish } = useBizScene();
  const vp = useViewport();
  const cam = useMemo(() => bizCamera(vp.w, vp.h), [vp.w, vp.h]);
  const [hover, setHover] = useState<BizId | null>(null);
  const [pinned, setPinned] = useState<BizId | null>(null);

  const worldRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const popRef = useRef<HTMLElement>(null);
  const srcRef = useRef<HTMLCanvasElement | null>(null);

  // актуальные значения для rAF-цикла и обработчиков
  const camGeo = useRef(cam); camGeo.current = cam;
  const vpRef = useRef(vp); vpRef.current = vp;
  const pinnedRef = useRef(pinned); pinnedRef.current = pinned;
  const hoverRef = useRef(hover); hoverRef.current = hover;
  const reduce = useRef(reducedMotion());

  /* ---------- камера: улица чуть ездит за мышью; пока открыто окошко — стоит ---------- */
  const camRef = useRef({ x: 0, y: 0, tx: 0, ty: 0, u: 0.5, v: 0.5 });
  const mouse = useRef<{ x: number; y: number; ui: boolean } | null>(null);
  const applyCam = useCallback(() => {
    const c = camRef.current, el = worldRef.current;
    if (el) el.style.transform = `translate3d(${Math.round(c.x)}px, ${Math.round(c.y)}px, 0)`;
  }, []);
  const pickAt = useCallback((x: number, y: number): BizId | null => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r || !r.width) return null;
    const u = (x - r.left) / r.width, v = (y - r.top) / r.height;
    return u < 0 || u > 1 || v < 0 || v > 1 ? null : hitTestBizPlot(u, v);
  }, [stageRef]);

  useLayoutEffect(() => { // новый размер окна — камера на место (по текущему положению мыши)
    const c = camRef.current, t = camAt(cam, c.u, c.v);
    c.x = c.tx = t.x; c.y = c.ty = t.y;
    applyCam();
  }, [cam, applyCam]);

  useEffect(() => {
    let raf = 0, prev = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      const c = camRef.current;
      if (pinnedRef.current) return;
      const dx = c.tx - c.x, dy = c.ty - c.y;
      if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return;
      const k = 1 - Math.pow(0.0008, dt); // плавное догоняние, не зависящее от частоты кадров
      c.x += dx * k; c.y += dy * k; applyCam();
      // улица сдвинулась под неподвижным курсором — обновим, какое здание под ним
      const m = mouse.current;
      if (m && !m.ui) { const id = pickAt(m.x, m.y); if (id !== hoverRef.current) setHover(id); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [applyCam, pickAt]);

  /* ---------- фон-достройка ---------- */
  const paint = useCallback(() => {
    if (backRef.current && srcRef.current) paintBackdrop(backRef.current, srcRef.current, camGeo.current, vpRef.current);
  }, []);
  const onComposed = useCallback((cv: HTMLCanvasElement) => { srcRef.current = cv; paint(); }, [paint]);
  useEffect(() => { paint(); }, [cam, vp, paint]);

  /* ---------- окошко: открыть / закрыть ---------- */
  const open = useCallback((id: BizId) => { setPinned(id); Snd.click(); }, []);
  const close = useCallback(() => setPinned(null), []);

  useEffect(() => { // Esc: сначала закрывает окошко здания, и только потом весь экран
    const on = (e: KeyboardEvent) => {
      if (e.code !== "Escape" || !pinnedRef.current) return;
      e.stopPropagation(); e.preventDefault(); setPinned(null);
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);

  // окошко стоит под зданием, но всегда целиком в экране (позиция считается до отрисовки — без прыжков)
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!el || !pinned) return;
    const c = camRef.current, [ax, ay] = BIZ_POP_AT[pinned];
    const anchor = { x: Math.round(c.x) + ax * cam.s, y: Math.round(c.y) + ay * cam.s };
    const p = placePopup(anchor, { w: el.offsetWidth, h: el.offsetHeight }, vp, { top: 64, bottom: 74, side: 14, gap: 12 });
    el.style.left = p.left + "px"; el.style.top = p.top + "px";
    el.style.setProperty("--caret", p.caret + "px");
    el.dataset.caret = p.top >= anchor.y ? "1" : "0";
  });

  /* ---------- мышь ---------- */
  const onMove = (e: React.MouseEvent) => {
    const ui = (e.target as Element).closest?.("[data-ui]") ?? null;
    mouse.current = { x: e.clientX, y: e.clientY, ui: !!ui };
    if (!reduce.current) {
      const c = camRef.current;
      c.u = e.clientX / vp.w; c.v = e.clientY / vp.h;
      const t = camAt(cam, c.u, c.v); c.tx = t.x; c.ty = t.y;
    }
    // над шапкой / окошком здания / панелью зданий подсветку задаёт сам элемент (data-hover)
    setHover(ui ? ((ui.getAttribute("data-hover") as BizId | null) || null) : pickAt(e.clientX, e.clientY));
  };
  const onClick = (e: React.MouseEvent) => {
    if ((e.target as Element).closest?.("[data-ui]")) return;
    const id = pickAt(e.clientX, e.clientY);
    if (id) open(id); else if (pinned) close();
  };

  /* ---------- подсветка ---------- */
  const lit = [hover, pinned].filter((v, i, a): v is BizId => !!v && a.indexOf(v) === i);
  const litRef = useRef<BizId[]>([]);
  if (lit.length) litRef.current = lit; // при затухании держим последнюю форму — без «моргания»
  const hole = litRef.current.map((id) => polyPath(SHAPES[id])).join("");
  const plot = hover ? BIZ_PLOTS.find((p) => p.id === hover)! : null;

  return (
    <div className={cn("biz-screen bzc", hover && "hot")} role="dialog" aria-label="Улучшить Свалку" onMouseMove={onMove} onMouseLeave={() => { mouse.current = null; setHover(null); }} onClick={onClick}>
      <canvas ref={backRef} className="bzc-back" width={96} height={54} aria-hidden="true" />

      <div ref={worldRef} className="bzc-world" style={{ width: cam.w, height: cam.h }}>
        <div ref={stageRef} className="biz-stage bzc-stage" role="img" aria-label="Свалка: улица с четырьмя зданиями">
          <StreetScene shown={shown} shownRef={shownRef} fxRef={fxRef} surgeRef={surge} imgs={imgs} stageRef={stageRef} onComposed={onComposed} />
          {BIZ_ORDER.map((id) => fx[id] && <GlitchLayer key={id} id={id} fx={fx[id]!} imgs={imgs} stageRef={stageRef} onDone={finish} />)}
          <div className="bz-fx bz-scan" />
          {/* подсветка: всё, кроме выбранного здания, чуть темнеет; контур здания — янтарный */}
          <svg className={cn("bzc-spot", lit.length > 0 && "on")} viewBox={`0 0 ${STREET_W} ${STREET_H}`} preserveAspectRatio="none" aria-hidden="true">
            <path className="bzc-dim" fillRule="evenodd" d={`M${-OUT} ${-OUT}H${STREET_W + OUT}V${STREET_H + OUT}H${-OUT}Z${hole}`} />
            {litRef.current.map((id) => <path key={id} className={cn("bzc-edge", id === hover ? "hot" : "pin")} d={polyPath(SHAPES[id])} />)}
          </svg>
          {plot && (
            <div className="bz-brackets" style={rectStyle(plot)} key={plot.id}>
              <i /><i /><i /><i />
              <span style={{ top: `${(tagDrop(plot.y) / plot.h) * 100}%` }}><b>{BIZ[plot.id].name}</b><em>{shown[plot.id] === 0 ? "ЗАКРЫТО" : shown[plot.id] >= BIZ_MAX_LEVEL ? "МАКС · LV.3" : `LV.${shown[plot.id]}`}</em></span>
            </div>
          )}
        </div>
      </div>

      <div className="bzc-vig" aria-hidden="true" />

      <header className="bzc-head" data-ui>
        <h2>УЛУЧШИТЬ СВАЛКУ</h2>
        <div className="biz-cash"><small>ОТМЫТО</small><b>{DL}{meta.laundered}</b></div>
        <span className="bzc-hint">{pinned ? "Esc или клик мимо — закрыть окно" : "Наведи на здание, клик — окно улучшения · улучшения действуют со следующего забега"}</span>
        <div className="biz-actions">
          {G.mode === "results"
            ? <><Btn variant="amber" onClick={enterHub}>В хаб</Btn><Btn onClick={startRun}>Новый забег</Btn></>
            : <Btn variant="amber" onClick={closeModal}>Закрыть</Btn>}
        </div>
      </header>

      <nav className="bzc-dock" data-ui aria-label="Здания свалки">
        {BIZ_ORDER.map((id) => {
          const lv = lvOf(id);
          return (
            <button key={id} data-ui data-hover={id} className={cn("bzc-dock-btn", pinned === id && "on", hover === id && "hot")} aria-pressed={pinned === id}
              onClick={() => (pinned === id ? close() : open(id))}>
              <span className="bz-sign">{BIZ[id].sign}</span>
              <span className="bzc-dock-name">{BIZ[id].name}</span>
              <span className="pips" aria-label={`Уровень ${lv} из ${BIZ_MAX_LEVEL}`}>{[0, 1, 2].map((i) => <i key={i} className={i < lv ? "on" : ""} />)}</span>
            </button>
          );
        })}
      </nav>

      {pinned && <BizPopup key={pinned} id={pinned} popRef={popRef} onClose={close} />}
    </div>
  );
}
