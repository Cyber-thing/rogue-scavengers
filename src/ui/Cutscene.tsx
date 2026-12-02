import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties } from "react";
import "../cutscene.css";
import { BEATS, IMGS, type Beat, type PanelSpec } from "../game/cutscene";
import { IA } from "../game/introAudio";
import { Snd } from "../game/audio";
import { G, notify } from "../game/state";
import { finishIntro } from "../game/economy";
import { cn } from "../utils/cn";
import { FxCanvas, StaticCanvas } from "./csFx";
import riotWord from "../assets/hub/riot.png";

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const isTall = () => typeof window !== "undefined" && window.innerWidth / window.innerHeight < 1.45;
const css = (o: Record<string, string | number>) => o as unknown as CSSProperties;

/* ================================ КАДР КОМИКСА ================================ */
const Panel = memo(function Panel({ spec, tall }: { spec: PanelSpec; tall: boolean }) {
  const def = IMGS[spec.img], fx = def.fx;
  const rect = (tall && spec.rectT) || spec.rect;
  const clip = (tall && spec.clipT) || spec.clip;
  const kb = spec.kb || [0.6, 0.3];
  return (
    <div
      className={cn("cs-panel", "en-" + (spec.enter || "cut"), !clip && "has-border")}
      style={{ left: rect[0] + "%", top: rect[1] + "%", width: rect[2] + "%", height: rect[3] + "%" }}
    >
      <div className="cs-clip" style={{ clipPath: clip || undefined }}>
        <div
          className="cs-pic"
          style={css({ "--ar": def.ar, "--fx": (spec.fx ?? 50) + "%", "--fy": (spec.fy ?? 50) + "%", "--kx": kb[0] + "%", "--ky": kb[1] + "%" })}
        >
          <img className="cs-img" src={def.src} alt="" draggable={false} />
          <img className="cs-ch r" src={def.src} alt="" draggable={false} />
          <img className="cs-ch c" src={def.src} alt="" draggable={false} />
          <img className="cs-slice a" src={def.src} alt="" draggable={false} />
          <img className="cs-slice b" src={def.src} alt="" draggable={false} />

          {fx.haze && <div className="cs-haze" />}
          {fx.shimmer !== undefined && <div className="cs-shimmer" style={{ top: fx.shimmer + "%" }} />}
          {fx.sun && (
            <>
              <div className="cs-sun" style={css({ "--x": fx.sun.x + "%", "--y": fx.sun.y + "%" })} />
              <div className="cs-flare" style={css({ "--x": fx.sun.x + "%", "--y": fx.sun.y + "%" })} />
            </>
          )}
          {fx.beams?.map((b, i) => (
            <div key={"b" + i} className="cs-beam" style={css({ "--x": b.x + "%", "--y": b.y + "%", "--a": b.a + "deg", "--sw": (b.sweep ?? 4) + "deg", "--len": b.len, "--c": b.c, "--t": (b.t ?? 7) + "s" })} />
          ))}
          {fx.glows?.map((g, i) => (
            <div key={"g" + i} className={"cs-glow k-" + (g.k || "steady")} style={css({ "--x": g.x + "%", "--y": g.y + "%", "--s": g.s, "--c": g.c, "--d": (g.d ?? 0) + "s" })} />
          ))}
          {fx.movers?.map((m, i) => (
            <div key={"m" + i} className="cs-mover" style={css({ "--x0": m.x0 + "%", "--y0": m.y0 + "%", "--x1": m.x1 + "%", "--y1": m.y1 + "%", "--c": m.c, "--t": m.t + "s", "--d": m.d + "s", "--s": m.s ?? 1 })} />
          ))}
          <FxCanvas ar={def.ar} rain={fx.rain} tint={fx.rainTint} zones={fx.zones} burst={fx.burst} />
          {fx.speed && <div className="cs-speed" style={css({ "--x": fx.speed.x + "%", "--y": fx.speed.y + "%" })} />}
          {fx.siren && <div className="cs-siren" />}
          <div className="cs-grade" />
        </div>
        <div className="cs-gloss" />
      </div>
    </div>
  );
});

/* ================================ ПОДПИСЬ ================================ */
const HL = /(Свалк[а-яё]*|мятеж[а-яё]*|революци[а-яё]*)/i;
function renderTyped(text: string, n: number) {
  let left = n;
  const out: React.ReactNode[] = [];
  text.split(HL).forEach((s, i) => {
    if (left <= 0 || !s) return;
    const seg = s.slice(0, left);
    left -= s.length;
    out.push(i % 2 ? <b key={i} className="cs-hl">{seg}</b> : <span key={i}>{seg}</span>);
  });
  return out;
}

