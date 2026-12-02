import { useEffect, useRef, useState, type CSSProperties } from "react";
import "../hub.css";
import { DL } from "../game/consts";
import { CLASSES } from "../game/content";
import { G, meta, notify } from "../game/state";
import { Music, Snd } from "../game/audio";
import { beginRiot, openModal, resetProgress, startRun } from "../game/economy";
import { Btn, useGame } from "./common";
import { DOOR, HUB_CHARS, HULK_BULB, IH, IW, MH, MW, M_CHARS, M_DOOR, M_HULK_BULB, M_SCREENS, SCREENS, boxStyle, type CharId } from "./hubData";
import { HubFx, HubStatic, type FxSpec } from "./hubFx";

import hubBg from "../assets/hub/hub.jpg";
import hubEmpty from "../assets/hub/hub_empty.jpg";
import hubMobile from "../assets/hub/hub_mobile.jpg";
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

// Необязательная картинка вертикального хаба «без Резака» (пустой стул): положи
// src/assets/hub/hub_mobile_empty.jpg — и она подхватится сама. Без неё Резака закрывает силуэт.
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
    { p: 0.3, x: 300, y: 200, w: 140, h: 380 },
    { p: 0.3, x: 590, y: 200, w: 150, h: 380 },
    { p: 0.4, x: 0, y: 0, w: MW, h: MH * 0.8 },
  ],
  puff: [520, 690], ember: [16, 322],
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

/* ================================ ХАБ ================================ */
export function Hub() {
  const g = useGame();
  const portrait = usePortrait();
  const [hover, setHover] = useState<CharId | "door" | "chair" | null>(null);
  const [dossier, setDossier] = useState<CharId | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const cutterOpen = ((meta.biz?.clinic as number) | 0) >= (CLASSES.cutter.needClinic || 1);
  const riot = !!g.riot;
  const landBg = cutterOpen ? hubBg : hubEmpty; // пока Резак не открыта — на её месте пустой стул
  const portBg = cutterOpen ? hubMobile : hubMobileEmpty || hubMobile;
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
  const dCx = dChar ? (portrait
    ? (() => { const pts = M_CHARS.find((c) => c.id === dChar.id)!.poly; return (pts.reduce((a, q) => a + q[0], 0) / pts.length) / MW * 100; })()
    : (dChar.box.x + dChar.box.w / 2) / IW * 100) : 50;

  const charOn = (id: CharId) => (hover === id || dossier === id) && (id !== "cutter" || cutterOpen);

  return (
    <main className={"hub" + (riot ? " is-riot" : "") + (portrait ? " is-portrait" : "")} aria-label="Хаб — убежище банды">
      <div className="hub-inner">
        <div className="hub-backdrop" style={{ backgroundImage: `url(${bgSrc})` }} aria-hidden="true" />
        <div ref={stageRef} className={"hub-stage" + (portrait ? " portrait" : "")} onClick={() => setDossier(null)}>
          <img className="hub-bg" src={bgSrc} alt="Убежище Scavenger Kingdom" draggable={false} />

          {portrait ? (
            <>
              {/* Лампы на потолке: левая моргает, правая слегка гудит */}
              <div className="fx lamp-a-room" aria-hidden="true" style={{ background: "radial-gradient(ellipse 85% 42% at 48% 17%, rgba(0,0,0,0) 0%, rgba(2,3,6,.55) 100%)" }} />
              <div className="fx lamp-glow lamp-a-glow" style={at(365, 245, 380, 330)} />
              <div className="fx lamp-dim lamp-a-dim" style={at(365, 222, 120, 34)} />
              <div className="fx lamp-glow lamp-b-glow" style={at(652, 245, 340, 300)} />
              <div className="fx lamp-dim lamp-b-dim" style={at(652, 222, 110, 30)} />

              {/* Лампы на стене слева подёргиваются */}
              <div className="fx lamp-glow lamp-n-glow" style={at(36, 240, 150, 190)} />
              <div className="fx lamp-n-dim" style={at(34, 236, 20, 52)} />
              <div className="fx lamp-glow lamp-n-glow lamp-n-top" style={at(36, 330, 120, 100)} />
              <div className="fx lamp-glow lamp-n-flame" style={at(18, 322, 34, 34)} />

              {/* Экраны: свечение и помехи */}
              <div className="fx lamp-glow riot-glow" style={at(662, 295, 300, 240)} />
              <div className="fx lamp-glow screen-bloom" style={at(745, 330, 120, 230)} />
              <div className="fx lamp-glow screen-bloom" style={at(660, 420, 190, 100)} />
              <div className="fx lamp-glow screen-bloom" style={at(238, 330, 120, 190)} />
              <HubFx key="p" bg={bgSrc} cutter={cutterOpen} spec={PORT_SPEC} />

              {/* Лампочка на локте киберруки Громилы моргает */}
              <div className="fx elbow-dim" style={at(bulb[0], bulb[1], 15, 15)} />
              <div className="fx lamp-glow elbow-bulb" style={at(bulb[0], bulb[1], 36, 36)} />

              {/* Свет экранов на лицах Раннера и Резака */}
              <div className="fx face-light runner-light" style={at(338, 600, 66, 78)}><i /><i /><i /></div>
              <div className="fx eye-light" style={at(353, 599, 18, 18)} />
              {cutterOpen && <div className="fx face-light cutter-light" style={at(706, 640, 66, 78)}><i /><i /><i /></div>}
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
                <polygon className="m-lock" points={M_CHARS.find((c) => c.id === "cutter")!.poly.map((q) => q.join(",")).join(" ")} />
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
            <div className={"fx name-tag" + (hover === "chair" ? " on" : "")} style={{ left: px(portrait ? 610 : 1505), top: py(portrait ? 590 : 304) }}>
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

          {/* Досье */}
          {dChar && dDef && (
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
          )}
        </div>

        {/* Интерфейс поверх */}
        <div className="hub-chrome hub-tag"><b>// ХАБ</b><span>SCAVENGER KINGDOM</span></div>
        <div className="hub-chrome hub-cash"><small>ОТМЫТО</small><b>{DL}{meta.laundered}</b></div>
        <div className="hub-hint" style={{ visibility: dossier ? "hidden" : "visible" }}>
          {portrait ? "Тап по двери — начать · тап по бойцу — досье" : "Наведи на дверь, чтобы начать · клик по бойцу — досье"}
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
