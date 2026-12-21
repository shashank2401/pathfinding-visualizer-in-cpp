import { clamp, read, useLab } from "./editor";
import { player, type KeyframeCache } from "./playback";
export function layout(el: HTMLElement) {
  const { grid: g, view: v } = read();
  const w = el.clientWidth,
    h = el.clientHeight;
  const s = Math.min(w / g.width, h / g.height) * v.zoom;
  return {
    s,
    x: (w - s * g.width) / 2 + v.x * w,
    y: (h - s * g.height) / 2 + v.y * h,
    w,
    h,
  };
}
export function cellAt(el: HTMLElement, x: number, y: number) {
  const rect = el.getBoundingClientRect(),
    l = layout(el),
    g = read().grid;
  const a = Math.floor((x - rect.left - l.x) / l.s),
    b = Math.floor((y - rect.top - l.y) / l.s);
  return a < 0 || a >= g.width || b < 0 || b >= g.height ? -1 : b * g.width + a;
}
export function zoom(el: HTMLElement, factor: number, cx = 0, cy = 0) {
  const { view: v } = read(),
    z = clamp(v.zoom * factor, 0.25, 8),
    r = z / v.zoom;
  const x = cx / el.clientWidth,
    y = cy / el.clientHeight;
  return { zoom: z, x: x + (v.x - x) * r, y: y + (v.y - y) * r };
}
export function renderer(el: HTMLElement, pane: number) {
  const layers = Array.from(el.querySelectorAll("canvas")).map((c) =>
    c.getContext("2d")!,
  );
  const { draw, hover } = paintLayers(el, layers, devicePixelRatio);
  player.painters.set(pane, draw);
  draw(player.traces[pane], -1);
  hover();
  const unsub = subscribeHover(hover);
  return () => {
    unsub();
    player.painters.delete(pane);
  };
}

