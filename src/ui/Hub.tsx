import { useEffect, useRef, useState, type CSSProperties } from "react";
import "../hub.css";
import { DL } from "../game/consts";
import { CLASSES } from "../game/content";
import { G, meta, notify } from "../game/state";
import { Music, Snd } from "../game/audio";
import { beginRiot, openModal, resetProgress, startRun } from "../game/economy";
import { Btn, useGame } from "./common";
import { DOOR, HUB_CHARS, HULK_ARM, HULK_ELBOW, HULK_PLATE, IH, IW, SCREENS, boxStyle, pctX, pctY, poly, type CharId } from "./hubData";

import hubBg from "../assets/hub/hub.jpg";
import hubEmpty from "../assets/hub/hub_empty.jpg";
import riotWord from "../assets/hub/riot.png";
import plateHulk from "../assets/hub/plate_hulk.png";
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

const BODY_MASK: Record<CharId, string> = { rat: mRat, hulk: mHulk, runner: mRunner, cutter: mCutter };
const GLOW_MASK: Record<CharId, string> = { rat: gRat, hulk: gHulk, runner: gRunner, cutter: gCutter };
const PORTRAIT: Record<CharId, string> = { rat: portraitRat, hulk: portraitHulk, runner: portraitRunner, cutter: portraitCutter };
const FILE_NO: Record<CharId, string> = { rat: "01", hulk: "02", runner: "03", cutter: "04" };

/* Элемент, центрированный в точке картинки */
const at = (cx: number, cy: number, w: number, h: number): CSSProperties => ({
  left: pctX(cx), top: pctY(cy), width: (w / IW) * 100 + "%", height: (h / IH) * 100 + "%",
});
const maskStyle = (url: string): CSSProperties => ({
  maskImage: `url(${url})`, WebkitMaskImage: `url(${url})`,
});

/* ===================== Canvas-эффекты: помехи на экранах, глитч, пыль и дым ===================== */
const S = 0.5;
const CW = Math.round(IW * S);
const CH = Math.round(IH * S);

