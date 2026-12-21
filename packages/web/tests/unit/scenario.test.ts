import { expect, test } from "vitest";
import {
  capture,
  decode,
  encodeUrl,
  decodeUrl,
  parse,
  limit,
} from "../../src/engine/scenario";
import { experiment } from "../../src/components/Learn";
import { readFileSync } from "node:fs";
import create from "../../src/wasm/pf_engine";
import { Engine } from "../../src/wasm/client";
test("bounded scenario and link round trip", async () => {
  const scenario = capture(),
    url = await encodeUrl(scenario, "https://example.org/test/");
  expect(await decodeUrl(new URL(url).hash)).toEqual(scenario);
  expect(parse(JSON.stringify(scenario))).toEqual(scenario);
  for (const v of [
    { rle: [255, 0] },
    { rle: [0, 1] },
    { rle: [1] },
    { goal: scenario.start },
    { schemaVersion: 2 },
    { extra: true },
    { width: 999 },
  ])
    expect(() => decode({ ...scenario, ...v })).toThrow();
  expect(() => parse(" ".repeat(limit + 1))).toThrow();
  await expect(decodeUrl("#s=v2.abcd")).rejects.toThrow();
  const bytes = crypto.getRandomValues(new Uint8Array(65536));
  await expect(
    encodeUrl(
      {
        ...scenario,
        width: 256,
        height: 256,
        rle: [...bytes].flatMap((n) => [1, (n % 99) + 1]),
      },
      "https://example.org",
    ),
  ).rejects.toThrow(/4,000/);
});
test("all eight learning outcomes hold in Wasm", async () => {
  const engine = new Engine(
    await create({ wasmBinary: readFileSync("src/wasm/pf_engine.wasm") }),
  );
  for (let i = 0; i < 8; i++) {
    const { grid, config, other } = experiment(i);
    const a = engine.run({ id: 1, grid, config: other }),
      b = engine.run({ id: 2, grid, config });
    if ([0, 4].includes(i)) {
      expect(b.expanded).toBeLessThan(a.expanded);
      expect(b.cost).toBeCloseTo(a.cost, 9);
    }
    if (i === 1) expect(a.cost).toBeGreaterThan(b.cost);
    if (i === 2) expect(a.cost).toBeGreaterThan(b.cost);
    if (i === 3) {
      expect(a.path.length).toBe(0);
      expect(b.path.length).toBeGreaterThan(0);
    }
    if (i === 5) expect(b.expanded).toBeLessThan(a.expanded);
    if (i === 5 || i === 6) expect(b.cost).toBeGreaterThan(a.cost);
    if (i === 7) expect(a.path.length + b.path.length).toBe(0);
  }
  engine.close();
});
