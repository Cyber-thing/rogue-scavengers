import { useEffect } from "react";
import { initGame } from "./game/engine";
import { ArenaView, Cards, Sidebar, TopBar } from "./ui/hud";
import { Hub, RiotOverlay } from "./ui/Hub";
import { MainMenu } from "./ui/MainMenu";
import { Cutscene, StaticFlash } from "./ui/Cutscene";
import { ModalHost } from "./ui/modals";
import { useGame } from "./ui/common";

export default function App() {
  const G = useGame();
  useEffect(() => { initGame(); }, []);
  if (!G.ready || !G.run)
    return (
      <div className="loading">
        <div className="loading-title">ROGUE <b>RIOT</b></div>
        <div className="loading-bar"><i /></div>
        <div className="loading-sub">ПОДКЛЮЧЕНИЕ К СЕТИ · WEST-1 · DIAL-IN…</div>
      </div>
    );
  let screen;
  if (G.mode === "menu")
    screen = (
      <>
        <MainMenu />
        <ModalHost />
      </>
    );
  else if (G.mode === "intro")
    screen = <Cutscene />;
  else if (G.mode === "hub")
    screen = (
      <>
        <Hub />
        <ModalHost />
      </>
    );
  else
    screen = (
      <div className="app">
        <TopBar />
        <ArenaView />
        <Sidebar />
        <Cards />
        <ModalHost />
      </div>
    );
  // RiotOverlay живёт на одном месте дерева, чтобы не перезапускаться при смене режима
  return (
    <>
      {screen}
      {G.riot && <RiotOverlay />}
      {G.staticOut && <StaticFlash />}
    </>
  );
}
