import { useSyncExternalStore, type ReactNode } from "react";
import { G, getVer, meta, subscribe } from "../game/state";
import { Snd } from "../game/audio";
import { toggleSound } from "../game/economy";
import { cn } from "../utils/cn";

export function useGame() {
  useSyncExternalStore(subscribe, getVer);
  return G;
}

export function Btn(p: { children: ReactNode; onClick?: () => void; variant?: "amber" | "red" | "green" | "cyan" | "ghost"; disabled?: boolean; small?: boolean; on?: boolean; grow?: boolean; title?: string; className?: string; id?: string; "data-start"?: string }) {
  return (
    <button id={p.id} title={p.title} disabled={p.disabled} onClick={p.onClick} data-start={p["data-start"]}
      className={cn("btn", p.variant && "btn-" + p.variant, p.small && "btn-sm", p.on && "btn-on", p.grow && "grow", p.className)}>
      {p.children}
    </button>
  );
}

export function Panel(p: { title: ReactNode; right?: ReactNode; children: ReactNode; className?: string; tag?: string }) {
  return (
    <section className={cn("panel", p.className)}>
      <h4><span className="h-tag">{p.tag || "//"}</span><span className="h-title">{p.title}</span><span className="h-right">{p.right}</span></h4>
      {p.children}
    </section>
  );
}

export function Modal(p: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="modal-back">
      <div className={cn("modal-box", p.wide && "wide")}>
        <i className="corner tl" /><i className="corner tr" /><i className="corner bl" /><i className="corner br" />
        {p.children}
      </div>
    </div>
  );
}

/* Переключатель звука для меню и хаба (раньше он был только в забеге, и выключенный звук «залипал» в сохранении) */
export function SoundBtn(p: { className?: string }) {
  useGame();
  const on = !!meta.sound;
  return (
    <Btn small variant="ghost" className={p.className} title="Звук и музыка (клавиша M в забеге)"
      onClick={() => { toggleSound(); Snd.unlock(); if (meta.sound) Snd.click(); }}>
      {on ? "♪ Звук: вкл" : "✕ Звук: выкл"}
    </Btn>
  );
}
