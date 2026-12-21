import { test, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import create from "../../src/wasm/pf_engine";
import { Engine, type Config } from "../../src/wasm/client";
const cli =
  process.env.PF_CLI_PATH || "../../build/native-release/apps/cli/pf_cli";
import type { Request, Generator } from "../../src/wasm/client";
const boot = async () =>
  new Engine(
    await create({ wasmBinary: readFileSync("src/wasm/pf_engine.wasm") }),
  );
const scenario = (
  size: number,
  config: Config = [2, 0, 8, 0, 1, 1, Math.SQRT2, 1],
): Request => ({
  id: 0,
  grid: {
    width: size,
    height: size,
    start: 0,
    goal: size * size - 1,
    cells: new Uint8Array(size * size).fill(1),
  },
  config,
});
function native({ grid, config }: Request, options: object = {}) {
  return JSON.parse(
    execFileSync(cli, {
      input: JSON.stringify({
        ...grid,
        cells: [...grid.cells],
        config,
        ...options,
      }),
    }).toString(),
  );
}
test("80 native and Wasm scenarios including generated terrain", async () => {
  const e = await boot();
  for (let i = 0; i < 80; i++) {
    const req = scenario(10 + i, [
      i % 8,
      i % 5,
      i % 3 ? 8 : 4,
      Math.floor(i / 3) % 3,
      i % 3,
      1,
      [1, Math.SQRT2, 0.6, 2.1][i % 4]!,
      i % 8 === 5 ? 2 : 1,
    ]);
    const gen: Generator = [
      i % 7,
      String(1234567890123456789n + BigInt(i)),
      35,
      10,
      i % 2 === 1,
      i % 3 === 1,
    ];
    const cells = e.generate(req, gen);
    expect([...cells]).toEqual(native(req, { generator: gen, mapOnly: true }));
    req.grid.cells = cells;
    if (i % 10 === 0) {
      cells[1] = cells[req.grid.width] = cells[req.grid.width + 1] = 0;
    }
    const { events, path, ...metrics } = e.run(req);
    expect(events.byteLength).toBe(metrics.count * 16);
    expect({ ...metrics, path: [...path] }).toEqual(native(req));
    expect(metrics.reason).toBe(e.reason(req));
  }
  e.close();
}, 30000);
test("detachment, malformed inputs and 1000 runs on one context", async () => {
  const e = await boot();
  const small = e.run(scenario(20));
  const before = e.m.HEAPU8.buffer;
  const reserve = e.m._pf_alloc(before.byteLength - 4 * 1024 * 1024);
  const large = e.run(scenario(256));
  expect(before.byteLength).toBe(0);
  e.m._pf_free(reserve);
  expect(large.path.at(-1)).toBe(65535);
  expect(small.path.at(-1)).toBe(399);
  expect(
    new DataView(small.events).getUint32(small.events.byteLength - 16, true),
  ).toBe(399);
  for (const n of [0, 1000])
    expect(() => e.run(scenario(n))).toThrow("Invalid grid");
  for (const x of [-1, NaN, Infinity, 0]) {
    const req = scenario(10);
    req.config[5] = x;
    expect(e.run(req).status).toBe(4);
  }
  for (let i = 0; i < 5; i++) {
    const req = scenario(10);
    req.config[i] = 99;
    expect(e.run(req).status).toBe(4);
  }
  const size = e.m.HEAPU8.byteLength;
  for (let i = 0; i < 1000; i++)
    expect(e.run(scenario(5 + (i % 48))).status).toBe(0);
  expect(e.m.HEAPU8.byteLength).toBe(size);
  e.close();
}, 30000);
test("warm-up and seven pure compute samples", async () => {
  const e = await boot();
  for (const size of [100, 256]) {
    const req = scenario(size, [3, 0, 8, 0, 1, 1, Math.SQRT2, 1]);
    req.grid.cells = e.generate(req, [
      size === 100 ? 1 : 3,
      "42",
      25,
      0,
      false,
      true,
    ]);
    e.configure(req);
    console.log(
      size,
      "native ms",
      native(req, { benchmark: true }),
      "Wasm ms",
      e.benchmark(),
    );
  }
  e.close();
});
test("route parity preserves leg costs, nearest target and blocked combinations", async () => {
  const e = await boot();
  for (const nearest of [false, true]) {
    for (const algorithm of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const req = scenario(20);
      req.grid.stops = [39, 63, 344];
      req.grid.nearest = nearest;
      req.config[0] = algorithm;
      req.grid.cells[39] = 12;
      const { path, events, ...metrics } = e.run(req);
      expect({ ...metrics, path: [...path] }).toEqual(native(req));
      expect(metrics.status).toBe(nearest && algorithm >= 6 ? 4 : 0);
      expect(metrics.legs.length).toBe(nearest ? 0 : 4);
      expect(events.byteLength).toBe(16 * metrics.count);
    }
  }
  e.close();
});
test("jump rays preserve native costs and adjacent path cells across Wasm", async () => {
  const e = await boot();
  for (let i = 0; i < 42; i++) {
    const req = scenario(11 + i, [
      8,
      0,
      8,
      0,
      1,
      1,
      [1, Math.SQRT2, 2][i % 3]!,
      1,
    ]);
    const generator: Generator = [
      [0, 1, 2, 4, 5, 6][i % 6]!,
      String(i),
      24,
      0,
      false,
      true,
    ];
    req.grid.cells = e.generate(req, generator);
    const { path, events, ...metrics } = e.run(req);
    expect({ ...metrics, path: [...path] }).toEqual(native(req));
    expect(metrics.status).toBe(0);
    expect(events.byteLength).toBe(metrics.count * 16);
  }
  e.close();
}, 30000);
