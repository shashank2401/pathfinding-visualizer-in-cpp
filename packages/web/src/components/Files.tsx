import { exportLayers } from "../engine/renderer";
import { usePlayback } from "./Controls";
import { useEffect, useState } from "react";
import {
  Download,
  FolderOpen,
  Share2,
  Trash2,
  Image,
  Save,
  Copy,
  FileJson,
} from "lucide-react";
import { Modal } from "./Workspace";
import { summary } from "./Compare";
import { read, update } from "../engine/editor";
import { player } from "../engine/playback";
import { library, type Item } from "../engine/library";
import {
  capture,
  restore,
  limit,
  parse,
  encodeUrl,
  message,
} from "../engine/scenario";
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function json(value: unknown, name: string) {
  download(
    new Blob([JSON.stringify(value)], { type: "application/json" }),
    name + ".json",
  );
}
function png() {
  const canvas = document.createElement("canvas");
  const grids = Array.from(document.querySelectorAll<HTMLElement>(".board"));
  const width = grids[0]!.clientWidth,
    height = grids[0]!.clientHeight;
  const scale = Math.min(4, Math.max(2, devicePixelRatio));
  canvas.width = width * scale * grids.length;
  canvas.height = (height + 44) * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  const { dark } = read();
  ctx.fillStyle = dark ? "#0b0f14" : "#f8fafc";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  grids.forEach((g, i) => {
    for (const layer of exportLayers(g, i, scale))
      ctx.drawImage(layer as HTMLCanvasElement, i * width, 0, width, height);
    ctx.font = "600 13px Inter";
    ctx.fillStyle = dark ? "white" : "#1e293b";
    const r = player.traces[i]?.run;
    ctx.fillText(
      (grids.length > 1 ? (i ? "B" : "A") + "   " : "") +
        "Pathfinding Lab   •   S Start   G Goal" +
        (r && player.cursor === player.total
          ? "   •   " +
            (r.path.length ? "Cost " + r.cost.toFixed(3) : "Unreachable")
          : ""),
      i * width + 8,
      height + 28,
      width - 16,
    );
  });
  canvas.toBlob((blob) => {
    if (blob) download(blob, "pathfinding.png");
    else update({ error: "PNG export failed" });
  });
}
function exportMetrics() {
  const s = capture();
  const configs = s.compare ? [s.other, s.config] : [s.config];
  const same = [2, 3, 5, 6].every((i) => s.config[i] === s.other[i]);
  const ref =
    same || !s.compare
      ? player.traces.find((t) => t.run.reason === 0)?.run.cost
      : undefined;
  json(
    {
      scenario: s,
      runs: player.traces.map((t, i) => summary(t.run, configs[i]!, ref)),
    },
    "metrics",
  );
}
function Library() {
  usePlayback();
  const [items, set] = useState<Item[]>([]),
    [name, setName] = useState(""),
    [note, report] = useState("");
  const [remove, ask] = useState("");
  const [replace, confirm] = useState("");
  function change(action?: Item | string) {
    library(action)
      .then((list) => {
        set(list);
        ask("");
        confirm("");
        if (action) report(typeof action === "string" ? "Removed" : "Saved");
      })
      .catch((e) => report(message(e)));
  }
  useEffect(() => change(), []);
  async function load(file: File) {
    try {
      if (file.size > limit) throw Error("File exceeds 2 MB");
      restore(parse(await file.text()));
      report("Scenario imported");
    } catch (e) {
      report(message(e));
    }
  }
  const title = name.trim();
  return (
    <>
      <section>
        <h3>On this device · {items.length} / 50</h3>
        <label>
          Scenario name
          <input
            maxLength={64}
            placeholder="My map"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              confirm("");
            }}
          />
        </label>
        <button
          className="primary"
          disabled={!title}
          onClick={() => {
            if (items.some((i) => i.name === title) && replace !== title) {
              confirm(title);
              return;
            }
            change({ name: title, scenario: capture() });
          }}
        >
          <Save />
          {replace ? "Confirm overwrite" : "Save scenario"}
        </button>
        {!items.length && <p>Your saved maps will appear here.</p>}
        {items.map((i) => (
          <div className="row saved" key={i.name}>
            <button
              onClick={() => {
                try {
                  restore(i.scenario);
                  report("Loaded " + i.name);
                } catch (e) {
                  report(message(e));
                }
              }}
            >
              {i.name}
            </button>
            <button
              aria-label={"Delete " + i.name}
              onClick={() => (remove === i.name ? change(i.name) : ask(i.name))}
            >
              {remove === i.name ? "Confirm delete" : <Trash2 />}
            </button>
          </div>
        ))}
      </section>
      <section>
        <h3>Import and export</h3>
        <label>
          Import JSON
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f);
              e.target.value = "";
            }}
          />
        </label>
        <button className="wide" onClick={() => json(capture(), "scenario")}>
          <FileJson />
          Export JSON
        </button>
        <button className="wide" onClick={png}>
          <Image />
          Export PNG
        </button>
        <button
          className="wide"
          disabled={!player.total || player.cursor !== player.total}
          onClick={exportMetrics}
        >
          <Download />
          Export metrics
        </button>
        <p role="status">{note}</p>
      </section>
    </>
  );
}
function Share() {
  const [url, set] = useState(""),
    [note, report] = useState("");
  useEffect(() => {
    encodeUrl(capture(), location.href)
      .then(set)
      .catch((e) => report(message(e)));
  }, []);
  return (
    <section>
      <p>
        The link includes this map and its search settings. Anyone with the link
        can reproduce the experiment.
      </p>
      {url ? (
        <>
          <label>
            Scenario link
            <input readOnly onFocus={(e) => e.target.select()} value={url} />
          </label>
          <button
            className="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                report("Copied");
              } catch {
                report("Select the link and copy it manually.");
              }
            }}
          >
            <Copy />
            Copy link
          </button>
        </>
      ) : (
        <button className="wide" onClick={() => json(capture(), "scenario")}>
          Export JSON
        </button>
      )}
      <p role="status">{note}</p>
    </section>
  );
}
export function Files() {
  return (
    <>
      <Modal
        label="Scenarios"
        button={
          <>
            <FolderOpen />
            <span>Scenarios</span>
          </>
        }
      >
        <Library />
      </Modal>
      <Modal
        cls="outline"
        label="Share"
        button={
          <>
            <Share2 />
            <span>Share</span>
          </>
        }
      >
        <Share />
      </Modal>
    </>
  );
}