function HubFx({ bg, cutter }: { bg: string; cutter: boolean }) {
  const noiseRef = useRef<HTMLCanvasElement>(null);
  const glitchRef = useRef<HTMLCanvasElement>(null);
  const dustRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const cfg = useRef({ cutter });
  cfg.current.cutter = cutter;
  useEffect(() => { if (imgRef.current) imgRef.current.src = bg; }, [bg]);

  useEffect(() => {
    const nc = noiseRef.current, gc = glitchRef.current, dc = dustRef.current;
    if (!nc || !gc || !dc) return;
    const n = nc.getContext("2d")!, g = gc.getContext("2d")!, d = dc.getContext("2d")!;
    const img = new Image();
    img.src = bg;
    imgRef.current = img;

    // Силуэты бойцов: помехи и глитч рисуются «на фоне», за спинами персонажей.
    const mkCut = (ids: CharId[]) => {
      const cv = document.createElement("canvas"); cv.width = CW; cv.height = CH;
      const cx = cv.getContext("2d")!;
      for (const id of ids) {
        const c = HUB_CHARS.find((h) => h.id === id)!;
        const im = new Image();
        im.onload = () => {
          // лёгкое расширение маски (±1px), чтобы снег не заходил на контуры
          for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) cx.drawImage(im, c.box.x * S + dx, c.box.y * S + dy, c.box.w * S, c.box.h * S);
        };
        im.src = BODY_MASK[id];
      }
      return cv;
    };
    const cutBase = mkCut(["rat", "hulk", "runner"]);
    const cutCutter = mkCut(["cutter"]);
    const carve = (ctx: CanvasRenderingContext2D) => {
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(cutBase, 0, 0);
      if (cfg.current.cutter) ctx.drawImage(cutCutter, 0, 0);
      ctx.restore();
    };
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const frames = SCREENS.map((s) => n.createImageData(Math.max(1, Math.round(s.w * S)), Math.max(1, Math.round(s.h * S))));

    // пылинки в конусах света ламп
    const motes = Array.from({ length: 90 }, () => {
      const zone = Math.random();
      const x = zone < 0.35 ? 700 + Math.random() * 420 : zone < 0.65 ? 1300 + Math.random() * 360 : Math.random() * IW;
      const y = zone < 0.65 ? 60 + Math.random() * 380 : Math.random() * IH * 0.8;
      return { x, y, vx: (Math.random() - 0.5) * 7, vy: (Math.random() - 0.5) * 5 - 1.5, r: 0.6 + Math.random() * 1.1, a: 0.12 + Math.random() * 0.35, ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 1.6 };
    });
    // дым у ног Резака и искры у лампы Крысы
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
        const targets = [SCREENS[0]];
        if (Math.random() < 0.5) targets.push(SCREENS[1 + Math.floor(Math.random() * (SCREENS.length - 1))]);
        for (const s of targets) {
          g.save();
          g.beginPath(); g.rect(s.x * S, s.y * S, s.w * S, s.h * S); g.clip();
          const k = 2 + Math.floor(Math.random() * 3);
          for (let j = 0; j < k; j++) {
            const sh = 3 + Math.random() * 14, sy = s.y + Math.random() * (s.h - sh), dx = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 22) * (s.w / 300 + 0.4);
            g.drawImage(img, s.x, sy, s.w, sh, (s.x + dx) * S, sy * S, s.w * S, sh * S);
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
      if (puffT <= 0 && cfg.current.cutter) { puffT = 0.45 + Math.random() * 0.5; puffs.push({ x: 1318 + Math.random() * 8, y: 388, vx: (Math.random() - 0.3) * 7, vy: -(10 + Math.random() * 9), age: 0, life: 3 + Math.random() * 1.5 }); }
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
      if (emberT <= 0) { emberT = 0.35 + Math.random() * 0.8; embers.push({ x: 64 + Math.random() * 6, y: 182, vx: (Math.random() - 0.5) * 8, vy: -(14 + Math.random() * 16), age: 0, life: 1.4 + Math.random() * 1.2 }); }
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
  }, []);

  return (
    <>
      <canvas ref={noiseRef} width={CW} height={CH} className="fx fx-canvas fx-noise" aria-hidden="true" />
      <canvas ref={glitchRef} width={CW} height={CH} className="fx fx-canvas" aria-hidden="true" />
      <canvas ref={dustRef} width={CW} height={CH} className="fx fx-canvas fx-dust" aria-hidden="true" />
    </>
  );
}

