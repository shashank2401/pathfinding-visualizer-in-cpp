import type { Module } from "./pf_engine";
export type Grid = {
  width: number;
  height: number;
  start: number;
  goal: number;
  cells: Uint8Array;
  stops?: number[];
  nearest?: boolean;
};
export type Config = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
export type Generator = [
  kind: number,
  seed: string,
  density: number,
  braid: number,
  ridges: boolean,
  solvable: boolean,
];
export type Request = { grid: Grid; config: Config; id: number };
export class Engine {
  p: number;
  copyMs = 0;
  constructor(public m: Module) {
    this.p = m._pf_create_context();
  }
  close() {
    this.m._pf_destroy_context(this.p);
  }
  configure({ grid: g, config }: Request) {
    const m = this.m;
    const at = m._pf_configure(
      this.p,
      g.width,
      g.height,
      g.start,
      g.goal,
      ...config,
    );
    if (!at || g.cells.length !== g.width * g.height)
      throw Error("Invalid grid");
    m.HEAPU8.set(g.cells, at);
    if (g.stops?.length) {
      const ptr = m._pf_stops(this.p, g.stops.length, Number(!!g.nearest));
      if (!ptr) throw Error("Invalid stops");
      new Uint32Array(m.HEAPU8.buffer, ptr, g.stops.length).set(g.stops);
    }
  }
  generate(
    req: Request,
    [kind, seed, density, braid, ridges, solvable]: Generator,
  ) {
    this.configure(req);
    const n = BigInt(seed);
    const at = this.m._pf_generate_map(
      this.p,
      kind,
      Number(n & 0xffffffffn),
      Number(n >> 32n),
      density,
      braid,
      +ridges,
      +solvable,
    );
    if (!at) throw Error("Invalid generator options");
    return this.m.HEAPU8.slice(at, at + req.grid.cells.length);
  }
  reason(req: Request) {
    this.configure(req);
    return this.m._pf_optimality(this.p);
  }
  benchmark() {
    const i = this.m._pf_run_benchmark(this.p) / 8;
    return { median: this.m.HEAPF64[i]!, iqr: this.m.HEAPF64[i + 1]! };
  }
  run(req: Request, teaching = false) {
    this.configure(req);
    const m = this.m;
    const i = m._pf_run_search(this.p) / 8;
    const start = performance.now();
    // A growing heap invalidates every pre-search view.
    const get = (offset: number) => m.HEAPF64[i + offset]!;
    const copy = (offset: number, size: number) =>
      m.HEAPU8.slice(get(offset), get(offset) + size).buffer;
    const result = {
      ...(teaching && get(12)
        ? { estimates: new Float32Array(copy(11, get(12) * 4)) }
        : {}),
      legs: Array.from(m.HEAPF64.subarray(get(13) / 8, get(13) / 8 + get(14))),
      status: get(0),
      reason: get(10),
      cost: get(1),
      expanded: get(2),
      discovered: get(3),
      peak: get(4),
      truncated: !!get(5),
      path: new Uint32Array(copy(7, get(6) * 4)),
      count: get(8),
      events: copy(9, get(8) * 16),
    };
    this.copyMs = performance.now() - start;
    return result;
  }
}
export type Result = ReturnType<Engine["run"]>;
