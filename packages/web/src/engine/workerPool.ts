import { update, read, commit, configurations } from "./editor";
import { player, KeyframeCache, type Run } from "./playback";
import type { Config } from "../wasm/client";

const pool: Worker[] = [];
let id = 0;
let results: Run[] = [];
let retries = 0;
let pending: string | undefined;
// Keep one endpoint search in flight and coalesce pointer moves to the latest grid.
let preview: ReturnType<typeof read>["grid"] | undefined;
export function liveSearch() {
  const { live, grid, compare, busy, ready } = read();
  if (
    preview ||
    !live ||
    compare ||
    busy ||
    !ready ||
    grid.width > 100 ||
    grid.height > 100
  )
    return;
  send("preview");
  preview = grid;
}
export function boot() {
  pending = undefined;
  pool.forEach((w) => w.terminate());
  pool.length = 0;
  update({ ready: false, busy: false });
  spawn(0);
}
function failed() {
  pending = undefined;
  update({
    error:
      "Engine interrupted. The grid is preserved. Retry to reload WebAssembly.",
    busy: false,
    ready: false,
  });
  if (++retries <= 1) boot();
}
function spawn(pane: number) {
  const worker = new Worker(new URL("../search.worker.ts", import.meta.url), {
    type: "module",
  });
  pool[pane] = worker;
  worker.onerror = (e) => {
    e.preventDefault();
    if (pool[pane] === worker) failed();
  };
  worker.onmessage = ({ data }) => {
    if (pool[pane] !== worker) return;
    if (data.bootError) {
      failed();
      return;
    }
    if (data.ready) {
      performance.clearMarks("engine-ready");
      performance.mark("engine-ready", { detail: data.boot });
      if (!pane) {
        update({ ready: true });
        if (pending) {
          const action = pending;
          pending = undefined;
          run(action);
        } else {
          check();
        }
      }
      return;
    }
    if (data.id !== id) return;
    if (data.error) {
      failed();
      return;
    }
    if (data.reason !== undefined) {
      if (pane >= 2)
        update({
          extraReasons: read().extraReasons.map((r, i) =>
            i === pane - 2 ? data.reason : r,
          ),
        });
      else
        update({
          [read().compare && !pane ? "otherReason" : "reason"]: data.reason,
        });
      return;
    }
    const g = read().grid;
    if (data.cells) {
      update({ busy: false });
      commit({ ...g, cells: data.cells, stops: [], nearest: false });
      return;
    }
    const instant = !!preview;
    if (preview) {
      const stale = g !== preview;
      preview = undefined;
      if (stale) {
        liveSearch();
        return;
      }
    }
    const r: Run = data.result;
    const name = "worker-transfer-" + pane;
    performance.clearMarks(name);
    performance.mark(name, {
      detail: {
        events: r.count,
        heap: data.heap,
        copyAndHandoffMs:
          performance.timeOrigin + performance.now() - data.sent + data.copy,
      },
    });

    if (r.status) {
      id++;
      update({
        busy: false,
        error:
          r.status === 5
            ? "Search expansion limit reached."
            : configurations()[pane]?.[0] === 8
              ? "JPS requires a single goal, no waypoints, unit terrain, 8-way moves, strict corners and supported costs. Check settings."
              : "Invalid search settings.",
      });
      return;
    }
    results[pane] = r;
    const count = configurations().length;
    if (results.filter(Boolean).length !== count) return;
    retries = 0;
    update({
      busy: false,
      reason: results[read().compare ? 1 : 0]!.reason,
      extraReasons: results.slice(2).map((r) => r.reason),
      otherReason: results[0]!.reason,
    });
    player.load(
      results.map(
        (result) =>
          new KeyframeCache(
            result,
            g.cells.length,
            result.path.at(-1) ?? g.goal,
          ),
      ),
    );
    if (instant) player.seek(player.total);
    else player.play();
  };
}
function dispatch(pane: number, action: string, config: Config) {
  const { grid, gen } = read();
  const cells = grid.cells.slice();
  if (!pool[pane]) spawn(pane);
  pool[pane]!.postMessage(
    {
      id,
      action,
      config,
      grid: {
        ...grid,
        cells,
        ...(action === "generate" ? { stops: [], nearest: false } : {}),
      },
      generator: gen,
    },
    [cells.buffer],
  );
}
function send(action: string) {
  preview = undefined;
  const configs = configurations();
  id++;
  results = [];
  if (action === "generate") {
    const config: Config = [...read().config];
    config[0] = 0;
    dispatch(0, action, config);
  } else {
    while (pool.length > configs.length) pool.pop()!.terminate();
    configs.forEach((config, i) => dispatch(i, action, config));
  }
}
export function check() {
  if (read().ready && !read().busy) send("check");
}
export function reset() {
  pending = undefined;
  preview = undefined;
  id++;
  if (read().busy) boot();
  results = [];
  player.load([]);
}
export function run(action = "search") {
  if (
    action === "search" &&
    read().grid.nearest &&
    configurations().some((c) => c[0] >= 6)
  ) {
    update({
      error:
        "Nearest-goal search requires a single-front algorithm in every pane. Choose A* or Dijkstra.",
    });
    return;
  }
  reset();
  if (!read().ready) {
    pending = action;
    return;
  }
  update({ busy: true, hint: false, error: "" });
  send(action);
}