export function exportLayers(el: HTMLElement, pane: number, scale: number) {
  const layers = Array.from({ length: 3 }, () =>
    document.createElement("canvas").getContext("2d")!,
  );
  paintLayers(el, layers, scale).draw(player.traces[pane], -1);
  return layers.map((ctx) => ctx.canvas);
}
function paintLayers(
  el: HTMLElement,
  layers: CanvasRenderingContext2D[],
  d: number,
) {
  const base = layers[0]!,
    search = layers[1]!,
    path = layers[2]!,
    overlay = layers[3]!;
  const { grid: g, dark, diff } = read();
  const { s, x, y, w, h } = layout(el);

  for (const c of layers) {
    c.canvas.width = Math.round(w * d);
    c.canvas.height = Math.round(h * d);
    c.setTransform(d, 0, 0, d, 0, 0);
  }
  const wall = dark ? "#cbd5e1" : "#1e293b",
    floor = dark ? "#161d27" : "white";
  const colors = dark
    ? ["", "#0284c7", "#164e63", "#34d399", "#a78bfa", "#59448c", "#b45309"]
    : ["", "#38bdf8", "#bae6fd", "#6ee7b7", "#a78bfa", "#ddd6fe", "#fed7aa"];
  const X = (i: number) => x + (i % g.width) * s,
    Y = (i: number) => y + Math.floor(i / g.width) * s;
  const gap = s >= 6 ? 1 / d : 0;
  function square(c: CanvasRenderingContext2D, i: number, color: string) {
    const a = Math.round(X(i) * d) / d,
      b = Math.round(Y(i) * d) / d;
    c.fillStyle = color;
    c.fillRect(
      a + gap,
      b + gap,
      Math.round((X(i) + s) * d) / d - a - gap,
      Math.round((Y(i) + s) * d) / d - b - gap,
    );
  }
  base.fillStyle = dark ? "#2e3a4a" : "#dbe3ee";
  base.fillRect(x, y, s * g.width + gap, s * g.height + gap);
  base.textAlign = "center";
  base.textBaseline = "middle";
  base.font = "600 " + Math.min(14, s * 0.42) + "px monospace";
  g.cells.forEach((v, i) => {
    const tone = clamp(v, 1, 20);
    square(
      base,
      i,
      v === 0
        ? wall
        : v === 1
          ? floor
          : "hsl(39 87% " + (dark ? 14 + tone : 95 - tone * 2) + "%)",
    );
    if (v > 1 && s >= 16) {
      base.fillStyle = dark ? "white" : "#442807";
      base.fillText(String(v), X(i) + s / 2, Y(i) + s / 2);
    }
  });
  const marker = (id: number, label: string, color: string) => {
    const cx = X(id) + s / 2,
      cy = Y(id) + s / 2,
      r = clamp(s * 0.47, 5, 24);
    path.fillStyle = color;
    path.strokeStyle = "white";
    path.lineWidth = 1.5;
    path.beginPath();
    path.arc(cx, cy, r, 0, Math.PI * 2);
    path.fill();
    path.stroke();
    path.font = "bold " + Math.max(9, r * 1.25) + "px Inter, sans-serif";
    path.textAlign = "center";
    path.textBaseline = "middle";
    path.fillStyle = "white";
    path.fillText(label, cx, cy + 0.5, 1.7 * r);
  };
  const bitmap = document.createElement("canvas");
  bitmap.width = g.width;
  bitmap.height = g.height;
  const temp = bitmap.getContext("2d")!;
  const rgba = colors.map((color) => parseInt(color.slice(1), 16));
  const diffColors = dark
    ? [0, 0x60a5fa, 0xfb923c, 0x475569]
    : [0, 0x2563eb, 0xea580c, 0x94a3b8];
  let heatSource: Float32Array | undefined;
  let heatTiles: HTMLCanvasElement | undefined;
  function draw(t: KeyframeCache | undefined, from: number) {
    const [a, b] = player.traces;
    const showDiff = diff && a && b;
    if (from < 0 || showDiff) search.clearRect(0, 0, w, h);
    if (t && (showDiff || (from < 0 && s <= 4))) {
      const image = temp.createImageData(g.width, g.height);
      t.state.forEach((v, i) => {
        let color = rgba[v]!;
        if (showDiff) {
          const x = a.expandedAt[i]!,
            y = b.expandedAt[i]!;
          const mask =
            (x && x <= a.cursor ? 1 : 0) + (y && y <= b.cursor ? 2 : 0);
          if (!mask) return;
          color = diffColors[mask]!;
        } else if (!v) return;
        const c = color,
          p = 4 * i;
        image.data[p] = c >> 16;
        image.data[p + 1] = (c >> 8) & 255;
        image.data[p + 2] = c & 255;
        image.data[p + 3] = 255;
      });
      temp.putImageData(image, 0, 0);
      search.imageSmoothingEnabled = false;
      search.drawImage(bitmap, x, y, s * g.width, s * g.height);
    } else if (t && from < 0)
      t.state.forEach((v, i) => {
        if (v) square(search, i, colors[v]!);
      });
    else if (t)
      for (let j = from; j < t.cursor; j++) {
        const i = t.cell(j);
        square(search, i, colors[t.state[i]!]!);
      }
    path.clearRect(0, 0, w, h);
    if (t && t.cursor) {
      const done = t.cursor === t.run.count;
      const len = done
        ? t.run.path.length
        : t.pathStep
          ? Math.max(0, t.cursor - t.pathStep + 1)
          : 0;
      if (len) {
        path.strokeStyle = dark ? "#6ee7b7" : "#047857";
        path.lineWidth = clamp(s * 0.21, 1.6, 8);
        path.lineJoin = "round";
        path.beginPath();
        for (const i of t.run.path.subarray(0, len))
          path.lineTo(X(i) + s / 2, Y(i) + s / 2);
        path.stroke();
      } else if (!done) {
        const i = t.cell(t.cursor - 1);
        path.strokeStyle = "#f97316";
        path.lineWidth = 2;
        path.strokeRect(X(i) + 1, Y(i) + 1, s - 2, s - 2);
      } else if (!t.run.status) {
        path.strokeStyle = "#f97316";
        path.lineWidth = 1.5;
        t.state.forEach((v, i) => {
          if (
            v &&
            [
              i % g.width ? i - 1 : -1,
              (i + 1) % g.width ? i + 1 : -1,
              i - g.width,
              i + g.width,
            ].some((j) => g.cells[j] === 0)
          )
            path.strokeRect(X(i) + 1, Y(i) + 1, s - 2, s - 2);
        });
      }
    }
    if (t && t.meeting >= 0 && t.cursor >= t.meetingStep) {
      path.beginPath();
      path.arc(
        X(t.meeting) + s / 2,
        Y(t.meeting) + s / 2,
        clamp(s * 0.4, 4, 20),
        0,
        2 * Math.PI,
      );
      path.lineWidth = 2.5;
      path.strokeStyle = dark ? "#c4b5fd" : "#6d28d9";
      path.stroke();
    }
    const state = read();
    if (t && !state.compare && (state.heat || state.labels)) {
      const config = state.config;
      const heat = t.run.estimates;
      if (state.heat && heat && t.maxH) {
        if (!heatTiles || heatSource !== heat) {
          heatSource = heat;
          heatTiles = document.createElement("canvas");
          heatTiles.width = g.width;
          heatTiles.height = g.height;
          const ctx = heatTiles.getContext("2d")!;
          heat.forEach((h, i) => {
            if (!g.cells[i]) return;
            ctx.fillStyle =
              "hsl(" + Math.round(210 - (185 * h) / t.maxH) + " 90% 52%)";
            ctx.fillRect(i % g.width, Math.floor(i / g.width), 1, 1);
          });
        }
        path.globalAlpha = 0.28;
        path.imageSmoothingEnabled = false;
        path.drawImage(heatTiles, x, y, s * g.width, s * g.height);
        path.globalAlpha = 1;
      }
      if (state.labels && s >= 36) {
        path.font = "600 " + Math.min(12, s / 4.5) + "px JetBrains,monospace";
        path.textAlign = "left";
        path.textBaseline = "middle";
        const number = (n: number) => +n.toFixed(2);
        for (const [i] of t.times) {
          const xx = X(i),
            yy = Y(i);
          if (
            i === g.start ||
            i === g.goal ||
            xx + s < 0 ||
            yy + s < 0 ||
            xx > w ||
            yy > h
          )
            continue;
          const v = t.inspect(i);
          if (!v) continue;
          const f =
            config[0] === 4
              ? v.h
              : v.g + v.h * (config[0] === 5 ? config[7] : 1);
          path.fillStyle = dark ? "#101828de" : "#ffffffde";
          path.fillRect(xx + 2, yy + 2, s - 3, s - 3);
          path.fillStyle = dark ? "#f1f5f9" : "#162236";
          path.fillText(
            "g " + number(v.g) + " " + v.parent,
            xx + 4,
            yy + s * 0.2,
            s - 8,
          );
          path.fillText("h " + number(v.h), xx + 4, yy + s * 0.5, s - 8);
          path.fillText("f " + number(f), xx + 4, yy + s * 0.8, s - 8);
        }
      }
    }
    marker(g.start, "S", "#15803d");
    marker(g.goal, g.nearest ? "G1" : "G", "#dc2626");
    g.stops?.forEach((id, j) =>
      marker(
        id,
        g.nearest ? "G" + (j + 2) : "W" + (j + 1),
        g.nearest ? "#dc2626" : "#6d28d9",
      ),
    );
  }
  function hover() {
    const { hover, pin, size, tool } = read();
    overlay.clearRect(0, 0, w, h);
    for (const i of [pin, hover])
      if (i >= 0 && i < g.cells.length) {
        const n =
          i === pin || !["Wall", "Weight", "Erase"].includes(tool) ? 1 : size;
        const offset = Math.floor((n - 1) / 2) * s;
        overlay.strokeStyle = i === pin ? "#f97316" : "#2563eb";
        overlay.lineWidth = 2;
        overlay.strokeRect(
          X(i) - offset + 1,
          Y(i) - offset + 1,
          n * s - 2,
          n * s - 2,
        );
      }
  }
  return { draw, hover };
}
function subscribeHover(fn: () => void) {
  return useLab.subscribe((s, prev) => {
    if (
      s.hover !== prev.hover ||
      s.pin !== prev.pin ||
      s.tool !== prev.tool ||
      s.size !== prev.size
    )
      fn();
  });
}
