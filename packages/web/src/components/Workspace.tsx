import { useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  BrickWall,
  Weight,
  Eraser,
  MapPin,
  Flag,
  ScanSearch,
  Hand,
  Undo2,
  Redo2,
  Trash2,
  X,
  Minus,
  Plus,
  Maximize,
  MousePointerClick,
  Info,
  Pencil,
  Settings2,
  ChartNoAxesColumn,
} from "lucide-react";
import {
  useLab,
  read,
  update,
  commit,
  fit,
  travel,
  history,
  type Tool,
} from "../engine/editor";
import { zoom } from "../engine/renderer";
import { Board } from "./Board";
import { Settings, Inspector, Results, Numeric, usePlayback } from "./Controls";
export function Modal({
  label,
  button,
  children,
  cls = "",
}: {
  label: string;
  button: ReactNode;
  children: ReactNode;
  cls?: string;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className={cls} title={label} aria-label={label}>
        {button}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content className="sheet" aria-describedby={undefined}>
          <div className="sheet-head">
            <Dialog.Title>{label}</Dialog.Title>
            <Dialog.Close aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
const tools: [Tool, typeof BrickWall][] = [
  ["Wall", BrickWall],
  ["Weight", Weight],
  ["Erase", Eraser],
  ["Start", MapPin],
  ["Goal", Flag],
  ["Inspect", ScanSearch],
  ["Pan", Hand],
];
export function Tools() {
  const tool = useLab((s) => s.tool),
    size = useLab((s) => s.size),
    weight = useLab((s) => s.weight);
  useLab((s) => s.revision);
  const [brush, setBrush] = useState(false);
  return (
    <div className="tools" role="group" aria-label="Editing tools">
      {tools.map(([name, Icon]) => (
        <button
          key={name}
          aria-pressed={name === tool}
          onClick={() => {
            update({ tool: name });
            setBrush(
              name === "Weight" ||
                (tool === name && !brush && ["Wall", "Erase"].includes(name)),
            );
          }}
        >
          <Icon />
          {name}
        </button>
      ))}
      <hr />
      <button
        aria-label="Undo"
        title="Undo"
        disabled={!history.past.length}
        onClick={() => travel()}
      >
        <Undo2 />
      </button>
      <button
        aria-label="Redo"
        title="Redo"
        disabled={!history.future.length}
        onClick={() => travel(true)}
      >
        <Redo2 />
      </button>
      <button
        title="Clear grid"
        onClick={() => {
          const g = read().grid;
          commit({ ...g, cells: new Uint8Array(g.cells.length).fill(1) });
        }}
      >
        <Trash2 />
        Clear
      </button>
      {brush && (
        <div className="brush">
          <div className="row">
            <b>Brush settings</b>
            <button aria-label="Close brush" onClick={() => setBrush(false)}>
              <X />
            </button>
          </div>
          <div className="segment">
            {[1, 2, 3].map((v) => (
              <button
                key={v}
                aria-pressed={v === size}
                onClick={() => update({ size: v })}
              >
                {v}×{v}
              </button>
            ))}
          </div>
          {tool === "Weight" && (
            <>
              <label>
                Terrain
                <select
                  value={weight}
                  onChange={(e) => update({ weight: +e.target.value })}
                >
                  {["Grass", "Sand", "Mud", "Water", "Swamp"].map((v, i) => (
                    <option key={v} value={[1, 3, 5, 10, 20][i]}>
                      {v}
                    </option>
                  ))}
                  {![1, 3, 5, 10, 20].includes(weight) && (
                    <option value={weight}>Custom</option>
                  )}
                </select>
              </label>
              <Numeric
                label="Weight"
                value={weight}
                min={1}
                max={99}
                change={(weight) => update({ weight })}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function Notice({ pane = 0 }: { pane?: number }) {
  const trace = usePlayback().traces[pane];
  if (!trace) return null;
  const { run: r, cursor } = trace;
  return (
    <div role="status" className="notice">
      {cursor === r.count && !r.path.length
        ? "No Path Found — Goal is unreachable"
        : r.truncated
          ? "Trace capped at 1M events. Final metrics are complete."
          : ""}
    </div>
  );
}
export function Zoom() {
  const view = useLab((s) => s.view),
    tool = useLab((s) => s.tool);
  return (
    <div className="zoom">
      <div className="mobile segment">
        <button
          aria-pressed={tool !== "Pan"}
          onClick={() => update({ tool: "Wall" })}
        >
          <Pencil />
          Paint
        </button>
        <button
          aria-pressed={tool === "Pan"}
          onClick={() => update({ tool: "Pan" })}
        >
          <Hand />
          Pan
        </button>
      </div>
      <div className="row group">
        <button
          aria-label="Zoom out"
          onClick={() =>
            update({ view: zoom(document.querySelector(".board")!, 1 / 1.25) })
          }
        >
          <Minus />
        </button>
        <span className="mono">{Math.round(view.zoom * 100)}%</span>
        <button
          aria-label="Zoom in"
          onClick={() =>
            update({ view: zoom(document.querySelector(".board")!, 1.25) })
          }
        >
          <Plus />
        </button>
        <button onClick={() => update({ view: fit })}>
          <Maximize />
          Fit
        </button>
      </div>
    </div>
  );
}
export function Legend() {
  const dual = useLab(
    (s) =>
      [6, 7].includes(s.config[0]) ||
      (s.compare &&
        ([6, 7].includes(s.other[0]) ||
          s.extra.some((c) => [6, 7].includes(c[0])))),
  );
  return (
    <div className={dual ? "legend dual" : "legend"}>
      {[
        "Start",
        "Goal",
        "Wall",
        "Weight",
        dual ? "Forward" : "Frontier",
        dual ? "Backward" : "Visited",
        "Path",
      ].map((v, i) => (
        <span key={v}>
          <i>{i < 2 ? v[0] : ""}</i>
          {v}
        </span>
      ))}
    </div>
  );
}
export function Explore() {
  const hint = useLab((s) => s.hint),
    g = useLab((s) => s.grid);
  return (
    <>
      <Tools />
      <main>
        <div className="topline">
          <span className="mono">
            {g.width} × {g.height}
          </span>
          <Legend />
        </div>
        <div className="stage">
          <Board />
          <Notice />
        </div>
        <div className="under">
          <Zoom />
          {!hint && <Results />}
          {hint && (
            <div className="hint">
              <MousePointerClick />
              Draw walls or drag S and G to move them.
              <button
                aria-label="Dismiss hint"
                onClick={() => update({ hint: false })}
              >
                <X />
              </button>
            </div>
          )}
        </div>
      </main>
      <aside>
        <Settings />
        <Inspector />
      </aside>
      <div className="mobile tabs">
        <Modal
          label="Settings"
          button={
            <>
              <Settings2 />
              Settings
            </>
          }
        >
          <Settings />
        </Modal>
        <Modal
          label="Metrics"
          button={
            <>
              <ChartNoAxesColumn />
              Metrics
            </>
          }
        >
          <Results />
          <Inspector />
        </Modal>
        <Modal
          label="Grid help"
          button={
            <>
              <Info />
              Help
            </>
          }
        >
          <Help />
        </Modal>
      </div>
    </>
  );
}
export function Help() {
  return (
    <section className="help">
      <p>
        Paint walls or terrain by dragging. Select Wall or Erase twice to adjust
        brush size. Right-click to erase. Use Inspect or Shift-click to pin a
        cell.
      </p>
      <p>
        On the grid, use arrows to move and Enter or Space to paint. S and G
        place the endpoints. I pins a cell and Escape unpins it.
      </p>
      <p>
        Scroll or pinch to zoom. Drag with Space or the middle mouse button to
        pan. F or 0 fits the map.
      </p>
      <p>
        Outside the grid, Space toggles playback. Left and right step through
        the trace. Home and End jump to either end. Use Ctrl or Cmd + Z to undo,
        Shift + Z with the same modifier to redo.
      </p>
      <p>
        Compute time is the median of seven timed batches after warm-up. It
        excludes trace recording, transfer and animation.
      </p>
    </section>
  );
}
