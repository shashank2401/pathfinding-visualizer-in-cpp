import { createRoot } from "react-dom/client";
import { Moon, Sun, Route, Keyboard, Compass, X } from "lucide-react";
import { useLab, read, update, fit, travel } from "./engine/editor";
import { player } from "./engine/playback";
import { boot, check, reset } from "./engine/workerPool";
import { Dock, jump, togglePlay } from "./components/Dock";
import { Explore, Modal, Help } from "./components/Workspace";
import "./style.css";
useLab.subscribe((s, prev) => {
  if (s.dark !== prev.dark)
    document.documentElement.classList.toggle("dark", s.dark);
  if (s.speed !== prev.speed) player.speed = s.speed;
  if (s.revision !== prev.revision || s.config !== prev.config) {
    reset();
    update({ reason: -1 });
    check();
  }
});
window.addEventListener("keydown", (e) => {
  if (
    e.defaultPrevented ||
    document.querySelector("[role=dialog]") ||
    (e.target as Element)?.closest("input,textarea,select")
  )
    return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k !== "z" && k !== "y") return;
    travel(k === "y" || e.shiftKey);
  } else if (k === "f" || k === "0") update({ view: fit });
  else if (k === "escape") update({ pin: -1, error: "" });
  else if (
    k === " " &&
    !(e.target instanceof HTMLButtonElement) &&
    read().ready
  )
    togglePlay();
  else if (k === "arrowright" || k === "arrowleft")
    jump(player.cursor + (k === "arrowright" ? 1 : -1));
  else if (k === "end" || k === "home") jump(k === "end" ? player.total : 0);
  else return;
  e.preventDefault();
});
function App() {
  const dark = useLab((s) => s.dark),
    ready = useLab((s) => s.ready),
    error = useLab((s) => s.error),
    busy = useLab((s) => s.busy);
  return (
    <>
      <header>
        <h1>
          <span>
            <Route />
          </span>
          Pathfinding Lab
        </h1>
        <nav>
          <button aria-current="page">
            <Compass />
            Explore
          </button>
        </nav>
        <div className="actions">
          <span role="status" className="status">
            {busy ? "Working" : ready ? "Ready" : "Loading engine"}
          </span>
          <Modal cls="desktop" label="Keyboard shortcuts" button={<Keyboard />}>
            <Help />
          </Modal>
          <button
            aria-label={dark ? "Light theme" : "Dark theme"}
            onClick={() => update({ dark: !dark })}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <div className="workspace">
        <Explore />
      </div>
      <Dock />
      {error && (
        <div role="alert" className="error">
          {error}
          {!ready && (
            <button
              onClick={() => {
                update({ error: "" });
                boot();
              }}
            >
              Retry
            </button>
          )}
          <button
            aria-label="Dismiss error"
            onClick={() => update({ error: "" })}
          >
            <X />
          </button>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
boot();
