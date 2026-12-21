import { Benchmark } from "./components/Benchmark";
import { Files } from "./components/Files";
import { preferences, decodeUrl, restore, message } from "./engine/scenario";
import { createRoot } from "react-dom/client";
import {
  Moon,
  Sun,
  Route,
  Keyboard,
  Compass,
  X,
  Columns2,
  BookOpen,
} from "lucide-react";
import { useLab, read, update, fit, travel } from "./engine/editor";
import { player } from "./engine/playback";
import { boot, check, reset } from "./engine/workerPool";
import { Dock, jump, togglePlay } from "./components/Dock";
import { Explore, Modal, Help } from "./components/Workspace";
import { Compare } from "./components/Compare";
import { Learn } from "./components/Learn";
import "./style.css";
useLab.subscribe((s, prev) => {
  if (s.dark !== prev.dark)
    document.documentElement.classList.toggle("dark", s.dark);
  if (s.speed !== prev.speed) player.speed = s.speed;
  if (s.percent !== prev.percent) {
    player.percent = s.percent;
    player.seek(player.cursor, true);
  }
  if (
    s.revision !== prev.revision ||
    s.config !== prev.config ||
    s.other !== prev.other ||
    s.extra !== prev.extra ||
    s.compare !== prev.compare
  ) {
    reset();
    update({ reason: -1, otherReason: -1, extraReasons: [-1, -1] });
    check();
  }
});
const save = preferences();
useLab.subscribe((s, prev) => {
  if (
    s.dark !== prev.dark ||
    s.speed !== prev.speed ||
    s.weight !== prev.weight ||
    s.size !== prev.size
  )
    save(s);
});
async function fromHash() {
  if (location.hash.startsWith("#s=")) {
    try {
      restore(await decodeUrl(location.hash));
    } catch (e) {
      update({ error: message(e) });
    }
  }
}
window.addEventListener("hashchange", fromHash);
void fromHash();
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
  const compare = useLab((s) => s.compare),
    dark = useLab((s) => s.dark),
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
          <button
            aria-current={!compare ? "page" : undefined}
            onClick={() => update({ compare: false, lesson: "", diff: false })}
          >
            <Compass />
            Explore
          </button>
          <button
            aria-current={compare ? "page" : undefined}
            onClick={() => update({ compare: true })}
          >
            <Columns2 />
            Compare
          </button>
          <Modal
            label="Learn"
            button={
              <>
                <BookOpen />
                Learn
              </>
            }
          >
            <Learn />
          </Modal>
          <Benchmark />
        </nav>
        <div className="actions">
          <span role="status" className="status">
            {busy ? "Working" : ready ? "Ready" : "Loading engine"}
          </span>
          <Files />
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
      <div className="workspace">{compare ? <Compare /> : <Explore />}</div>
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
