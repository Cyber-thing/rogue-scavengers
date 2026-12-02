import { useEffect, useRef, useState } from "react";
import "../biz.css";
import { BAL, DL } from "../game/consts";
import { BIZ } from "../game/content";
import { meta } from "../game/state";
import { Snd } from "../game/audio";
import { bizBuy, closeModal, enterHub, startRun } from "../game/economy";
import { BIZ_MAX_LEVEL, BIZ_ORDER, BIZ_PLOTS, hitTestBizPlot, type BizId } from "../game/art/bizStreet";
import { Btn, useGame } from "./common";
import { cn } from "../utils/cn";
import { GlitchLayer, StreetScene, drawBlurBackdrop, lines, lvOf, rectStyle, useBizScene } from "./bizScene";
import { BizCity } from "./BizCity";

/* ===================== ЭКРАН «УЛУЧШИТЬ СВАЛКУ» =====================
   Две раскладки (одна и та же сцена и логика — см. bizScene.tsx):
   • ПК      — BizCity.tsx: вся свалка на весь экран; наводишь на здание — подсветка и название,
               кликаешь — под зданием открывается компактное окошко с улучшением.
   • Телефон — ниже: картинка свалки сверху, окошки зданий списком. Картинка стоит на месте,
               прокручивается только список покупок. */

/* ----------------------------- ОКОШКО ЗДАНИЯ (телефон) ----------------------------- */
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

/* ================================ ТЕЛЕФОН ================================ */
function BizMobile() {
  const G = useGame();
  const { imgs, stageRef, shown, shownRef, fx, fxRef, surge, finish, flash, setFlash } = useBizScene();
  const backRef = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<BizId | null>(null);
  const [pinned, setPinned] = useState<BizId | null>(null);

  // размытый фон за сценой — крошечный canvas, растянутый CSS (дешевле, чем filter: blur)
  useEffect(() => { drawBlurBackdrop(backRef.current, imgs[3]); }, [imgs]);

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
          {/* картинка свалки — стоит на месте */}
          <div className="biz-top">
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
          </div>

          {/* покупки — прокручивается только этот список */}
          <div className="biz-list">
            <div className="biz-panels">
              {BIZ_ORDER.map((id) => (
                <Panel key={id} id={id} active={active === id} flash={flash === id} onEnter={() => setHover(id)} onLeave={() => setHover(null)} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ====================== ПК или ТЕЛЕФОН ======================
   Порог тот же, что в index.css для мобильной вёрстки арены. */
const MOBILE_Q = "(max-width: 820px), (pointer: coarse) and (max-width: 1000px)";
function useIsMobile() {
  const [m, setM] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(MOBILE_Q).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(MOBILE_Q);
    if (!mq) return;
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return m;
}

export function BizModal() {
  return useIsMobile() ? <BizMobile /> : <BizCity />;
}