interface CapHandle { finish: () => void }
const Caption = forwardRef<CapHandle, { text: string | null; speed: number; onDone: () => void }>(function Caption({ text, speed, onDone }, ref) {
  const [n, setN] = useState(0);
  const doneRef = useRef(false);
  const timer = useRef(0);
  const len = text ? text.length : 0;
  const cb = useRef(onDone);
  cb.current = onDone;

  const finish = useCallback(() => {
    window.clearInterval(timer.current);
    setN(len);
    if (!doneRef.current) { doneRef.current = true; cb.current(); }
  }, [len]);
  useImperativeHandle(ref, () => ({ finish }), [finish]);

  useEffect(() => {
    if (!text) return;
    let i = 0;
    timer.current = window.setInterval(() => {
      i++;
      setN(i);
      if (text[i - 1] !== " " && i % 2 === 0) IA.tick();
      if (i >= len) { window.clearInterval(timer.current); if (!doneRef.current) { doneRef.current = true; cb.current(); } }
    }, speed);
    return () => window.clearInterval(timer.current);
  }, [text, speed, len]);

  const done = !!text && n >= len;
  return (
    <div className={cn("cs-cap", !text && "is-empty")}>
      <span className="cs-cap-tag">SCAVENGER KINGDOM // WEST-1</span>
      {text && (
        <p className="cs-cap-text">
          {renderTyped(text, n)}
          <i className={cn("cs-cur", done && "idle")} />
        </p>
      )}
      {done && <span className="cs-next">▶</span>}
    </div>
  );
});

/* ================================ RIOT ================================ */
function RiotCard() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => { setOn(true); Snd.boom(); }, 520);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className={cn("riot-overlay", on && "on")} role="status" aria-label="RIOT">
      <div className="riot-haze" />
      <img className="riot-word" src={riotWord} alt="RIOT" draggable={false} />
      <div className="riot-scan" />
    </div>
  );
}

/* Помехи, которыми заставка «перетекает» в хаб. Живёт в App после смены режима. */
export function StaticFlash() {
  const [fade, setFade] = useState(false);
  useEffect(() => {
    const a = window.setTimeout(() => setFade(true), 240);
    const b = window.setTimeout(() => { G.staticOut = false; notify(); }, 1000);
    return () => { window.clearTimeout(a); window.clearTimeout(b); };
  }, []);
  return (
    <div className={cn("cs-static-out", fade && "is-fade")} aria-hidden="true">
      <StaticCanvas />
    </div>
  );
}

/* ================================ ЗАСТАВКА ================================ */
type Phase = "static" | "play" | "off" | "riot" | "static2";
const pad2 = (n: number) => String(n).padStart(2, "0");

