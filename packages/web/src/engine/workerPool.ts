import { update, read, commit } from "./editor";
import { player, KeyframeCache } from "./playback";
import type { Config } from "../wasm/client";
let worker: Worker;
let id = 0;
export function boot() {
  worker = new Worker(new URL("../search.worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onerror = (e) => {
    e.preventDefault();
    worker.terminate();
    update({
      ready: false,
      error: "Engine unavailable. Retry to reload WebAssembly.",
      busy: false,
    });
  };
  worker.onmessage = ({ data }) => {
    if (data.ready) {
      performance.mark("engine-ready", { detail: data.boot });
      update({ ready: true });
      check();
      return;
    }
    if (data.id !== id) return;
    update({ busy: false });
    if (data.error) {
      update({ error: data.error });
      return;
    }
    if (data.reason !== undefined) {
      update({ reason: data.reason });
      return;
    }
    const g = read().grid;
    if (data.cells) {
      commit({ ...g, cells: data.cells });
      return;
    }
    const r = data.result;
    if (r.status) {
      update({
        error:
          r.status === 5
            ? "Search expansion limit reached."
            : "Invalid search settings.",
      });
      return;
    }
    player.load([new KeyframeCache(r, g.cells.length, g.goal)]);
    player.play();
  };
}
function dispatch(action: string, config: Config) {
  const { grid, gen } = read();
  const cells = grid.cells.slice();
  worker.postMessage(
    { id: ++id, action, config, grid: { ...grid, cells }, generator: gen },
    [cells.buffer],
  );
}
export function check() {
  if (read().ready) dispatch("check", read().config);
}
export function reset() {
  id++;
  if (read().busy) {
    worker.terminate();
    update({ ready: false, busy: false });
    boot();
  }
  player.load([]);
}
export function run(action = "search") {
  reset();
  if (!read().ready) return;
  update({ busy: true, hint: false, error: "" });
  dispatch(action, read().config);
}
