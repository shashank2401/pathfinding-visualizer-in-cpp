// Emscripten 3.x imports createRequire even for its browser Worker branch.
export function createRequire() {
  return () => {
    throw Error("Node modules are unavailable in the Worker");
  };
}
