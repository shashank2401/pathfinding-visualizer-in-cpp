// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { axe } from "vitest-axe";
import { test, expect } from "vitest";
import { History, blank, stroke, resize } from "../../src/engine/editor";
import { KeyframeCache } from "../../src/engine/playback";
import { Settings, Inspector, Results } from "../../src/components/Controls";
test("100 strokes, resize and history round trip", () => {
  let g = blank();
  const h = new History();
  const original = g;
  for (let i = 0; i < 100; i++) {
    h.commit(g);
    g = { ...g, cells: g.cells.slice() };
    stroke(g, i, i + 400, "Wall", 1, 5);
  }
  const final = g;
  expect(g.cells[g.start]).toBe(1);
  expect(g.cells[40]).toBe(0);
  for (let i = 0; i < 100; i++) g = h.undo(g);
  expect(g).toEqual(original);
  for (let i = 0; i < 100; i++) g = h.redo(g);
  expect(g).toEqual(final);
  const small = resize(g, 5, 5);
  expect(small.start).not.toBe(small.goal);
  expect(small.cells[small.start]).toBe(1);
  stroke(small, 0, 1, "Erase", 1, 1);
  expect(small.cells[0]).toBe(1);
});
test("200k-event random scrubs match sequential replay", () => {
  const count = 200000,
    n = 30000,
    events = new ArrayBuffer(count * 16),
    view = new DataView(events);
  for (let i = 0; i < count; i++) {
    view.setUint32(i * 16, (i * 23) % n, true);
    view.setUint8(i * 16 + 4, i % 4);
  }
  const cache = new KeyframeCache(
    {
      count,
      events,
      path: new Uint32Array(),
      median: 0,
      iqr: 0,
      expanded: 0,
      discovered: 0,
      peak: 0,
      status: 0,
      legs: [],
      reason: 0,
      cost: 0,
      truncated: false,
    },
    n,
    1,
  );
  let elapsed = 0;
  for (const t of [
    count,
    0,
    2048,
    8192,
    ...Array.from({ length: 50 }, (_, i) => (i * 73939) % count),
  ]) {
    const state = new Uint8Array(n);
    for (let j = 0; j < t; j++) state[(j * 23) % n] = Math.max(1, j % 4);
    const start = performance.now();
    cache.seek(t);
    elapsed += performance.now() - start;
    expect(state.every((v, i) => v === cache.state[i])).toBe(true);
  }
  console.log("mean seek ms", elapsed / 54);
});
test("settings, metrics and inspector have accessible controls", async () => {
  const { container } = render(
    <main>
      <Settings />
      <Results />
      <Inspector />
    </main>,
  );
  expect(
    (await axe(container, { rules: { "color-contrast": { enabled: false } } }))
      .violations,
  ).toEqual([]);
});
