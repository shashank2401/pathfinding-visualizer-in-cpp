import type { Result } from "../wasm/client";
export type Run = Result & { median: number; iqr: number };
export class KeyframeCache {
  state: Uint8Array;
  expandedAt: Uint32Array;
  view: DataView;
  frames: Uint8Array[] = [];
  cursor = 0;
  stride: number;
  goalStep = 0;
  maxH = 0;
  meeting = -1;
  meetingStep = 0;
  pathStep = 0;
  times = new Map<number, number[]>();
  constructor(
    public run: Run,
    n: number,
    goal: number,
  ) {
    run.estimates?.forEach((h) => {
      this.maxH = Math.max(this.maxH, h);
    });
    this.state = new Uint8Array(n);
    this.expandedAt = new Uint32Array(n);
    this.view = new DataView(run.events);
    this.stride = Math.max(
      n > 16384 ? 8192 : 2048,
      Math.ceil((run.count * n) / (4 * 1024 * 1024)),
    );
    for (let i = 0; i < run.count; i++) {
      if (i % this.stride === 0) this.frames.push(this.state.slice());
      const id = this.apply(i);
      if (this.type(i) === 2 && !this.expandedAt[id])
        this.expandedAt[id] = i + 1;
      const flags = this.view.getUint8(i * 16 + 5);
      if (flags & 128) {
        this.meeting = id;
        this.meetingStep = i + 1;
      }
      if (id === goal && !(flags & 1) && !this.goalStep) this.goalStep = i + 1;
      if (this.type(i) === 3 && !this.pathStep) this.pathStep = i + 1;
      const list = this.times.get(id);
      if (list) list.push(i);
      else this.times.set(id, [i]);
    }
    this.state.fill(0);
  }
  line() {
    return this.cursor
      ? this.view.getUint16((this.cursor - 1) * 16 + 6, true)
      : 0;
  }
  type(i: number) {
    return this.view.getUint8(i * 16 + 4);
  }
  cell(i: number) {
    return this.view.getUint32(i * 16, true);
  }
  apply(i: number) {
    const id = this.cell(i),
      type = this.type(i);
    if (type === 4) {
      if (!this.state[id]) this.state[id] = 6;
      return id;
    }
    let state = type < 2 ? 1 : type === 2 ? 2 : 3;
    if (type !== 3 && this.view.getUint8(i * 16 + 5) & 1) state += 3;
    this.state[id] = state;
    return id;
  }
  seek(t: number) {
    const frame = Math.min(Math.floor(t / this.stride), this.frames.length - 1);
    const redraw = t < this.cursor || t - this.cursor > this.stride;
    if (redraw) {
      this.state.set(this.frames[frame]!);
      this.cursor = frame * this.stride;
    }
    while (this.cursor < t) this.apply(this.cursor++);
    return redraw;
  }
  inspect(i: number) {
    const times = this.times.get(i)?.filter((t) => t < this.cursor);
    const step = times?.at(-1);
    if (step === undefined) return;
    const p = step * 16;
    return {
      step: step + 1,
      first: times![0]! + 1,
      expanded: (times!.find((t) => this.type(t) === 2) ?? -1) + 1,
      g: this.view.getFloat32(p + 8, true),
      h: this.view.getFloat32(p + 12, true),
      backward: !!(this.view.getUint8(p + 5) & 1),
      meeting: !!(this.view.getUint8(p + 5) & 128),
      parent: ["—", "↖", "↑", "↗", "←", "•", "→", "↙", "↓", "↘"][
        (this.view.getUint8(p + 5) >> 1) & 15
      ],
    };
  }
}
type Painter = (trace: KeyframeCache | undefined, from: number) => void;
class PlaybackController {
  traces: KeyframeCache[] = [];
  painters = new Map<number, Painter>();
  listeners = new Set<() => void>();
  playing = false;
  cursor = 0;
  total = 0;
  speed = 250;
  percent = false;
  private frame = 0;
  private lastHud = 0;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  notify() {
    this.listeners.forEach((fn) => fn());
  }
  load(traces: KeyframeCache[]) {
    this.pause();
    this.traces = traces;
    this.total = Math.max(0, ...traces.map((t) => t.run.count));
    this.cursor = 0;
    this.seek(0, true);
  }
  seek(value: number, reset = false, animate = false) {
    this.cursor = Math.max(0, Math.min(this.total, Math.round(value)));
    // Resolve all cursors first so Diff uses a single synchronized snapshot.
    const starts = this.traces.map((trace) => {
      const from = trace.cursor;
      const t = this.percent
        ? Math.round((this.cursor * trace.run.count) / this.total)
        : Math.min(this.cursor, trace.run.count);
      const redraw = trace.seek(t);
      return reset || redraw ? -1 : from;
    });
    this.painters.forEach((draw, i) => draw(this.traces[i], starts[i] ?? -1));
    if (this.cursor === this.total) this.playing = false;
    if (!animate || !this.playing || performance.now() - this.lastHud > 70) {
      this.lastHud = performance.now();
      this.notify();
    }
  }
  pause() {
    cancelAnimationFrame(this.frame);
    this.playing = false;
    this.notify();
  }
  play() {
    if (!this.total) return;
    if (this.cursor === this.total) this.seek(0);
    this.playing = true;
    this.notify();
    let frames = 0,
      work = 0;
    let last = performance.now(),
      fraction = 0;
    const tick = (now: number) => {
      if (!this.playing) return;
      fraction += (Math.max(0, Math.min(100, now - last)) * this.speed) / 1000;
      last = now;
      const count = this.speed > 50000 ? this.total : Math.floor(fraction);
      fraction %= 1;
      if (count) {
        const before = performance.now();
        this.seek(this.cursor + count, false, true);
        work += performance.now() - before;
        if (++frames % 60 === 0) {
          performance.clearMarks("playback-work");
          performance.mark("playback-work", { detail: work / frames });
        }
      }
      if (this.playing) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
}
export const player = new PlaybackController();
