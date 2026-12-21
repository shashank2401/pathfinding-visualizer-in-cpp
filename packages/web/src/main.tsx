import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import type { Result } from "./wasm/client";
import "./style.css";
const worker = new Worker(new URL("./search.worker.ts", import.meta.url), {
  type: "module",
});
const cells = new Uint8Array(400).fill(1);
function App() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [label, setLabel] = useState("Loading");
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    function paint(i: number, color: string) {
      ctx.fillStyle = color;
      ctx.fillRect((i % 20) * 24, Math.floor(i / 20) * 24, 23, 23);
    }
    cells.forEach((v, i) => paint(i, v ? "#eee" : "#222"));
    worker.onmessage = ({ data }) => {
      if (data.ready) {
        setLabel("Ready");
        return;
      }
      const r: Result = data.result;
      const events = new DataView(r.events);
      for (let i = 0; i < r.count; i++)
        paint(events.getUint32(i * 16, true), "#abe");
      r.path.forEach((i) => paint(i, "#fc0"));
      setLabel(r.path.length ? "Cost " + r.cost : "No Path Found");
    };
  }, []);
  return (
    <main className="p-8">
      <h1>Pathfinding Visualizer</h1>
      <canvas
        ref={ref}
        width={480}
        height={480}
        onClick={(e) => {
          const { offsetX: x, offsetY: y } = e.nativeEvent;
          const i = Math.floor(y / 24) * 20 + Math.floor(x / 24);
          if (i > 0 && i < 399) {
            cells[i] = 1 - cells[i]!;
            const ctx = e.currentTarget.getContext("2d")!;
            ctx.fillStyle = cells[i] ? "#eee" : "#222";
            ctx.fillRect((i % 20) * 24, Math.floor(i / 20) * 24, 23, 23);
          }
        }}
      />
      <button
        onClick={() =>
          worker.postMessage({
            id: 1,
            grid: { width: 20, height: 20, start: 0, goal: 399, cells },
            config: [2, 0, 8, 0, 1, 1, Math.SQRT2, 1],
          })
        }
      >
        Run Dijkstra
      </button>
      <p>{label}</p>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