export function Cutscene() {
  const stageRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const capRef = useRef<CapHandle>(null);
  const shakeRef = useRef(0);
  const glitchTimer = useRef(0);
  const prevPage = useRef("");
  const waiting = useRef(false);
  const holdStart = useRef<() => void>(() => {});
  const nextFn = useRef<() => void>(() => {});
  const beatAt = useRef(0);
  const reduce = useMemo(reduced, []);

  const [phase, setPhase] = useState<Phase>("static");
  const [bi, setBi] = useState(0);
  const [tall, setTall] = useState(isTall);
  const beat: Beat = BEATS[Math.min(bi, BEATS.length - 1)];

  // какая из реплик сейчас на экране (текст держится, пока не придёт новый или null)
  const capIdx = useMemo(() => {
    for (let i = Math.min(bi, BEATS.length - 1); i >= 0; i--) if (BEATS[i].text !== undefined) return i;
    return 0;
  }, [bi]);
  const capBeat = BEATS[capIdx];
  const capText = capBeat.text ?? null;

  /* ---------- служебные эффекты ---------- */
  const flash = useCallback((col: string, a = 0.8, dur = 480) => {
    if (reduce) return;
    flashRef.current?.animate([{ opacity: a, backgroundColor: col }, { opacity: 0, backgroundColor: col }], { duration: dur, easing: "ease-out" });
  }, [reduce]);

  const glitchBurst = useCallback((ms = 240) => {
    if (reduce) return;
    const el = stageRef.current;
    if (!el) return;
    el.classList.add("cs-glitch");
    window.clearTimeout(glitchTimer.current);
    glitchTimer.current = window.setTimeout(() => el.classList.remove("cs-glitch"), ms);
  }, [reduce]);

  useEffect(() => {
    const onR = () => setTall(isTall());
    window.addEventListener("resize", onR);
    return () => window.removeEventListener("resize", onR);
  }, []);

  // тряска экрана (затухающая)
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const el = wrapRef.current;
      if (!el) return;
      const s = shakeRef.current;
      if (s > 0.3) {
        el.style.transform = `translate3d(${((Math.random() - 0.5) * 2 * s).toFixed(1)}px, ${((Math.random() - 0.5) * 2 * s).toFixed(1)}px, 0) rotate(${((Math.random() - 0.5) * s * 0.05).toFixed(2)}deg)`;
        shakeRef.current = Math.max(0, s - dt * s * 3.2 - dt * 6);
      } else if (el.style.transform) el.style.transform = "";
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // случайные помехи поверх всего
  useEffect(() => {
    if (phase !== "play" || reduce) return;
    let to = 0;
    const next = () => { to = window.setTimeout(() => { glitchBurst(140 + Math.random() * 160); next(); }, 1500 + Math.random() * 2800); };
    next();
    return () => window.clearTimeout(to);
  }, [phase, reduce, glitchBurst]);

  useEffect(() => () => { IA.rainStop(); window.clearTimeout(glitchTimer.current); }, []);

  /* ---------- фазы ---------- */
  useEffect(() => {
    if (phase === "static") {
      IA.hiss(1.1);
      const t = window.setTimeout(() => setPhase("play"), 1250);
      return () => window.clearTimeout(t);
    }
    if (phase === "play") { IA.rainStart(); return; }
    if (phase === "off") {
      IA.rainStop(); IA.tvOff();
      const t = window.setTimeout(() => setPhase("riot"), 700);
      return () => window.clearTimeout(t);
    }
    if (phase === "riot") {
      const t = window.setTimeout(() => setPhase("static2"), 3500);
      return () => window.clearTimeout(t);
    }
    if (phase === "static2") {
      IA.hiss(0.9);
      const t = window.setTimeout(() => finishIntro(), 520);
      return () => window.clearTimeout(t);
    }
  }, [phase]);

  /* ---------- бит раскадровки ---------- */
  useEffect(() => {
    if (phase !== "play") return;
    const b = BEATS[bi];
    beatAt.current = performance.now();
    const pageChanged = prevPage.current !== b.page;
    prevPage.current = b.page;
    if (pageChanged) glitchBurst(260);
    b.sfx?.forEach((s) => IA[s]());
    if (b.flash) flash(b.flash, (b.shake ?? 0) > 20 ? 1 : 0.75, (b.shake ?? 0) > 20 ? 700 : 450);
    if (b.shake && !reduce) shakeRef.current = b.shake;

    let to = 0;
    const advance = () => { if (bi + 1 < BEATS.length) setBi(bi + 1); else setPhase("off"); };
    const startHold = () => { waiting.current = false; window.clearTimeout(to); to = window.setTimeout(advance, b.hold); };
    nextFn.current = () => { window.clearTimeout(to); advance(); };
    holdStart.current = startHold;
    waiting.current = capIdx === bi && !!capText;
    if (!waiting.current) startHold();
    return () => window.clearTimeout(to);
  }, [phase, bi]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- управление ---------- */
  const onAdvance = useCallback(() => {
    if (phase !== "play") return;
    if (waiting.current) { capRef.current?.finish(); return; }
    if (performance.now() - beatAt.current < 380) return; // защита от случайного двойного клика
    nextFn.current();
  }, [phase]);

  const skip = useCallback(() => {
    if (phase === "static2" || phase === "riot" || phase === "off") return;
    IA.rainStop();
    setPhase("static2");
  }, [phase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") { e.preventDefault(); skip(); }
      else if (e.code === "Enter" || e.code === "Space" || e.code === "ArrowRight") { e.preventDefault(); if (!e.repeat) onAdvance(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onAdvance, skip]);

  const playing = phase === "play" || phase === "off";

  return (
    <div ref={stageRef} className={cn("cs-stage", phase === "off" && "is-off")} onClick={onAdvance} role="presentation">
      <div className="cs-content">
        <div className="cs-bg" />

        {phase === "static" && (
          <>
            <StaticCanvas className="cs-static-full" />
            <div className="cs-sig">ПЕРЕХВАТ ЭФИРА<span>…</span></div>
          </>
        )}

        {playing && (
          <>
            <div ref={wrapRef} className={cn("cs-pagewrap", beat.full && "is-full")}>
              <div key={beat.page} className={cn("cs-page", "pg-cut")}>
                {beat.dark && <div className="cs-dark" />}
                {beat.panels.map((p) => <Panel key={p.id} spec={p} tall={tall} />)}
              </div>
              {!beat.full && (
                <Caption key={capIdx} ref={capRef} text={capText} speed={capBeat.type ?? 34} onDone={() => { if (waiting.current) holdStart.current(); }} />
              )}
            </div>

            {beat.word && (
              <div key={"w" + bi} className={"cs-word " + beat.word.kind} style={css({ "--dl": (beat.word.delay ?? 0) / 1000 + "s" })}>
                <span data-t={beat.word.text}>{beat.word.text}</span>
              </div>
            )}
            {beat.burst && (
              <div key={"x" + bi} className="cs-burst"><span>{beat.burst}</span></div>
            )}

            <div className="cs-hud"><i />ЭФИР ПЕРЕХВАЧЕН<b>{pad2(Math.min(bi + 1, BEATS.length))}/{pad2(BEATS.length)}</b></div>
          </>
        )}

        {/* общий «ТВ»-слой */}
        <div className="cs-bars"><i /><i /><i /><i /></div>
        <StaticCanvas grain res={240} className="cs-grain" />
        <div className="cs-scan" />
        <div className="cs-vig" />
        <div ref={flashRef} className="cs-flash" />
      </div>

      {(phase === "static" || phase === "play") && (
        <button className="cs-skip" onClick={(e) => { e.stopPropagation(); skip(); }}>ПРОПУСТИТЬ ▸▸</button>
      )}

      {phase === "riot" && <RiotCard />}
      {phase === "static2" && <div className="cs-static-out"><StaticCanvas /></div>}
    </div>
  );
}
