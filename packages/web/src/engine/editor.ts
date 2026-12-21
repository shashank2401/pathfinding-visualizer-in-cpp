import { create } from "zustand";
import type { Grid, Config, Generator } from "../wasm/client";
export type Tool =
  "Wall" | "Weight" | "Erase" | "Start" | "Goal" | "Pan" | "Inspect";
export const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));
export function blank(width = 40, height = 25): Grid {
  const start = Math.floor(height * 0.4) * width + Math.floor(width * 0.15);
  return {
    width,
    height,
    start,
    goal: width * height - 1 - start,
    cells: new Uint8Array(width * height).fill(1),
  };
}
export function resize(g: Grid, w: number, h: number) {
  const next = blank(w, h);
  for (let y = 0; y < Math.min(g.height, h); y++)
    next.cells.set(
      g.cells.subarray(y * g.width, y * g.width + Math.min(g.width, w)),
      y * w,
    );
  const move = (i: number) =>
    Math.min(i % g.width, w - 1) + Math.min(Math.floor(i / g.width), h - 1) * w;
  next.start = move(g.start);
  next.goal = move(g.goal);
  if (next.goal === next.start)
    next.goal = next.start === w * h - 1 ? 0 : w * h - 1;
  next.cells[next.start] ||= 1;
  next.cells[next.goal] ||= 1;
  const stops = g.stops
    ?.filter((i) => i % g.width < w && Math.floor(i / g.width) < h)
    .map(move)
    .filter((i) => i !== next.start && i !== next.goal);
  if (stops?.length) {
    next.stops = stops;
    next.nearest = !!g.nearest;
  }
  return next;
}
export function stroke(
  g: Grid,
  from: number,
  to: number,
  tool: Tool,
  size: number,
  weight: number,
) {
  if (tool === "Start" || tool === "Goal") {
    const key = tool === "Start" ? "start" : "goal";
    if (
      g.cells[to] &&
      !g.stops?.includes(to) &&
      to !== g[tool === "Start" ? "goal" : "start"]
    )
      g[key] = to;
    return;
  }
  if (tool === "Pan" || tool === "Inspect") return;
  let x = from % g.width,
    y = Math.floor(from / g.width);
  const tx = to % g.width,
    ty = Math.floor(to / g.width);
  const dx = Math.abs(tx - x),
    dy = -Math.abs(ty - y),
    offset = Math.floor((size - 1) / 2);
  let err = dx + dy;
  for (;;) {
    for (let a = x - offset; a < x - offset + size; a++)
      for (let b = y - offset; b < y - offset + size; b++) {
        const i = b * g.width + a;
        if (
          a >= 0 &&
          a < g.width &&
          b >= 0 &&
          b < g.height &&
          i !== g.start &&
          !g.stops?.includes(i) &&
          i !== g.goal
        )
          g.cells[i] = tool === "Wall" ? 0 : tool === "Erase" ? 1 : weight;
      }
    if (x === tx && y === ty) break;
    const e = 2 * err;
    if (e >= dy) {
      err += dy;
      x += x < tx ? 1 : -1;
    }
    if (e <= dx) {
      err += dx;
      y += y < ty ? 1 : -1;
    }
  }
}
export class History {
  past: Grid[] = [];
  future: Grid[] = [];
  commit(old: Grid) {
    this.past.push(old);
    if (this.past.length > 100) this.past.shift();
    this.future = [];
  }
  undo(g: Grid) {
    const old = this.past.pop();
    if (old) this.future.push(g);
    return old ?? g;
  }
  redo(g: Grid) {
    const next = this.future.pop();
    if (next) this.past.push(g);
    return next ?? g;
  }
}
export const history = new History();
export const defaults: Config = [3, 0, 8, 0, 1, 1, Math.SQRT2, 1];
export const fit = { zoom: 1, x: 0, y: 0 };
export const useLab = create(() => ({
  grid: blank(),
  tool: "Wall" as Tool,
  size: 1,
  weight: 5,
  dark: false,
  view: fit,
  config: defaults,
  compare: false,
  other: [2, 0, 8, 0, 1, 1, Math.SQRT2, 1] as Config,
  otherReason: -1,
  extra: [] as Config[],
  extraReasons: [-1, -1],
  diff: false,
  heat: false,
  live: false,
  labels: false,
  percent: false,
  lesson: "",
  gen: [0, "482910", 25, 0, false, true] as Generator,
  speed: 250,
  hint: true,
  hover: -1,
  pin: -1,
  revision: 0,
  ready: false,
  busy: false,
  error: "",
  reason: -1,
}));
export const update = useLab.setState,
  read = useLab.getState;
export function commit(grid: Grid, original = read().grid) {
  history.commit(original);
  update({
    grid,
    revision: read().revision + 1,
    hint: false,
    pin: -1,
    hover: -1,
    lesson: "",
  });
}
export function travel(redo = false) {
  const s = read();
  update({
    grid: redo ? history.redo(s.grid) : history.undo(s.grid),
    revision: s.revision + 1,
    lesson: "",
    pin: -1,
    hover: -1,
    view: fit,
  });
}

type State = ReturnType<typeof read>;
export function paneConfig(s: State, i: number) {
  return !s.compare || i === 1
    ? s.config
    : i === 0
      ? s.other
      : (s.extra[i - 2] ?? s.config);
}
export function configurations(s = read()) {
  return s.compare ? [s.other, s.config, ...s.extra] : [s.config];
}
export function changePane(i: number, config: Config) {
  const s = read();
  if (!s.compare || i === 1) update({ config, lesson: "" });
  else if (!i) update({ other: config, lesson: "" });
  else update({ extra: s.extra.map((c, j) => (j === i - 2 ? config : c)) });
}
export function changeCount(four: boolean) {
  const c = read().config;
  const extras: Config[] = [4, 7].map((algorithm) => {
    const next: Config = [...c];
    next[0] = algorithm;
    next[7] = 1;
    return next;
  });
  update({
    extra: four ? extras : [],
    extraReasons: [-1, -1],
    diff: false,
    lesson: "",
  });
}
