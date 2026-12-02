import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import "../hub.css";
import { DL } from "../game/consts";
import { CLASSES } from "../game/content";
import { G, meta, notify } from "../game/state";
import { Music, Snd } from "../game/audio";
import { beginRiot, openModal, resetProgress, startRun } from "../game/economy";
import { Btn, useGame } from "./common";
import { DOOR, HUB_CHARS, HULK_BULB, IH, IW, MH, MW, M_CHAIR_TAG, M_CHARS, M_DOOR, M_HULK_BULB, M_SCREENS, SCREENS, boxStyle, type CharId } from "./hubData";
import { HubFx, HubStatic, type FxSpec } from "./hubFx";

import hubBg from "../assets/hub/hub.jpg";
import hubEmpty from "../assets/hub/hub_empty.jpg";
import hubVert from "../assets/hub/vert.png"; // вертикальный хаб для телефона (768×1360)
import riotWord from "../assets/hub/riot.png";
import mRat from "../assets/hub/m_rat.png";
import mHulk from "../assets/hub/m_hulk.png";
import mRunner from "../assets/hub/m_runner.png";
import mCutter from "../assets/hub/m_cutter.png";
import gRat from "../assets/hub/g_rat.png";
import gHulk from "../assets/hub/g_hulk.png";
import gRunner from "../assets/hub/g_runner.png";
import gCutter from "../assets/hub/g_cutter.png";
import portraitRat from "../assets/images/portrait_rat_1795772298965.jpg";
import portraitHulk from "../assets/images/portrait_hulk_1795772297781.jpg";
import portraitRunner from "../assets/images/portrait_runner_1795772299291.jpg";
import portraitCutter from "../assets/images/portrait_cutter_1795772300358.jpg";

// Необязательная картинка вертикального хаба «без Резака» (пустое кресло): положи
// src/assets/hub/hub_mobile_empty.jpg (той же раскладки, что vert.png) — и она подхватится сама.
// Без неё, пока Резак не открыта, её фигуру закрывает тёмный силуэт.
const mobileEmptyMods = import.meta.glob("../assets/hub/hub_mobile_empty.{jpg,jpeg,png,webp}", { eager: true, import: "default" }) as Record<string, string>;
const hubMobileEmpty: string | undefined = Object.values(mobileEmptyMods)[0];

const BODY_MASK: Record<CharId, string> = { rat: mRat, hulk: mHulk, runner: mRunner, cutter: mCutter };
const GLOW_MASK: Record<CharId, string> = { rat: gRat, hulk: gHulk, runner: gRunner, cutter: gCutter };
const PORTRAIT: Record<CharId, string> = { rat: portraitRat, hulk: portraitHulk, runner: portraitRunner, cutter: portraitCutter };
const FILE_NO: Record<CharId, string> = { rat: "01", hulk: "02", runner: "03", cutter: "04" };

const maskStyle = (url: string): CSSProperties => ({
  maskImage: `url(${url})`, WebkitMaskImage: `url(${url})`,
});

/* Геометрия двух раскладок: горизонтальная (ПК) и вертикальная (телефон) */
const LAND_SPEC: FxSpec = {
  w: IW, h: IH, screens: SCREENS,
  masks: HUB_CHARS.map((c) => ({ box: c.box, url: BODY_MASK[c.id], cutter: c.id === "cutter" })),
  motes: [
    { p: 0.35, x: 700, y: 60, w: 420, h: 380 },
    { p: 0.3, x: 1300, y: 60, w: 360, h: 380 },
    { p: 0.35, x: 0, y: 0, w: IW, h: IH * 0.8 },
  ],
  puff: [1318, 388], ember: [64, 182],
};
const PORT_SPEC: FxSpec = {
  w: MW, h: MH, screens: M_SCREENS, masks: [],
  motes: [
    // пыль в конусах света двух потолочных ламп (лампы на vert.png: ≈377,255 и ≈652,246)
    { p: 0.35, x: 250, y: 200, w: 255, h: 380 },
    { p: 0.3, x: 537, y: 190, w: 231, h: 380 },
    { p: 0.35, x: 0, y: 0, w: MW, h: MH * 0.8 },
  ],
  // дым — у сапог Резака (только когда она открыта), искры — над свечой на левой стене
  puff: [550, 692], ember: [19, 300],
};

