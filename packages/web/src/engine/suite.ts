import type { Engine, Generator, Config } from "../wasm/client";
export const mapNames = [
  "Random walls",
  "Backtracking maze",
  "Division maze",
  "Weighted terrain",
  "Prim’s maze",
  "Kruskal’s maze",
  "Cellular caves",
];
export const presets: [string, number, number, number][] = [
  ["Dijkstra", 2, 0, 1],
  ["A* Octile", 3, 0, 1],
  ["A* Chebyshev", 3, 3, 1],
  ["Weighted A* ×1.5", 5, 0, 1.5],
  ["Greedy", 4, 0, 1],
  ["BFS", 0, 0, 1],
  ["DFS", 1, 0, 1],
  ["Bi-BFS", 6, 0, 1],
  ["Bi-Dijkstra", 7, 0, 1],
  ["JPS", 8, 0, 1],
];
export interface Suite {
  algorithms: number[];
  sizes: number[];
  base: number;
  count: number;
  kind: number;
}
export interface Sample {
  map: string;
  size: number;
  seed: number;
  algorithm: string;
  cost: number | null;
  ratio: number | null;
  expanded: number;
  discovered: number;
  peak: number;
  steps: number | null;
  medianMs: number;
  iqrMs: number;
  guaranteed: boolean;
}
export function bench(
  engine: Engine,
  suite: Suite,
  report: (rows: Sample[]) => void,
) {
  const config: Config = [2, 0, 8, 0, 1, 1, Math.SQRT2, 1];
  for (const size of suite.sizes) {
    const grid = {
      width: size,
      height: size,
      start: 0,
      goal: size * size - 1,
      cells: new Uint8Array(size * size).fill(1),
    };
    for (let i = 0; i < suite.count; i++) {
      const seed = suite.base + i;
      const gen: Generator = [suite.kind, String(seed), 25, 0, false, true];
      grid.cells = engine.generate({ grid, config, id: 0 }, gen);
      const rows: Sample[] = [];
      // Dijkstra supplies C* on this exact grid even when omitted from the chart.
      let reference: number | null = null;
      for (const index of new Set([0, ...suite.algorithms])) {
        const [algorithm, kind, h, weight] = presets[index]!;
        const options: Config = [...config];
        options[0] = kind;
        options[1] = h;
        options[7] = weight;
        const request = { grid, config: options, id: 0 };
        const r = engine.run(request);
        if (r.status) throw Error("Search exceeded its budget");
        const cost = r.path.length ? r.cost : null;
        if (index === 0) reference = cost;
        if (!suite.algorithms.includes(index)) continue;
        const timing = engine.benchmark();
        rows.push({
          map: mapNames[suite.kind]!,
          size,
          seed,
          algorithm,
          cost,
          ratio: reference && cost !== null ? cost / reference : null,
          expanded: r.expanded,
          discovered: r.discovered,
          peak: r.peak,
          steps: r.path.length ? r.path.length - 1 : null,
          medianMs: timing.median,
          iqrMs: timing.iqr,
          guaranteed: r.reason === 0,
        });
      }
      report(rows);
    }
  }
}
function quantile(numbers: number[], fraction = 0.5) {
  const list = [...numbers].sort((a, b) => a - b);
  const k = (list.length - 1) * fraction,
    l = Math.floor(k),
    t = k - l;
  return list[l]! * (1 - t) + list[Math.ceil(k)]! * t;
}
export function aggregate(rows: Sample[]) {
  const groups = new Map<string, Sample[]>();
  for (const row of rows) {
    const key = row.size + "-" + row.algorithm;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return [...groups.values()].map((list) => {
    const times = list.map((row) => row.medianMs),
      ratios = list.flatMap((row) => (row.ratio === null ? [] : [row.ratio]));
    const { size, algorithm } = list[0]!;
    return {
      size,
      algorithm,
      expanded: quantile(list.map((row) => row.expanded)),
      ms: quantile(times),
      iqr: quantile(times, 0.75) - quantile(times, 0.25),
      ratio: ratios.length ? quantile(ratios) : undefined,
    };
  });
}
export function csv(rows: Sample[]) {
  const keys = Object.keys(rows[0]!) as (keyof Sample)[];
  const field = (v: unknown) =>
    '"' + String(v ?? "").replaceAll('"', '""') + '"';
  return [
    keys.join(","),
    ...rows.map((row) => keys.map((key) => field(row[key])).join(",")),
  ].join("\r\n");
}
