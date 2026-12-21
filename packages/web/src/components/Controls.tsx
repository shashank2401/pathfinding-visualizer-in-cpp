import { mapNames } from "../engine/suite";
import { useState, useEffect, useReducer } from "react";
import {
  ShieldCheck,
  TriangleAlert,
  Dices,
  Settings2,
  Grid3X3,
  Shuffle,
  ScanSearch,
  ChartNoAxesColumn,
  PinOff,
} from "lucide-react";
import {
  commit,
  read,
  update,
  useLab,
  resize,
  fit,
  clamp,
  paneConfig,
  changePane,
} from "../engine/editor";
import { player } from "../engine/playback";
import { run } from "../engine/workerPool";
import type { Config, Generator } from "../wasm/client";
export const algorithms = [
  "Breadth-first search",
  "Depth-first search",
  "Dijkstra",
  "A* Search",
  "Greedy best-first",
  "Weighted A*",
  "Bidirectional BFS",
  "Bidirectional Dijkstra",
  "Jump Point Search",
];
export const heuristics = [
  "Octile",
  "Euclidean",
  "Manhattan",
  "Chebyshev",
  "Zero",
];
export const fmt = (v?: number) =>
  v === undefined
    ? "—"
    : v > 0 && v < 0.001
      ? v.toPrecision(3)
      : Number(v.toFixed(3)).toString();
