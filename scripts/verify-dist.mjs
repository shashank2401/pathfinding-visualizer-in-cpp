import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";

const dist = new URL("../packages/web/dist/", import.meta.url);
const read = (path) => readFileSync(new URL(path, dist));
const base = "/pathfinding-visualizer-in-cpp/";
const index = read("index.html").toString();
const assets = readdirSync(new URL("assets/", dist));
for (const extension of [".css", ".js", ".wasm", ".woff2"]) {
  assert(
    assets.some((asset) => asset.endsWith(extension)),
    "Missing " + extension,
  );
}
for (const [, url] of index.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (url.startsWith("data:")) continue;
  assert(url.startsWith(base), url);
  read(url.slice(base.length));
}
const worker = assets.find((asset) => asset.startsWith("search.worker-"));
const binary = assets.find((asset) => asset.endsWith(".wasm"));
const wasm = read("assets/" + binary);
const js = read("assets/" + worker);
assert(WebAssembly.validate(wasm));
assert(js.toString().includes(binary));
const bytes = gzipSync(wasm).length + gzipSync(js).length;
console.log("Worker and Wasm gzip bytes", bytes);
if (bytes > 250000) console.warn("Wasm bundle exceeds 250 KB target");
