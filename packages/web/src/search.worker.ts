import create from "./wasm/pf_engine";
import { Engine, type Request, type Generator } from "./wasm/client";
const start = performance.now();
const engine = new Engine(
  await create({
    locateFile: () => new URL("./wasm/pf_engine.wasm", import.meta.url).href,
  }),
);
self.onmessage = ({
  data,
}: MessageEvent<Request & { action: string; generator: Generator }>) => {
  const { id } = data;
  try {
    if (data.action === "check") {
      self.postMessage({ id, reason: engine.reason(data) });
      return;
    }
    if (data.action === "generate") {
      const cells = engine.generate(data, data.generator);
      self.postMessage({ id, cells }, { transfer: [cells.buffer] });
      return;
    }
    const trace = engine.run(data);
    const result = { ...trace, ...engine.benchmark() };
    self.postMessage(
      { id, result },
      { transfer: [result.events, result.path.buffer] },
    );
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
self.postMessage({ ready: true, boot: performance.now() - start });
