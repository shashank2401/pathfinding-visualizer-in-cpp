import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  RotateCcw,
  Gauge,
  Square,
} from "lucide-react";
import { useLab, update } from "../engine/editor";
import { player } from "../engine/playback";
import { run, reset } from "../engine/workerPool";
import { usePlayback } from "./Controls";
export function togglePlay() {
  if (!player.total) run();
  else if (player.playing) player.pause();
  else player.play();
}
export function jump(step: number) {
  player.pause();
  player.seek(step);
}
export function Dock() {
  const p = usePlayback(),
    speed = useLab((s) => s.speed),
    ready = useLab((s) => s.ready),
    busy = useLab((s) => s.busy);
  const end = p.cursor === p.total;
  const label = busy
    ? "Cancel"
    : !p.total
      ? "Run search"
      : p.playing
        ? "Pause"
        : end
          ? "Replay"
          : "Resume";
  const Icon = busy
    ? Square
    : p.playing
      ? Pause
      : p.total && end
        ? RotateCcw
        : Play;
  const t = p.traces[0];
  return (
    <footer>
      <button
        className="primary"
        disabled={!ready}
        onClick={busy ? reset : togglePlay}
      >
        <Icon />
        {label}
      </button>
      <div className="transport">
        {[
          [SkipBack, "Jump to start", 0],
          [StepBack, "Step back", p.cursor - 1],
          [StepForward, "Step forward", p.cursor + 1],
          [SkipForward, "Jump to end", p.total],
        ].map(([Symbol, name, value]) => {
          const I = Symbol as typeof Play;
          return (
            <button
              key={String(name)}
              title={String(name)}
              aria-label={String(name)}
              disabled={!p.total}
              onClick={() => jump(Number(value))}
            >
              <I />
            </button>
          );
        })}
      </div>
      <div className="timeline">
        <div className="track">
          <input
            type="range"
            aria-label="Timeline"
            min="0"
            max={p.total || 1}
            disabled={!p.total}
            value={p.cursor}
            onChange={(e) => jump(+e.target.value)}
          />
          {t &&
            [t.goalStep, t.pathStep].map((v, i) =>
              v > 0 ? (
                <i
                  key={i}
                  title={i ? "Path begins" : "Goal discovered"}
                  style={{
                    left: (v / (p.percent ? t.run.count : p.total)) * 100 + "%",
                  }}
                />
              ) : null,
            )}
        </div>
        <span className="mono">
          {p.cursor} / {p.total}
        </span>
      </div>
      <div className="speed">
        <Gauge />
        <input
          type="range"
          aria-label="Playback speed"
          min="0"
          max="1001"
          value={
            speed > 50000
              ? 1001
              : Math.round((Math.log(speed) / Math.log(50000)) * 1000)
          }
          onChange={(e) => {
            const v = +e.target.value;
            update({
              speed: v > 1000 ? 50001 : Math.round(50000 ** (v / 1000)),
            });
          }}
        />
        <span className="mono">
          {speed > 50000 ? "Instant" : speed + " ev/s"}
        </span>
      </div>
    </footer>
  );
}
