import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import create from "../../src/wasm/pf_engine";
import { Engine } from "../../src/wasm/client";
import { bench, aggregate, csv, type Sample } from "../../src/engine/suite";
test("batch data uses the same optimal reference even when Dijkstra isn't selected", async () => {
  const e = new Engine(
    await create({ wasmBinary: readFileSync("src/wasm/pf_engine.wasm") }),
  );
  const raw: Sample[] = [];
  bench(
    e,
    { algorithms: [1, 5, 8], base: 1337, count: 3, sizes: [15, 30], kind: 3 },
    (rows) => raw.push(...rows),
  );
  e.close();
  expect(raw).toHaveLength(18);
  for (const row of raw) {
    expect(row.ratio).toBeGreaterThanOrEqual(1 - 1e-9);
    if (row.guaranteed) expect(row.ratio).toBeCloseTo(1, 9);
  }
  const groups = aggregate(raw);
  expect(groups).toHaveLength(6);
  expect(csv(raw).split("\r\n")).toHaveLength(19);
  const [summary] = aggregate(
    [1, 3, 7, 13].map((medianMs) => ({ ...raw[0]!, medianMs })),
  );
  expect(summary!.ms).toBe(5);
  expect(summary!.iqr).toBe(6);
});
