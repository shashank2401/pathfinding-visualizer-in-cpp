import { test, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import create from "../../src/wasm/pf_engine";
import { Engine, type Config } from "../../src/wasm/client";
const cli =
  process.env.PF_CLI_PATH || "../../build/native-release/apps/cli/pf_cli";
test("native and Wasm parity", async () => {
  const e = new Engine(
    await create({ wasmBinary: readFileSync("src/wasm/pf_engine.wasm") }),
  );
  const grid = {
    width: 20,
    height: 20,
    start: 0,
    goal: 399,
    cells: new Uint8Array(400).fill(1),
  };
  const config: Config = [2, 0, 8, 0, 1, 1, Math.SQRT2, 1];
  const native = JSON.parse(
    execFileSync(cli, {
      input: JSON.stringify({ ...grid, cells: [...grid.cells], config }),
    }).toString(),
  );
  const { events, path, ...metrics } = e.run({ id: 1, grid, config });
  expect(events.byteLength).toBe(metrics.count * 16);
  expect({ ...metrics, path: [...path] }).toEqual(native);
  e.close();
});
