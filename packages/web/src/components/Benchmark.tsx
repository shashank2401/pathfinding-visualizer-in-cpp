import { useEffect, useRef, useState } from "react";
import { ChartColumn } from "lucide-react";
import {
  aggregate,
  csv,
  mapNames,
  presets,
  type Sample,
  type Suite,
} from "../engine/suite";
import { Choice, Numeric, fmt } from "./Controls";
import { Modal } from "./Workspace";
import { download } from "./Files";
import { player } from "../engine/playback";

const defaults: Suite = {
  algorithms: [0, 1, 3],
  sizes: [25, 50, 100],
  base: 1001,
  count: 5,
  kind: 2,
};
function Lab() {
  const [suite, set] = useState(defaults),
    [rows, show] = useState<Sample[]>([]),
    [progress, tick] = useState(0);
  const [status, report] = useState("Ready to benchmark");
  const [running, active] = useState(false);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const total = suite.count * suite.sizes.length;
  function change(fields: Partial<Suite>) {
    set({ ...suite, ...fields });
    show([]);
    tick(0);
    report("Ready to benchmark");
  }
  function toggle(key: "algorithms" | "sizes", i: number) {
    const list = suite[key];
    change({
      [key]: list.includes(i)
        ? list.filter((x) => x !== i)
        : [...list, i].sort((a, b) => a - b),
    });
  }
  function stop(message: string) {
    worker.current?.terminate();
    worker.current = null;
    active(false);
    report(message);
  }
  function start() {
    player.pause();
    show([]);
    tick(0);
    active(true);
    report("Running");
    const w = new Worker(new URL("../search.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    let done = 0;
    const data: Sample[] = [];
    w.onerror = () => stop("Worker unavailable. Retry the benchmark.");
    w.onmessage = ({ data: packet }) => {
      if (worker.current !== w) return;
      if (packet.bootError || packet.error) {
        stop("Benchmark failed. Try a smaller suite.");
        return;
      }
      if (packet.rows) {
        data.push(...packet.rows);
        tick(++done);
        if (done === total) {
          show(data);
          stop("Complete");
        }
      }
    };
    w.postMessage({ action: "suite", suite });
  }
  const groups = aggregate(rows);
  const maxNodes = Math.max(1, ...groups.map((v) => v.expanded)),
    maxTime = Math.max(0.000001, ...groups.map((v) => v.ms));
  function save(asCsv: boolean) {
    download(
      new Blob(
        [
          asCsv
            ? csv(rows)
            : JSON.stringify({
                suite,
                movement: "8-way, geometric costs, no corner cutting",
                rows,
              }),
        ],
        { type: asCsv ? "text/csv;charset=utf-8" : "application/json" },
      ),
      asCsv ? "benchmark.csv" : "benchmark.json",
    );
  }
  return (
    <div className="bench">
      <fieldset disabled={running}>
        <legend>Suite settings</legend>
        <Choice
          label="Map type"
          value={suite.kind}
          options={mapNames}
          onChange={(kind) =>
            change({
              kind,
              algorithms:
                kind === 3
                  ? suite.algorithms.filter((i) => presets[i]![1] !== 8)
                  : suite.algorithms,
            })
          }
        />
        <Numeric
          label="Base seed"
          value={suite.base}
          min={0}
          max={4294967295}
          change={(base) => change({ base })}
        />
        <Numeric
          label="Seeds per size"
          value={suite.count}
          min={1}
          max={100}
          change={(count) => change({ count })}
        />
        <h3>Square grids</h3>
        <div className="sizes">
          {[25, 50, 100, 150, 256].map((i) => (
            <label key={i}>
              <input
                type="checkbox"
                checked={suite.sizes.includes(i)}
                onChange={() => toggle("sizes", i)}
              />
              {i}
            </label>
          ))}
        </div>
        <h3>Algorithms</h3>
        {presets.map(([name], i) => (
          <label key={name}>
            <input
              type="checkbox"
              disabled={suite.kind === 3 && presets[i]![1] === 8}
              checked={suite.algorithms.includes(i)}
              onChange={() => toggle("algorithms", i)}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <section>
        <div className="row">
          {running ? (
            <button className="outline" onClick={() => stop("Cancelled")}>
              Cancel benchmark
            </button>
          ) : (
            <button
              className="primary"
              disabled={!total || !suite.algorithms.length}
              onClick={start}
            >
              Run benchmark
            </button>
          )}
          <span role="status">
            {status} · {progress} / {total} maps
          </span>
        </div>
        <progress
          aria-label="Benchmark progress"
          max={total || 1}
          value={progress}
        />
        <p>
          Each search uses the same seeded maps with geometric 8-way moves and
          no corner cutting. Costs are compared with Dijkstra. Timings exclude
          map generation, tracing and rendering.
        </p>
        {groups.length > 0 ? (
          <>
            <div
              className="table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Benchmark results"
            >
              <table>
                <thead>
                  <tr>
                    <th>Algorithm</th>
                    <th>Grid</th>
                    <th>Expanded</th>
                    <th>Time (ms)</th>
                    <th>IQR (ms)</th>
                    <th>Cost / C*</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((row) => (
                    <tr key={row.size + row.algorithm}>
                      <th>{row.algorithm}</th>
                      <td>{row.size}²</td>
                      <td>
                        {fmt(row.expanded)}
                        <Bar
                          value={row.expanded / maxNodes}
                          color="var(--blue)"
                        />
                      </td>
                      <td>
                        {fmt(row.ms)}
                        <Bar value={row.ms / maxTime} color="var(--ok)" />
                      </td>
                      <td>{fmt(row.iqr)}</td>
                      <td>{fmt(row.ratio)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Medians across seeds. IQR measures the spread of per-map median
              times. Each bar scales to the largest value in its column.
            </p>
            <div className="row">
              <button className="outline" onClick={() => save(true)}>
                Export CSV
              </button>
              <button className="outline" onClick={() => save(false)}>
                Export JSON
              </button>
            </div>
          </>
        ) : (
          <div className="bench-empty">
            <ChartColumn />
            <h3>Compare search performance</h3>
            <p>
              Select at least one size and algorithm. Each result uses a warm-up
              and seven timed batches inside WebAssembly.
            </p>
          </div>
        )}
        <p>Closing this view stops the Worker and clears the results.</p>
      </section>
    </div>
  );
}
function Bar({ value, color }: { value: number; color: string }) {
  return (
    <svg viewBox="0 0 100 5" aria-hidden="true">
      <rect width="100" height="5" fill="var(--line)" rx="2" />
      <rect width={100 * value} height="5" rx="2" fill={color} />
    </svg>
  );
}
export function Benchmark() {
  return (
    <Modal
      label="Benchmark"
      button={
        <>
          <ChartColumn />
          Benchmark
        </>
      }
    >
      <Lab />
    </Modal>
  );
}