/* ================================ ХАБ ================================ */
export function Hub() {
  const g = useGame();
  const [hover, setHover] = useState<CharId | "door" | "chair" | null>(null);
  const [dossier, setDossier] = useState<CharId | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const cutterOpen = ((meta.biz?.clinic as number) | 0) >= (CLASSES.cutter.needClinic || 1);
  const riot = !!g.riot;
  const bgSrc = cutterOpen ? hubBg : hubEmpty; // пока Резак не открыта — на её месте пустой стул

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
  const dCx = dChar ? (dChar.box.x + dChar.box.w / 2) / IW * 100 : 50;

  return (
    <main className={"hub" + (riot ? " is-riot" : "")} aria-label="Хаб — убежище банды">
      <div className="hub-inner">
        <div className="hub-backdrop" style={{ backgroundImage: `url(${bgSrc})` }} aria-hidden="true" />
        <div className="hub-stage" onClick={() => setDossier(null)}>
          <img className="hub-bg" src={bgSrc} alt="Убежище Scavenger Kingdom" draggable={false} />

          {/* Громила качает гантель: подложка + вращающийся слой руки */}
          <img className="hulk-plate" src={plateHulk} alt="" aria-hidden="true" style={boxStyle(HULK_PLATE)} draggable={false} />
          <div className="hulk-arm fx" aria-hidden="true" style={{
            backgroundImage: `url(${bgSrc})`, clipPath: `polygon(${poly(HULK_ARM)})`,
            transformOrigin: `${(HULK_ELBOW[0] / IW) * 100}% ${(HULK_ELBOW[1] / IH) * 100}%`,
          }} />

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
          <HubFx bg={bgSrc} cutter={cutterOpen} />

          {/* Свет экранов на лицах Раннера и Резака */}
          <div className="fx face-light runner-light" style={at(871, 323, 46, 54)}><i /><i /><i /></div>
          <div className="fx eye-light" style={at(886, 326, 13, 13)} />
          {cutterOpen && <div className="fx face-light cutter-light" style={at(1512, 361, 48, 58)}><i /><i /><i /></div>}

          {/* Подсветка при наведении */}
          {HUB_CHARS.map((c) => {
            const on = (hover === c.id || dossier === c.id) && (c.id !== "cutter" || cutterOpen);
            return (
              <div key={c.id} className="fx hl-wrap">
                <div className={"hl hl-glow" + (on ? " on" : "")} style={{ ...boxStyle(c.box), ...maskStyle(GLOW_MASK[c.id]) }} />
                <div className={"hl hl-body" + (on ? " on" : "")} style={{ ...boxStyle(c.box), ...maskStyle(BODY_MASK[c.id]) }} />
              </div>
            );
          })}
          {HUB_CHARS.map((c) => (
            <div key={c.id} className={"fx name-tag" + (hover === c.id && (c.id !== "cutter" || cutterOpen) ? " on" : "")} style={{ left: pctX(c.tag[0]), top: pctY(c.tag[1]) }}>
              {CLASSES[c.cls].name}<small>{CLASSES[c.cls].tag}</small>
            </div>
          ))}

          {!cutterOpen && (
            <div className={"fx name-tag" + (hover === "chair" ? " on" : "")} style={{ left: pctX(1505), top: pctY(304) }}>
              Свободное место<small>откроется с клиникой рипера</small>
            </div>
          )}

          {/* Дверь: НАЧАТЬ ВОССТАНИЕ */}
          <div className={"fx door-hl" + (hover === "door" ? " on" : "")} style={boxStyle(DOOR)} />
          <div className={"fx door-label" + (hover === "door" ? " on" : "")} style={{ left: pctX(DOOR.x + DOOR.w / 2), top: pctY(DOOR.y + DOOR.h * 0.5) }}>
            Начать восстание<small>SECTOR WEST-1</small>
          </div>

          {/* Общий слой: виньетка, развёртка, зерно */}
          <div className="fx fx-flicker" />
          <div className="fx fx-vignette" />
          <div className="fx fx-scan" />
          <div className="fx fx-roll" />
          <div className="fx fx-grain" />

          {/* Области наведения */}
          <svg className="hub-hit" viewBox={`0 0 ${IW} ${IH}`} preserveAspectRatio="none">
            <rect
              className="hot" x={DOOR.x} y={DOOR.y} width={DOOR.w} height={DOOR.h}
              role="button" tabIndex={0} aria-label="Начать восстание"
              onPointerEnter={() => setHover("door")} onPointerLeave={() => setHover((h) => (h === "door" ? null : h))}
              onFocus={() => setHover("door")} onBlur={() => setHover(null)}
              onClick={(e) => { e.stopPropagation(); enterDoor(); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); enterDoor(); } }}
            />
            {HUB_CHARS.map((c) => {
              const open = c.id !== "cutter" || cutterOpen;
              return (
                <polygon
                  key={c.id} className={open ? "hot" : "cold"} points={c.poly.map((p) => p.join(",")).join(" ")}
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
        <div className="hub-hint" style={{ visibility: dossier ? "hidden" : "visible" }}>Наведи на дверь, чтобы начать · клик по бойцу — досье</div>
        <div className="hub-bottom">
          <Btn onClick={() => openModal("biz")}>Бизнесы</Btn>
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
