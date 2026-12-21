import { bench, type Suite } from "./engine/suite";
import create from "./wasm/pf_engine";
import { Engine, type Request, type Generator } from "./wasm/client";
const start = performance.now();
const loading = create({
  locateFile: () => new URL("./wasm/pf_engine.wasm", import.meta.url).href,
}).then((module) => new Engine(module));
self.onmessage = async ({
  data,
}: MessageEvent<
  Request & { action: string; generator: Generator; suite: Suite }
>) => {
  const { id } = data;
  try {
    const engine = await loading;
    if (data.action === "suite") {
      bench(engine, data.suite, (rows) => self.postMessage({ id, rows }));
      return;
    }
    if (data.action === "check") {
      self.postMessage({ id, reason: engine.reason(data) });
      return;
    }
    if (data.action === "generate") {
      const cells = engine.generate(data, data.generator);
      self.postMessage({ id, cells }, { transfer: [cells.buffer] });
      return;
    }
    const trace = engine.run(data, true);
    const result = { ...trace, ...engine.benchmark() };
    self.postMessage(
      {
        id,
        result,
        heap: engine.m.HEAPU8.byteLength,
        copy: engine.copyMs,
        sent: performance.timeOrigin + performance.now(),
      },
      {
        transfer: [
          result.events,
          result.path.buffer,
          ...(result.estimates ? [result.estimates.buffer] : []),
        ],
      },
    );
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
loading.then(
  () => self.postMessage({ ready: true, boot: performance.now() - start }),
  () => self.postMessage({ bootError: true }),
);
