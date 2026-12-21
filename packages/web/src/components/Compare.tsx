import { useState } from "react";
import { Settings2, ChartNoAxesColumn, Shuffle } from "lucide-react";
import {
  useLab,
  update,
  paneConfig,
  changePane,
  changeCount,
  configurations,
} from "../engine/editor";
import { player, type Run } from "../engine/playback";
import { Board } from "./Board";
import { Modal, Tools, Zoom, Legend, Notice } from "./Workspace";
import {
  Algorithm,
  Movement,
  Inspector,
  Generate,
  algorithms,
  heuristics,
  reasonText,
  fmt,
  usePlayback,
} from "./Controls";
import type { Config } from "../wasm/client";

export function summary(r: Run, c: Config, reference?: number) {
  const found = r.path.length > 0;
  return {
    algorithm: algorithms[c[0]],
    found,
    cost: found ? r.cost : null,
    legs: r.legs,
    reached: r.path.at(-1) ?? null,
    steps: found ? r.path.length - 1 : null,
    expanded: r.expanded,
    discovered: r.discovered,
    peak: r.peak,
    medianMs: r.median,
    iqrMs: r.iqr,
    guaranteedOptimal: r.reason === 0,
    reason: reasonText(r.reason, c),
    ratio: found && reference ? r.cost / reference : null,
    efficiency: found ? (r.path.length - 1) / r.expanded : null,
  };
}
function Pane({ pane }: { pane: number }) {
  const c = useLab((s) => paneConfig(s, pane)),
    reason = useLab((s) =>
      pane === 0
        ? s.otherReason
        : pane === 1
          ? s.reason
          : (s.extraReasons[pane - 2] ?? -1),
    );
  const pin = useLab((s) => s.pin);
  const name = "ABCD"[pane]!;
  const t = usePlayback().traces[pane];
  return (
    <div className="pane">
      <div className="pane-title">
        <b>{name}</b>
        <select
          aria-label={"Algorithm " + name}
          value={c[0]}
          onChange={(e) => {
            const next: Config = [...c];
            next[0] = +e.target.value;
            if (next[0] === 8) next[1] = 0;
            next[7] = next[0] === 5 ? 2 : 1;
            changePane(pane, next);
          }}
        >
          {algorithms.map((v, i) => (
            <option value={i} key={v}>
              {v}
            </option>
          ))}
        </select>
        <span>
          {c[2]}-way
          {(c[0] >= 3 && c[0] <= 5) || c[0] === 8
            ? " · " + heuristics[c[1]]
            : ""}
        </span>
        <Modal label={"Settings " + name} button={<Settings2 />}>
          <section>
            <Algorithm
              config={c}
              reason={reason}
              onChange={(config) => changePane(pane, config)}
            />
          </section>
          <Movement pane={pane} />
        </Modal>
      </div>
      {pin >= 0 && <Inspector pane={pane} />}
      <div className="stage">
        <Board pane={pane} />
        <Notice pane={pane} />
      </div>
      <div
        className={"pane-info " + (reason > 0 ? "warn" : "")}
        title={reasonText(reason, c)}
      >
        {reason === 0
          ? "Guaranteed optimal"
          : reason === 6
            ? "Incompatible settings"
            : reason > 0
              ? "Not guaranteed optimal"
              : "Checking…"}
        {t && t.cursor === t.run.count && (
          <span className="mono">
            Cost {t.run.path.length ? fmt(t.run.cost) : "—"} · {t.run.expanded}{" "}
            expanded
          </span>
        )}
      </div>
    </div>
  );
}
function explain(a: Run, b: Run, ca: Config, cb: Config) {
  const different = [2, 3, 5, 6].some((i) => ca[i] !== cb[i]);
  const why = different
    ? "Movement rules or step costs differ. Compare guarantees within each configuration."
    : ca[0] === 8 || cb[0] === 8
      ? "Jump Point Search skips symmetric intermediate moves and expands selected turning points. Ray preprocessing is included in timing."
      : ca[0] === 6 || cb[0] === 6
        ? "Bidirectional BFS works from both ends to minimize hops. Terrain costs do not affect the order."
        : ca[0] === 7 || cb[0] === 7
          ? "Bidirectional Dijkstra uses cost bounds from both ends. The first contact need not be the cheapest route."
          : ca[0] === 0 || cb[0] === 0
            ? "BFS minimizes hops and ignores terrain cost."
            : ca[0] === 1 || cb[0] === 1
              ? "DFS follows one branch at a time, ignoring path cost."
              : ca[0] === 4 || cb[0] === 4
                ? "Greedy uses only the remaining estimate. It can be drawn into a trap."
                : ca[0] === 5 || cb[0] === 5
                  ? "Inflating the heuristic favors progress toward the goal over cost so far."
                  : ca[1] !== cb[1]
                    ? "Different estimates change the order in which cells leave the frontier."
                    : ca[4] !== cb[4]
                      ? "The secondary key changes the order of equal priorities."
                      : ca[0] !== cb[0]
                        ? "A* uses distance to the goal to focus the search. Dijkstra orders by cost so far."
                        : "Both panes use the same search policy.";
  const delta = b.expanded - a.expanded;
  const cost =
    a.path.length && b.path.length
      ? Math.abs(a.cost - b.cost) < 1e-9
        ? "Both paths cost " + fmt(a.cost) + "."
        : "B costs " +
          fmt(Math.abs(b.cost - a.cost)) +
          (b.cost > a.cost ? " more." : " less.")
      : a.path.length
        ? "Only A reached the goal."
        : b.path.length
          ? "Only B reached the goal."
          : "Neither pane found a path.";
  return (
    why +
    " " +
    (delta === 0
      ? "Expansion counts match."
      : "B expanded " +
        Math.abs(delta) +
        (delta > 0 ? " more" : " fewer") +
        " nodes.") +
    " " +
    cost +
    (a.reason === b.reason && a.reason === 0
      ? " Both configurations guarantee optimality."
      : a.reason === 0
        ? " Only A guarantees optimality."
        : b.reason === 0
          ? " Only B guarantees optimality."
          : " Neither configuration guarantees optimality.")
  );
}
export function summaries() {
  const configs = configurations();
  return player.traces.map((t, i) => {
    const config = configs[i]!;
    const ref = player.traces.find(
      (candidate, j) =>
        candidate.run.reason === 0 &&
        candidate.run.path.length &&
        [2, 3, 5, 6].every((k) => config[k] === configs[j]![k]),
    )?.run.cost;
    return summary(t.run, config, ref);
  });
}
function Table({ compact = false }: { compact?: boolean }) {
  const ca = useLab((s) => s.other),
    cb = useLab((s) => s.config);
  const [a, b] = player.traces.map((t) => t.run);
  if (!a || !b || player.cursor !== player.total) return null;
  const headers = [
    "Pane",
    "Found",
    "Path cost",
    "Steps",
    "Expanded",
    "Discovered",
    "Peak frontier",
    "Median ms",
    "IQR ms",
    "Guaranteed",
    "Cost / C*",
    "Steps / expanded",
  ];
  const rows = summaries().map((v, i) => [
    "ABCD"[i] + " · " + v.algorithm,
    v.found ? "Yes" : "No",
    ...[
      v.cost,
      v.steps,
      v.expanded,
      v.discovered,
      v.peak,
      v.medianMs,
      v.iqrMs,
    ].map((n) => fmt(n ?? undefined)),
    v.guaranteedOptimal ? "Yes" : "No",
    fmt(v.ratio ?? undefined),
    fmt(v.efficiency ?? undefined),
  ]);
  const [head, ...body] = compact
    ? headers.map((label, i) => [label, ...rows.map((row) => row[i]!)])
    : [headers, ...rows];
  return (
    <div className="comparison">
      <div
        className="table-wrap"
        tabIndex={0}
        role="region"
        aria-label="Comparison results"
      >
        <table>
          <thead>
            <tr>
              {head!.map((v, i) => (
                <th key={i} scope="col">
                  {v}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map(([name, ...values], i) => (
              <tr key={i}>
                <th scope="row">{name}</th>
                {values.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        <b>{rows.length === 4 ? "A vs. B" : "Why results differ"}</b>{" "}
        {explain(a, b, ca, cb)}
      </p>
    </div>
  );
}
export function Compare() {
  const percent = useLab((s) => s.percent),
    lesson = useLab((s) => s.lesson);
  const four = useLab((s) => s.extra.length > 0),
    diff = useLab((s) => s.diff);
  const [show, setShow] = useState(true);
  const p = usePlayback();
  const done = p.total > 0 && p.cursor === p.total;
  return (
    <>
      <Tools />
      <main className={four ? "compare four" : "compare"}>
        <div className="topline">
          <label>
            Sync
            <select
              aria-label="Sync"
              value={percent ? 1 : 0}
              onChange={(e) => update({ percent: !!+e.target.value })}
            >
              <option value="0">By step</option>
              <option value="1">By %</option>
            </select>
          </label>
          <div className="row modes">
            <select
              aria-label="Pane count"
              value={four ? 4 : 2}
              onChange={(e) => changeCount(e.target.value === "4")}
            >
              <option value={2}>2 panes</option>
              <option value={4}>4 panes</option>
            </select>
            {!four && (
              <button
                className="outline"
                aria-pressed={diff}
                onClick={() => update({ diff: !diff })}
                title="Compare expanded cells up to this step"
              >
                Diff
              </button>
            )}
          </div>
          {!diff && <Legend />}
          <Modal
            label="Generate map"
            button={
              <>
                <Shuffle />
                Map
              </>
            }
          >
            <Generate />
          </Modal>
        </div>
        {diff && (
          <div className="diff-key">
            <b>Expanded</b>
            <span>Only A</span>
            <span>Only B</span>
            <span>Both</span>
          </div>
        )}
        {lesson && <div className="lesson">{lesson}</div>}
        <div className="panes">
          {Array.from({ length: four ? 4 : 2 }, (_, i) => (
            <Pane key={i} pane={i} />
          ))}
        </div>
        <div className="under">
          <Zoom />
          <button
            className="outline inline-metrics"
            aria-expanded={show}
            onClick={() => setShow(!show)}
            disabled={!done}
          >
            <ChartNoAxesColumn />
            Metrics
          </button>
          <Modal
            label="Metrics"
            cls="outline compact-metrics"
            button={
              <>
                <ChartNoAxesColumn />
                Metrics
              </>
            }
          >
            {done ? (
              <Table compact />
            ) : (
              <section>Finish playback to see the full comparison.</section>
            )}
          </Modal>
        </div>
        {show && done && <Table />}
      </main>
    </>
  );
}
