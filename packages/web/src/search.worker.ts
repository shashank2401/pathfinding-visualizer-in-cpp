import create from "./wasm/pf_engine";
import { Engine, type Request } from "./wasm/client";
const engine = new Engine(
  await create({
    locateFile: () => new URL("./wasm/pf_engine.wasm", import.meta.url).href,
  }),
);
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const result = engine.run(data);
  self.postMessage(
    { id: data.id, result },
    { transfer: [result.events, result.path.buffer] },
  );
};
self.postMessage({ ready: true });