/* Вертикальная ориентация экрана → мобильная раскладка */
function usePortrait() {
  const q = "(orientation: portrait)";
  const [p, setP] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setP(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return p;
}

/* Вертикальная картинка занимает экран целиком (cover). Если экран у́же кадра — а современные телефоны
   вытянутее 9:16 — лишнее по бокам можно досмотреть свайпом. Сдвиг хранится в CSS-переменной --pan сцены. */
function usePan(active: boolean, innerRef: RefObject<HTMLDivElement | null>, stageRef: RefObject<HTMLDivElement | null>, onDrag: () => void) {
  const s = useRef({ pan: 0, max: 0, down: false, moved: false, startX: 0, startPan: 0 });
  const [pannable, setPannable] = useState(false);
  const dragCb = useRef(onDrag);
  dragCb.current = onDrag;

  useEffect(() => {
    if (!active) return;
    const measure = () => {
      const inner = innerRef.current, stage = stageRef.current;
      if (!inner || !stage) return;
      const st = s.current;
      st.max = Math.max(0, (stage.offsetWidth - inner.clientWidth) / 2);
      st.pan = Math.max(-st.max, Math.min(st.max, st.pan));
      stage.style.setProperty("--pan", st.pan + "px");
      setPannable(st.max > 4);
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro && innerRef.current) ro.observe(innerRef.current);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const handlers = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const st = s.current;
      st.down = true; st.moved = false; st.startX = e.clientX; st.startPan = st.pan;
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const st = s.current;
      if (!st.down || st.max <= 0) return;
      const dx = e.clientX - st.startX;
      if (!st.moved) {
        if (Math.abs(dx) < 8) return;
        st.moved = true; dragCb.current();
      }
      st.pan = Math.max(-st.max, Math.min(st.max, st.startPan + dx));
      stageRef.current?.style.setProperty("--pan", st.pan + "px");
    },
    onPointerUp: () => { s.current.down = false; },
    onPointerCancel: () => { s.current.down = false; },
    // после перетаскивания «клик» по бойцу/двери не засчитываем
    onClickCapture: (e: ReactMouseEvent) => {
      if (s.current.moved) { s.current.moved = false; e.stopPropagation(); e.preventDefault(); }
    },
  };
  return { pannable, handlers };
}

/* ================================ ХАБ ================================ */
export function Hub() {
  const g = useGame();
  const portrait = usePortrait();
  const [hover, setHover] = useState<CharId | "door" | "chair" | null>(null);
  const [dossier, setDossier] = useState<CharId | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const { pannable, handlers: panHandlers } = usePan(portrait, innerRef, stageRef, () => setHover(null));

  const cutterOpen = ((meta.biz?.clinic as number) | 0) >= (CLASSES.cutter.needClinic || 1);
  const riot = !!g.riot;
  const landBg = cutterOpen ? hubBg : hubEmpty; // пока Резак не открыта — на её месте пустой стул
  const portBg = cutterOpen ? hubVert : hubMobileEmpty || hubVert;
  const bgSrc = portrait ? portBg : landBg;
  const lockedSilhouette = portrait && !cutterOpen && !hubMobileEmpty; // нет отдельной картинки с пустым стулом
  const W = portrait ? MW : IW, H = portrait ? MH : IH;
  const door = portrait ? M_DOOR : DOOR;
  const bulb = portrait ? M_HULK_BULB : HULK_BULB;

  /* единицы картинки → проценты и позиции эффектов */
  const px = (x: number) => (x / W) * 100 + "%";
  const py = (y: number) => (y / H) * 100 + "%";
  const at = (cx: number, cy: number, w: number, h: number): CSSProperties => ({ left: px(cx), top: py(cy), width: (w / W) * 100 + "%", height: (h / H) * 100 + "%" });

  // у хаба своя музыка; при выходе возвращается основная тема
  useEffect(() => {
    Music.setScene("hub");
    return () => Music.setScene("main");
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.code === "Escape") setDossier(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!confirmReset) return;
    const id = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(id);
  }, [confirmReset]);

  const openDossier = (id: CharId) => {
    if (id === "cutter" && !cutterOpen) return;
    Snd.click();
    setDossier((cur) => (cur === id ? null : id));
  };
  const enterDoor = () => {
    if (riot) return;
    setDossier(null); setHover(null);
    Snd.init(); Snd.resume();
    beginRiot();
  };

  const hoverChar = (id: CharId) => (id === "cutter" && !cutterOpen ? "chair" : id);
  const dChar = dossier ? HUB_CHARS.find((c) => c.id === dossier)! : null;
  const dDef = dChar ? CLASSES[dChar.cls] : null;
  // на ПК досье «растёт» из-под бойца; на телефоне это нижняя шторка по центру экрана
  const dCx = dChar && !portrait ? (dChar.box.x + dChar.box.w / 2) / IW * 100 : 50;

  const charOn = (id: CharId) => (hover === id || dossier === id) && (id !== "cutter" || cutterOpen);

  const dossierEl = dChar && dDef && (
    <aside className="dossier" style={{ ["--cx" as any]: dCx + "%" }} onClick={(e) => e.stopPropagation()} aria-label={`Досье: ${dDef.name}`}>
      <button className="d-x" aria-label="Закрыть досье" onClick={() => setDossier(null)}>×</button>
      <div className="d-photo"><img src={PORTRAIT[dChar.id]} alt={`Портрет: ${dDef.name}`} /></div>
      <div>
        <div className="d-no">ДОСЬЕ №{FILE_NO[dChar.id]} // SCAVENGER KINGDOM</div>
        <h3>{dDef.name}</h3>
        <span className="d-tag">{dDef.tag}</span>
        <p>{dDef.desc}</p>
        <p className="lore">«{dDef.lore}»</p>
        <div className="d-stats">HP {dDef.hp} · УРН {dDef.dmg} · СКР {dDef.spd} · БРН {Math.round(dDef.armor * 100)}% · {dDef.cost} REP</div>
      </div>
    </aside>
  );

  return (
    <main className={"hub" + (riot ? " is-riot" : "") + (portrait ? " is-portrait" : "")} aria-label="Хаб — убежище банды">
      <div ref={innerRef} className="hub-inner">
        <div className="hub-backdrop" style={{ backgroundImage: `url(${bgSrc})` }} aria-hidden="true" />
        <div
          ref={stageRef} className={"hub-stage" + (portrait ? " vert" : "")} onClick={() => setDossier(null)}
          {...(portrait ? panHandlers : {})}
        >
          <img className="hub-bg" src={bgSrc} alt="Убежище Scavenger Kingdom" draggable={false} />

          {portrait ? (
            <>
              {/* Лампы на потолке: левая (≈377,255) моргает, правая (≈652,246) слегка гудит */}
              <div className="fx lamp-a-room" aria-hidden="true" style={{ background: "radial-gradient(ellipse 80% 40% at 49% 19%, rgba(0,0,0,0) 0%, rgba(2,3,6,.55) 100%)" }} />
              <div className="fx lamp-glow lamp-a-glow" style={at(377, 268, 440, 300)} />
              <div className="fx lamp-dim lamp-a-dim" style={at(377, 255, 126, 28)} />
              <div className="fx lamp-glow lamp-b-glow" style={at(652, 262, 400, 270)} />
              <div className="fx lamp-dim lamp-b-dim" style={at(652, 246, 112, 26)} />

              {/* Свечи и светильник на стене слева подёргиваются (как лампа возле Крысы на ПК) */}
              <div className="fx lamp-glow lamp-n-glow" style={at(22, 318, 100, 110)} />
              <div className="fx lamp-n-dim" style={at(18.5, 317, 14, 40)} />
              <div className="fx lamp-glow lamp-n-glow lamp-n-top" style={at(36, 242, 130, 90)} />
              <div className="fx lamp-n-dim lamp-n-top" style={at(36, 233, 30, 12)} />
              <div className="fx lamp-glow lamp-n-flame" style={at(19, 304, 22, 22)} />
              <div className="fx lamp-glow lamp-n-flame" style={at(28, 328, 16, 16)} />

              {/* Экраны: свечение и помехи */}
              <div className="fx lamp-glow riot-glow" style={at(660, 325, 200, 260)} />
              <div className="fx lamp-glow screen-bloom" style={at(745, 372, 120, 280)} />
              <div className="fx lamp-glow screen-bloom" style={at(660, 444, 160, 100)} />
              <div className="fx lamp-glow screen-bloom" style={at(241, 366, 100, 160)} />
              <div className="fx lamp-glow screen-bloom" style={at(321, 373, 90, 120)} />
              <HubFx key="p" bg={bgSrc} cutter={cutterOpen} spec={PORT_SPEC} />

              {/* Лампочка на локте киберруки Громилы моргает */}
              <div className="fx elbow-dim" style={at(bulb[0], bulb[1], 12, 12)} />
              <div className="fx lamp-glow elbow-bulb" style={at(bulb[0], bulb[1], 28, 28)} />

              {/* Свет экранов на лицах Раннера и Резака */}
              <div className="fx face-light runner-light" style={at(331, 600, 50, 58)}><i /><i /><i /></div>
              <div className="fx eye-light" style={at(346, 601, 14, 14)} />
              {cutterOpen && <div className="fx face-light cutter-light" style={at(686, 650, 52, 60)}><i /><i /><i /></div>}
            </>
          ) : (
            <>
              {/* Лампы на потолке: левая моргает, правая слегка гудит */}
              <div className="fx lamp-a-room" aria-hidden="true" />
              <div className="fx lamp-glow lamp-a-glow" style={at(928, 150, 760, 480)} />
              <div className="fx lamp-dim lamp-a-dim" style={at(928, 111, 200, 38)} />
              <div className="fx lamp-glow lamp-b-glow" style={at(1472, 100, 640, 420)} />
              <div className="fx lamp-dim lamp-b-dim" style={at(1474, 72, 180, 32)} />

              {/* Лампочка возле Крысы подёргивается */}
              <div className="fx lamp-glow lamp-n-glow" style={at(52, 163, 230, 230)} />
              <div className="fx lamp-n-dim" style={at(50, 163, 24, 62)} />
              <div className="fx lamp-glow lamp-n-glow lamp-n-top" style={at(80, 52, 200, 120)} />
              <div className="fx lamp-n-dim lamp-n-top" style={at(80, 46, 52, 18)} />
              <div className="fx lamp-glow lamp-n-flame" style={at(66, 184, 40, 40)} />

              {/* Экраны: свечение и помехи */}
              <div className="fx lamp-glow riot-glow" style={at(1492, 180, 420, 300)} />
              <div className="fx lamp-glow screen-bloom" style={at(1400, 345, 220, 120)} />
              <div className="fx lamp-glow screen-bloom" style={at(1736, 270, 240, 220)} />
              <div className="fx lamp-glow screen-bloom" style={at(664, 246, 130, 150)} />
              <HubFx key="l" bg={bgSrc} cutter={cutterOpen} spec={LAND_SPEC} />

              {/* Лампочка на локте киберруки Громилы моргает */}
              <div className="fx elbow-dim" style={at(bulb[0], bulb[1], 13, 13)} />
              <div className="fx lamp-glow elbow-bulb" style={at(bulb[0], bulb[1], 30, 30)} />

              {/* Свет экранов на лицах Раннера и Резака */}
              <div className="fx face-light runner-light" style={at(871, 323, 46, 54)}><i /><i /><i /></div>
              <div className="fx eye-light" style={at(886, 326, 13, 13)} />
              {cutterOpen && <div className="fx face-light cutter-light" style={at(1512, 361, 48, 58)}><i /><i /><i /></div>}
            </>
          )}

          {/* Подсветка при наведении / выборе */}
          {portrait ? (
            <svg className="fx m-hl-svg" viewBox={`0 0 ${MW} ${MH}`} preserveAspectRatio="none" aria-hidden="true">
              {lockedSilhouette && (
                <polygon className="m-lock" points={(() => { const c = M_CHARS.find((m) => m.id === "cutter")!; return (c.lock ?? c.poly).map((q) => q.join(",")).join(" "); })()} />
              )}
              {M_CHARS.map((c) => (
                <polygon key={c.id} className={"m-hl" + (charOn(c.id) ? " on" : "")} points={c.poly.map((q) => q.join(",")).join(" ")} />
              ))}
            </svg>
          ) : (
            HUB_CHARS.map((c) => {
              const on = charOn(c.id);
              return (
                <div key={c.id} className="fx hl-wrap">
                  <div className={"hl hl-glow" + (on ? " on" : "")} style={{ ...boxStyle(c.box), ...maskStyle(GLOW_MASK[c.id]) }} />
                  <div className={"hl hl-body" + (on ? " on" : "")} style={{ ...boxStyle(c.box), ...maskStyle(BODY_MASK[c.id]) }} />
                </div>
              );
            })
          )}
          {(portrait ? M_CHARS : HUB_CHARS).map((c) => (
            <div key={c.id} className={"fx name-tag" + (hover === c.id && (c.id !== "cutter" || cutterOpen) ? " on" : "")} style={{ left: px(c.tag[0]), top: py(c.tag[1]) }}>
              {CLASSES[c.cls].name}<small>{CLASSES[c.cls].tag}</small>
            </div>
          ))}

          {!cutterOpen && (
            <div className={"fx name-tag" + (hover === "chair" ? " on" : "")} style={{ left: px(portrait ? M_CHAIR_TAG[0] : 1505), top: py(portrait ? M_CHAIR_TAG[1] : 304) }}>
              Свободное место<small>откроется с клиникой рипера</small>
            </div>
          )}

          {/* Дверь: НАЧАТЬ ВОССТАНИЕ */}
          <div className={"fx door-hl" + (hover === "door" ? " on" : "")} style={boxStyle(door, W, H)} />
          <div className={"fx door-label" + (hover === "door" ? " on" : "")} style={{ left: px(door.x + door.w / 2), top: py(door.y + door.h * 0.5) }}>
            Начать восстание<small>SECTOR WEST-1</small>
          </div>

          {/* Общий слой: лёгкий шум + редкие помехи, виньетка, развёртка, зерно */}
          <HubStatic key={portrait ? "sp" : "sl"} stageRef={stageRef} w={W} h={H} res={portrait ? 300 : 520} />
          <div className="fx fx-flicker" />
          <div className="fx fx-vignette" />
          <div className="fx fx-scan" />
          <div className="fx fx-roll" />
          <div className="fx fx-grain" />

          {/* Области наведения */}
          <svg className="hub-hit" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            <rect
              className="hot" x={door.x} y={door.y} width={door.w} height={door.h}
              role="button" tabIndex={0} aria-label="Начать восстание"
              onPointerEnter={() => setHover("door")} onPointerLeave={() => setHover((h) => (h === "door" ? null : h))}
              onFocus={() => setHover("door")} onBlur={() => setHover(null)}
              onClick={(e) => { e.stopPropagation(); enterDoor(); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); enterDoor(); } }}
            />
            {(portrait ? M_CHARS : HUB_CHARS).map((c) => {
              const open = c.id !== "cutter" || cutterOpen;
              return (
                <polygon
                  key={c.id} className={open ? "hot" : "cold"} points={c.poly.map((q) => q.join(",")).join(" ")}
                  role={open ? "button" : undefined} tabIndex={open ? 0 : undefined} aria-label={open ? `Досье: ${CLASSES[c.cls].name}` : undefined}
                  onPointerEnter={() => setHover(hoverChar(c.id))}
                  onPointerLeave={() => setHover((h) => (h === c.id || h === "chair" ? null : h))}
                  onFocus={() => open && setHover(c.id)} onBlur={() => setHover(null)}
                  onClick={(e) => { e.stopPropagation(); openDossier(c.id); }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDossier(c.id); } }}
                />
              );
            })}
          </svg>

          {/* Досье (ПК): растёт из-под бойца внутри сцены */}
          {!portrait && dossierEl}
        </div>

        {/* Досье (телефон): сцена шире экрана, поэтому шторка живёт вне её, у нижнего края экрана */}
        {portrait && dossierEl}

        {/* Интерфейс поверх */}
        <div className="hub-chrome hub-tag"><b>// ХАБ</b><span>SCAVENGER KINGDOM</span></div>
        <div className="hub-chrome hub-cash"><small>ОТМЫТО</small><b>{DL}{meta.laundered}</b></div>
        <div className="hub-hint" style={{ visibility: dossier ? "hidden" : "visible" }}>
          {portrait
            ? "Тап по двери — начать · тап по бойцу — досье" + (pannable ? " · свайп — осмотреться" : "")
            : "Наведи на дверь, чтобы начать · клик по бойцу — досье"}
        </div>
        <div className="hub-bottom">
          <Btn onClick={() => openModal("biz")}>Улучшить Свалку</Btn>
        </div>
        <div className="hub-corner l"><Btn small variant="ghost" onClick={() => openModal("help")}>Как играть</Btn></div>
        <div className="hub-corner r">
          <Btn small variant="ghost" onClick={() => { if (confirmReset) { setConfirmReset(false); resetProgress(); } else setConfirmReset(true); }}>
            {confirmReset ? "Точно сбросить?" : "Сбросить прогресс"}
          </Btn>
        </div>
      </div>
    </main>
  );
}

/* ============ Экран гаснет → красный RIOT → начало забега ============ */
export function RiotOverlay() {
  const [phase, setPhase] = useState<"pre" | "black" | "on" | "out">("pre");
  useEffect(() => {
    Snd.zap();
    const ids = [
      window.setTimeout(() => setPhase("black"), 620),
      window.setTimeout(() => { setPhase("on"); Snd.boom(); }, 1000),
      window.setTimeout(() => { startRun(); setPhase("out"); }, 4200),
      window.setTimeout(() => { G.riot = false; notify(); }, 5300),
    ];
    return () => ids.forEach(window.clearTimeout);
  }, []);
  return (
    <div className={"riot-overlay " + (phase === "pre" ? "pre" : phase === "on" ? "on" : phase === "out" ? "on out" : "")} role="status" aria-label="RIOT">
      <div className="riot-haze" />
      <img className="riot-word" src={riotWord} alt="RIOT" draggable={false} />
      <div className="riot-scan" />
    </div>
  );
}