export function usePlayback() {
  const [, tick] = useReducer((x) => x + 1, 0);
  useEffect(() => player.subscribe(tick), []);
  return player;
}
export function Choice({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      >
        {options.map((o, i) => (
          <option key={o} value={i}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Numeric({
  label,
  value,
  min,
  max,
  change,
  step = 1,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  change: (n: number) => void;
  step?: number;
}) {
  return (
    <label>
      {label}
      <input
        key={value}
        type="number"
        min={min}
        max={max}
        step={step}
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const input = e.currentTarget;
          let n = input.valueAsNumber;
          if (!Number.isFinite(n)) n = value;
          n = clamp(step === 1 ? Math.round(n) : n, min, max);
          input.value = String(n);
          change(n);
        }}
      />
    </label>
  );
}
export function reasonText(reason: number, c: Config) {
  if (reason === 6 && c[0] === 8)
    return "JPS requires weight 1, a single goal, no waypoints, 8-way moves, no corner cutting and diagonal cost between α and 2α. Use Octile or admissible Euclidean.";
  return (
    [
      "Guaranteed optimal",
      "Not guaranteed optimal. This search can take a more costly route.",
      "Not guaranteed optimal. Cost ≤ " + c[7] + " × optimum.",
      "Minimum hops only. Terrain or step costs vary.",
      heuristics[c[1]] +
        " can overestimate. Diagonal cost is below " +
        ["α", "√2 × α", "2 × α"][c[1]] +
        ". Optimality is not guaranteed.",
      "Search budget exceeded",
      "Incompatible settings. Use a single goal or select a one-way search.",
    ][reason] ?? "Checking configuration…"
  );
}
export function Badge({ reason, config }: { reason: number; config: Config }) {
  return (
    <div className={"badge " + (reason > 0 ? "warn" : "")}>
      {reason === 0 ? <ShieldCheck /> : reason > 0 ? <TriangleAlert /> : null}
      {reasonText(reason, config)}
    </div>
  );
}
export function Algorithm({
  config: c,
  reason,
  onChange,
}: {
  config: Config;
  reason: number;
  onChange: (c: Config) => void;
}) {
  function set(i: number, v: number) {
    const next: Config = [...c];
    next[i] = v;
    if (i === 0 && v === 8) next[1] = 0;
    if (i === 0) next[7] = v === 5 ? 2 : 1;
    onChange(next);
  }
  return (
    <>
      <Choice
        label="Algorithm"
        options={algorithms}
        value={c[0]}
        onChange={(v) => set(0, v)}
      />
      {((c[0] >= 3 && c[0] <= 5) || c[0] === 8) && (
        <Choice
          label="Heuristic"
          value={c[1]}
          options={c[0] === 8 ? heuristics.slice(0, 2) : heuristics}
          onChange={(v) => set(1, v)}
        />
      )}
      {c[0] === 5 && (
        <Numeric
          label="Heuristic weight"
          min={1}
          max={5}
          value={c[7]}
          step={0.1}
          change={(v) => set(7, v)}
        />
      )}
      <Badge reason={reason} config={c} />
      {(c[0] === 3 || c[0] === 5) && (
        <details>
          <summary>Tie-breaking</summary>
          <Choice
            label="Equal priorities"
            options={["Cell index", "Higher g", "Cross product"]}
            value={c[4]}
            onChange={(v) => set(4, v)}
          />
        </details>
      )}
    </>
  );
}
export function Movement({ pane = 0 }: { pane?: number } = {}) {
  const c = useLab((s) => paneConfig(s, pane)),
    grid = useLab((s) => s.grid);
  const [custom, setCustom] = useState(false);
  const dims = [
    "20 × 20",
    "40 × 25",
    "60 × 40",
    "100 × 60",
    "150 × 100",
    "Custom",
  ];
  const size = dims.indexOf(grid.width + " × " + grid.height);
  function set(i: number, v: number) {
    const config: Config = [...c];
    config[i] = v;
    changePane(pane, config);
  }
  function change(w: number, h: number) {
    commit(resize(read().grid, w, h));
    update({ view: fit });
  }
  const costs = [
    [1, Math.SQRT2],
    [1, 1],
    [10, 14],
  ];
  const preset = costs.findIndex(([a, b]) => a === c[5] && b === c[6]);
  const [manual, setManual] = useState(false);
  return (
    <section>
      <h2>
        <Grid3X3 />
        Grid & movement
      </h2>
      <Choice
        label="Grid size"
        options={dims}
        value={custom || size < 0 ? 5 : size}
        onChange={(i) => {
          setCustom(i === 5);
          if (i < 5) {
            const dim = dims[i]!.split(" × ").map(Number);
            change(dim[0]!, dim[1]!);
          }
        }}
      />
      {(custom || size < 0) && (
        <>
          <Numeric
            label="Columns"
            min={5}
            max={256}
            value={grid.width}
            change={(v) => change(v, grid.height)}
          />
          <Numeric
            label="Rows"
            min={5}
            max={256}
            value={grid.height}
            change={(v) => change(grid.width, v)}
          />
        </>
      )}
      <div className="field">
        Movement
        <div className="segment">
          {[4, 8].map((n) => (
            <button key={n} aria-pressed={c[2] === n} onClick={() => set(2, n)}>
              {n}-way
            </button>
          ))}
        </div>
      </div>
      {c[2] === 8 && (
        <Choice
          label="Cut corners"
          options={["Never", "At most one wall", "Always"]}
          value={c[3]}
          onChange={(v) => set(3, v)}
        />
      )}
      <Choice
        label="Step costs"
        options={["Geometric", "Uniform", "Integer (10 / 14)", "Custom"]}
        value={manual || preset < 0 ? 3 : preset}
        onChange={(i) => {
          setManual(i === 3);
          if (i < 3) {
            const config: Config = [...c];
            config[5] = costs[i]![0]!;
            config[6] = costs[i]![1]!;
            changePane(pane, config);
          }
        }}
      />
      {(manual || preset < 0) && (
        <>
          {["Straight α", "Diagonal β"].map((label, i) => (
            <Numeric
              key={i}
              label={label}
              min={1e-9}
              max={1e20}
              value={c[5 + i]!}
              step={0.01}
              change={(v) => set(5 + i, v)}
            />
          ))}
        </>
      )}
    </section>
  );
}
export function Generate() {
  const hasStops = useLab((s) => !!s.grid.stops?.length);
  const gen = useLab((s) => s.gen),
    enabled = useLab((s) => s.ready && !s.busy);
  function set(patch: Partial<Pick<Generator, 0 | 1 | 2 | 3 | 4 | 5>>) {
    update({ gen: Object.assign([...gen] as Generator, patch) });
  }
  const [seed, setSeed] = useState(gen[1]);
  useEffect(() => setSeed(gen[1]), [gen]);
  return (
    <section>
      <h2>
        <Shuffle />
        Map generator
      </h2>
      <Choice
        label="Map type"
        value={gen[0]}
        options={mapNames}
        onChange={(v) => set({ 0: v })}
      />
      <div className="row">
        <label>
          Seed
          <input
            inputMode="numeric"
            value={seed}
            onChange={(e) => {
              const v = e.target.value;
              if (/^\d{0,20}$/.test(v) && BigInt(v) < 2n ** 64n) {
                setSeed(v);
                if (v) set({ 1: v });
              }
            }}
            onBlur={() => setSeed(gen[1])}
          />
        </label>
        <button
          title="New seed"
          aria-label="New seed"
          onClick={() =>
            set({ 1: String(crypto.getRandomValues(new Uint32Array(1))[0]) })
          }
        >
          <Dices />
        </button>
      </div>
      <details>
        <summary>Generator options</summary>
        <Choice
          label="Difficulty"
          value={
            gen[0] === 1 && !gen[3]
              ? 4
              : gen[0] !== 0 || ![0, 12, 25, 40].includes(gen[2])
                ? 5
                : [0, 12, 25, 40].indexOf(gen[2])
          }
          options={[
            "Open",
            "Sparse",
            "Balanced",
            "Dense",
            "Labyrinth",
            "Custom",
          ]}
          onChange={(v) =>
            v < 5 &&
            set({ 0: v === 4 ? 1 : 0, 2: [0, 12, 25, 40, 55][v]!, 3: 0 })
          }
        />
        {gen[0] === 0 && (
          <Numeric
            label="Walls (%)"
            min={5}
            max={60}
            value={gen[2]}
            change={(v) => set({ 2: v })}
          />
        )}
        {gen[0] === 1 && (
          <Numeric
            label="Braid (%)"
            min={0}
            max={30}
            value={gen[3]}
            change={(v) => set({ 3: v })}
          />
        )}
        {gen[0] === 3 && (
          <label>
            Ridge walls
            <input
              type="checkbox"
              checked={gen[4]}
              onChange={(e) => set({ 4: e.target.checked })}
            />
          </label>
        )}
        <label>
          Ensure solvable
          <input
            type="checkbox"
            checked={gen[5]}
            onChange={(e) => set({ 5: e.target.checked })}
          />
        </label>
      </details>
      <button
        className="wide"
        disabled={!enabled}
        onClick={() => run("generate")}
      >
        <Shuffle />
        Generate map
      </button>
      {hasStops && <p>Generating a new map clears extra stops.</p>}
    </section>
  );
}
export function Inspector({ pane = 0 }: { pane?: number }) {
  const g = useLab((s) => s.grid),
    pin = useLab((s) => s.pin),
    hover = useLab((s) => s.hover),
    config = useLab((s) => paneConfig(s, pane));
  const t = usePlayback().traces[pane];
  const i = pin >= 0 ? pin : hover;
  const v = t?.inspect(i);
  return (
    <section
      className={pin >= 0 || hover >= 0 ? "inspector active" : "inspector"}
    >
      <h2>
        <ScanSearch />
        Node inspector
        {pin >= 0 && (
          <button aria-label="Unpin" onClick={() => update({ pin: -1 })}>
            <PinOff />
          </button>
        )}
      </h2>
      {i < 0 || i >= g.cells.length ? (
        <p>Hover a cell or use Inspect to pin it.</p>
      ) : (
        <>
          <div>
            ({i % g.width}, {Math.floor(i / g.width)}) ·{" "}
            {g.cells[i]
              ? [
                  "Unseen",
                  "Frontier",
                  "Visited",
                  "Path",
                  "Reverse frontier",
                  "Reverse visited",
                  "Jump ray",
                ][t?.state[i] ?? 0]
              : "Wall"}{" "}
            · Weight {g.cells[i]}
          </div>
          <div className="mono">
            g {fmt(v?.g)}　h {fmt(v?.h)}　f{" "}
            {fmt(
              v
                ? config[0] === 4
                  ? v.h
                  : v.g + v.h * (config[0] === 5 ? config[7] : 1)
                : undefined,
            )}
          </div>
          {[6, 7].includes(config[0]) && (
            <p>Blue from start · Purple from goal · Ring at meeting point</p>
          )}
          {v && (
            <p>
              {v.backward
                ? "Backward · cost to goal · "
                : v.meeting
                  ? "Meeting point · "
                  : ""}
              Parent {v.parent} · Seen #{v.first} · Expanded{" "}
              {v.expanded ? "#" + v.expanded : "—"}
            </p>
          )}
        </>
      )}
    </section>
  );
}
export function Results() {
  const p = usePlayback(),
    r = p.traces[0]?.run,
    done = r && p.cursor === p.total;
  return (
    <section>
      <h2>
        <ChartNoAxesColumn />
        Run metrics
      </h2>
      <div className="metrics">
        {Object.entries({
          "Path cost": done && r.path.length ? fmt(r.cost) : "—",
          Steps: done && r.path.length ? r.path.length - 1 : "—",
          Expanded: done ? r.expanded : "—",
          Compute: done ? fmt(r.median) + " ms" : "—",
        }).map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}
export function Settings() {
  const live = useLab((s) => s.live),
    large = useLab((s) => s.grid.width > 100 || s.grid.height > 100);
  const config = useLab((s) => s.config),
    reason = useLab((s) => s.reason);
  return (
    <>
      <section>
        <h2>
          <Settings2 />
          Search settings
        </h2>
        <Algorithm
          config={config}
          reason={reason}
          onChange={(config) => update({ config })}
        />
      </section>
      <Movement />
      <Generate />
      <section className="live">
        <label>
          <input
            type="checkbox"
            checked={live && !large}
            disabled={large}
            onChange={() => update({ live: !live })}
          />
          Live endpoint search
        </label>
        {large && <p>Available on grids up to 100 × 100.</p>}
      </section>
      <Stops />
      <Teaching />
    </>
  );
}
function Teaching() {
  const ordered = useLab((s) => !!s.grid.stops?.length && !s.grid.nearest);
  const c = useLab((s) => s.config),
    heat = useLab((s) => s.heat),
    labels = useLab((s) => s.labels);
  const t = usePlayback().traces[0];
  const step = t?.line() ?? 0;
  const bi = [6, 7].includes(c[0]);
  const lines = [
    bi ? "Seed both frontiers" : "Insert start with cost 0",
    [
      "Expand next in queue",
      "Expand top of stack",
      "Expand minimum g",
      "Expand minimum g + h",
      "Expand minimum h",
      "Expand minimum g + w·h",
      "Expand smaller side by layer",
      "Expand lower queue minimum",
      "Expand minimum g + h jump point",
    ][c[0]],
    "Set parent and add neighbor",
    "Update cheaper arrival",
    bi ? "Join paths at meeting point" : "Trace and display route",
    ...(c[0] === 8 ? ["Scan ray to next jump point"] : []),
  ];
  return (
    <section className="teaching">
      <details>
        <summary>Pseudocode & overlays</summary>
        <ol>
          {lines.map((line, i) =>
            i === 3 && [0, 1, 4, 6].includes(c[0]) ? null : (
              <li key={i} aria-current={step === i + 1 ? "step" : undefined}>
                {line}
              </li>
            ),
          )}
        </ol>
        <label>
          <input
            type="checkbox"
            checked={labels}
            onChange={() => update({ labels: !labels })}
          />
          Cell costs and parent arrows
        </label>
        <p>Zoom to at least 36 pixels per cell for g, h and f.</p>
        {!ordered && ((c[0] >= 3 && c[0] <= 5) || c[0] === 8) && (
          <>
            <label>
              <input
                type="checkbox"
                checked={heat}
                onChange={() => update({ heat: !heat })}
              />
              Heuristic heatmap
            </label>
            <p>
              During playback, blue indicates a low estimate and orange a high
              estimate. Zero has no gradient.
            </p>
          </>
        )}
      </details>
    </section>
  );
}
function Stops() {
  const grid = useLab((s) => s.grid),
    pin = useLab((s) => s.pin);
  const t = usePlayback().traces[0];
  const stops = grid.stops ?? [];
  const add =
    !!grid.cells[pin] &&
    ![grid.start, grid.goal, ...stops].includes(pin) &&
    stops.length < 8;
  function change(stops: number[], nearest: boolean) {
    commit({ ...grid, stops, nearest: nearest && stops.length > 0 });
    update({ tool: "Inspect" });
  }
  const reached = t?.run.path.at(-1);
  const finished = t && t.cursor === t.run.count;
  return (
    <section className="stops">
      <details>
        <summary>
          Goals & waypoints {stops.length ? "(" + stops.length + ")" : ""}
        </summary>
        <p>
          Pin a free cell with Inspect, then add it here. Choose up to eight
          ordered waypoints or extra goals. Generating a map clears these stops.
        </p>
        <button className="outline" onClick={() => update({ tool: "Inspect" })}>
          Select with Inspect
        </button>
        {!grid.nearest && (
          <button
            className="outline"
            disabled={!add}
            onClick={() => change([...stops, pin], false)}
          >
            Add waypoint
          </button>
        )}
        {(!stops.length || grid.nearest) && (
          <button
            className="outline"
            disabled={!add}
            onClick={() => change([...stops, pin], true)}
          >
            Add goal
          </button>
        )}
        {grid.nearest && (
          <p>
            Search ends at the first goal expanded. Choose Dijkstra for minimum
            cost or BFS for minimum hops.
          </p>
        )}
        {stops.map((cell, i) => (
          <div key={cell} className="row">
            <span>
              {grid.nearest ? "G" + (i + 2) : "W" + (i + 1)} · (
              {cell % grid.width}, {Math.floor(cell / grid.width)})
            </span>
            <button
              className="outline"
              aria-label={"Remove stop " + (i + 1)}
              onClick={() =>
                change(
                  stops.filter((v) => v !== cell),
                  !!grid.nearest,
                )
              }
            >
              Remove
            </button>
          </div>
        ))}
        {stops.length > 0 && (
          <button className="outline" onClick={() => change([], false)}>
            Clear extra stops
          </button>
        )}
        {finished && reached !== undefined && stops.length > 0 && (
          <p className="legs">
            {grid.nearest
              ? "Reached G" +
                (reached === grid.goal ? 1 : stops.indexOf(reached) + 2)
              : "Leg costs " + t.run.legs.map(fmt).join(" + ")}{" "}
            · Total {fmt(t.run.cost)}
          </p>
        )}
      </details>
    </section>
  );
}
