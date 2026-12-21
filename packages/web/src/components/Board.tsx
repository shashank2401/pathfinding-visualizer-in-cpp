import { useLayoutEffect, useRef, useEffect } from "react";
import {
  useLab,
  read,
  update,
  commit,
  stroke,
  clamp,
  type Tool,
} from "../engine/editor";
import type { Grid } from "../wasm/client";
import { cellAt, renderer, zoom } from "../engine/renderer";
import { reset, liveSearch } from "../engine/workerPool";
type Drag = { tool: Tool; original: Grid; last: number; x: number; y: number };
export function Board({ pane = 0 }: { pane?: number }) {
  const el = useRef<HTMLDivElement>(null),
    drag = useRef<Drag | null>(null),
    pan = useRef(false);
  const points = useRef(new Map<number, [number, number]>()).current;
  const grid = useLab((s) => s.grid),
    view = useLab((s) => s.view),
    labels = useLab((s) => s.labels),
    heat = useLab((s) => s.heat),
    diff = useLab((s) => s.diff),
    dark = useLab((s) => s.dark);
  const tool = useLab((s) => s.tool);
  useLayoutEffect(() => {
    const element = el.current!;
    let dispose = renderer(element, pane);
    const observer = new ResizeObserver(() => {
      dispose();
      dispose = renderer(element, pane);
    });
    observer.observe(element);
    return () => {
      dispose();
      observer.disconnect();
    };
  }, [grid, view, dark, pane, diff, labels, heat]);
  useEffect(() => {
    const element = el.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const r = element.getBoundingClientRect();
      update({
        view: zoom(
          element,
          Math.exp(-e.deltaY * 0.002),
          e.clientX - r.left - r.width / 2,
          e.clientY - r.top - r.height / 2,
        ),
      });
    }
    function key(e: KeyboardEvent) {
      if (e.code === "Space") pan.current = e.type === "keydown";
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      element.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
    };
  }, []);
  const at = (e: React.PointerEvent) =>
    cellAt(el.current!, e.clientX, e.clientY);
  function paint(d: Drag, i: number) {
    if (i < 0) return;
    if (d.tool === "Inspect") {
      update({ pin: i });
      return;
    }
    const { grid, size, weight } = read();
    const next = { ...grid, cells: grid.cells.slice() };
    stroke(next, d.last < 0 ? i : d.last, i, d.tool, size, weight);
    d.last = i;
    update({ grid: next, hint: false });
    if (d.tool === "Start" || d.tool === "Goal") liveSearch();
  }
  function finish() {
    const d = drag.current;
    if (d && read().grid !== d.original) {
      commit(read().grid, d.original);
      if (d.tool === "Start" || d.tool === "Goal") liveSearch();
    }
    drag.current = null;
  }
  function distance() {
    const [a, b] = [...points.values()];
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  }
  const describe = (i: number) =>
    "column " + (i % grid.width) + ", row " + Math.floor(i / grid.width);
  return (
    <div
      ref={el}
      className={"board " + (tool === "Pan" ? "pan" : "")}
      tabIndex={0}
      role="application"
      aria-label={
        "Grid " +
        (pane + 1) +
        ". Start " +
        describe(grid.start) +
        ". Goal " +
        describe(grid.goal) +
        ". Arrows move, Enter paints, S and G move endpoints, I inspects."
      }
      onFocus={() => update({ hover: grid.start })}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        const i = at(e);
        el.current!.setPointerCapture(e.pointerId);
        points.set(e.pointerId, [e.clientX, e.clientY]);
        if (points.size > 1) {
          if (drag.current) {
            reset();
            update({ grid: drag.current.original });
          }
          drag.current = null;
          return;
        }
        const active: Tool =
          e.button === 1 || pan.current
            ? "Pan"
            : e.button === 2
              ? "Erase"
              : tool === "Inspect" || e.shiftKey
                ? "Inspect"
                : tool === "Pan"
                  ? "Pan"
                  : i === grid.start
                    ? "Start"
                    : i === grid.goal
                      ? "Goal"
                      : tool;
        const d = {
          tool: active,
          last: i,
          original: grid,
          x: e.clientX,
          y: e.clientY,
        };
        drag.current = d;
        if (active === "Pan") return;
        if (active !== "Inspect") reset();
        paint(d, i);
      }}
      onPointerMove={(e) => {
        const i = at(e);
        if (read().hover !== i) update({ hover: i });
        if (points.has(e.pointerId)) {
          const before = distance();
          points.set(e.pointerId, [e.clientX, e.clientY]);
          if (before) {
            update({ view: zoom(el.current!, distance() / before) });
            return;
          }
        }
        const d = drag.current;
        if (!d || !points.has(e.pointerId)) return;
        if (d.tool === "Pan") {
          const { view: v } = read();
          update({
            view: {
              ...v,
              x: v.x + (e.clientX - d.x) / el.current!.clientWidth,
              y: v.y + (e.clientY - d.y) / el.current!.clientHeight,
            },
          });
          d.x = e.clientX;
          d.y = e.clientY;
        } else if (i !== d.last) paint(d, i);
      }}
      onLostPointerCapture={(e) => {
        points.delete(e.pointerId);
        finish();
      }}
      onPointerLeave={() => update({ hover: -1 })}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key.toLowerCase(),
          w = grid.width;
        const i = read().hover < 0 ? grid.start : read().hover;
        if (k.startsWith("arrow")) {
          const x = i % w,
            y = Math.floor(i / w);
          update({
            hover:
              clamp(
                x + Number(k === "arrowright") - Number(k === "arrowleft"),
                0,
                w - 1,
              ) +
              w *
                clamp(
                  y + Number(k === "arrowdown") - Number(k === "arrowup"),
                  0,
                  grid.height - 1,
                ),
          });
        } else if (k === "i" || (k === "enter" && tool === "Inspect"))
          update({ pin: i });
        else if (["s", "g", " ", "enter", "delete"].includes(k)) {
          reset();
          const next = { ...grid, cells: grid.cells.slice() };
          stroke(
            next,
            i,
            i,
            k === "s"
              ? "Start"
              : k === "g"
                ? "Goal"
                : k === "delete"
                  ? "Erase"
                  : tool,
            read().size,
            read().weight,
          );
          commit(next);
        } else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {["terrain", "state", "path", "cursor"].map((layer) => (
        <canvas aria-hidden="true" key={layer} data-layer={layer} />
      ))}
    </div>
  );
}
