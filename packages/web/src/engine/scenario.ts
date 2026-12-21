import { z } from "zod";
import { fit, history, read, update } from "./editor";
const int = (max: number, min = 0) => z.number().int().min(min).max(max);
const cost = z.number().positive().max(1e20);
const config = z.tuple([
  int(7),
  int(4),
  z.union([z.literal(4), z.literal(8)]),
  int(2),
  int(2),
  cost,
  cost,
  z.number().min(1).max(5),
]);
const gen = z.tuple([
  int(6),
  z
    .string()
    .regex(/^\d{1,20}$/)
    .refine((s) => /^\d{1,20}$/.test(s) && BigInt(s) < 2n ** 64n),
  int(60),
  int(30),
  z.boolean(),
  z.boolean(),
]);
const schema = z.strictObject({
  schemaVersion: z.literal(1),
  width: int(256, 5),
  height: int(256, 5),
  start: int(65535),
  goal: int(65535),
  waypoints: z.array(int(65535)).max(8),
  goals: z.array(int(65535)).max(8).optional(),
  rle: z.array(int(255)).max(131072),
  config,
  other: config,
  extra: z.array(config).length(2).optional(),
  gen,
  compare: z.boolean(),
  percent: z.boolean(),
});
export type Scenario = z.infer<typeof schema>;
export const limit = 2 * 1024 * 1024;
export function capture(): Scenario {
  const {
    grid: { cells, stops, nearest, ...g },
    config,
    other,
    extra,
    gen,
    compare,
    percent,
  } = read();
  const rle: number[] = [];
  for (const v of cells) {
    const n = rle.length;
    if (n && rle[n - 1] === v && rle[n - 2]! < 255)
      rle[n - 2] = rle[n - 2]! + 1;
    else rle.push(1, v);
  }
  return schema.parse({
    schemaVersion: 1,
    ...g,
    rle,
    waypoints: nearest ? [] : (stops ?? []),
    ...(nearest && stops?.length ? { goals: stops } : {}),
    config,
    other,
    ...(extra.length ? { extra } : {}),
    gen,
    compare,
    percent,
  });
}
export function decode(value: unknown) {
  const {
    width,
    height,
    start,
    goal,
    waypoints,
    goals,
    rle,
    config,
    other,
    extra,
    gen,
    compare,
    percent,
  } = schema.parse(value);
  const cells = new Uint8Array(width * height);
  let j = 0;
  for (let i = 0; i < rle.length; i += 2) {
    const len = rle[i]!;
    if (
      !len ||
      i + 1 >= rle.length ||
      j + len > cells.length ||
      rle[i + 1]! > 99
    )
      throw Error("Invalid terrain run");
    cells.fill(rle[i + 1]!, j, j + len);
    j += len;
  }
  if (j !== cells.length || !cells[start] || !cells[goal] || start === goal)
    throw Error("Invalid grid size or endpoint");
  const stops = goals?.length ? goals : waypoints;
  if (
    (goals?.length && waypoints.length) ||
    stops.some((i) => !cells[i]) ||
    new Set([start, goal, ...stops]).size !== stops.length + 2
  )
    throw Error("Invalid or duplicate route stops");
  return {
    grid: {
      width,
      height,
      start,
      goal,
      cells,
      ...(stops.length ? { stops, nearest: !!goals?.length } : {}),
    },
    config,
    other,
    extra: extra ?? [],
    diff: false,
    gen,
    compare,
    percent,
  };
}
export function restore(value: unknown) {
  const state = decode(value);
  const current = read();
  history.commit(current.grid);
  update({
    ...state,
    pin: -1,
    hover: -1,
    view: fit,
    revision: current.revision + 1,
    hint: false,
    lesson: "",
    error: "",
  });
}
export function parse(text: string) {
  if (new TextEncoder().encode(text).length > limit)
    throw Error("File exceeds 2 MB");
  const parsed: unknown = JSON.parse(text);
  decode(parsed);
  return parsed;
}
export function message(error: unknown) {
  if (error instanceof z.ZodError) {
    const first = error.issues[0]!;
    return (
      "Invalid scenario at " +
      (first.path.join(".") || "root") +
      " — " +
      first.message
    );
  }
  return error instanceof Error ? error.message : "Could not load scenario";
}
export async function encodeUrl(s: Scenario, base: string) {
  const { rle, ...meta } = s;
  const raw = new Blob([JSON.stringify(meta), "\n", new Uint8Array(rle)]);
  const archive = new Uint8Array(
    await new Response(
      raw.stream().pipeThrough(new CompressionStream("deflate-raw")),
    ).arrayBuffer(),
  );
  if (archive.length > 3000)
    throw Error("Link exceeds 4,000 characters. Export JSON instead.");
  const url =
    base.split("#")[0] +
    "#s=v1." +
    btoa(String.fromCharCode(...archive))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
  if (url.length > 4000)
    throw Error("Link exceeds 4,000 characters. Export JSON instead.");
  return url;
}
export async function decodeUrl(hash: string) {
  if (hash.length > 4000 || !/^#s=v1\.[\w-]+$/.test(hash))
    throw Error("Invalid or unsupported scenario link");
  const binary = atob(hash.slice(6).replaceAll("-", "+").replaceAll("_", "/"));
  const input = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const reader = new Blob([input])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const bytes = new Uint8Array(135168);
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (size + value.length > bytes.length) {
      await reader.cancel();
      throw Error("Scenario too large");
    }
    bytes.set(value, size);
    size += value.length;
  }
  const line = bytes.indexOf(10);
  if (line < 1 || line > 4096) throw Error("Invalid scenario header");
  const meta = JSON.parse(new TextDecoder().decode(bytes.subarray(0, line)));
  const s = schema.parse({ ...meta, rle: [...bytes.subarray(line + 1, size)] });
  decode(s);
  return s;
}
export function preferences() {
  const key = "pathlab.settings";
  try {
    const raw = localStorage.getItem(key);
    if (raw)
      update(
        z
          .strictObject({
            dark: z.boolean(),
            speed: int(50001, 1),
            weight: int(99, 1),
            size: int(3, 1),
          })
          .parse(JSON.parse(raw)),
      );
  } catch {
    /* Preferences are optional in private browsing. */
  }
  return ({ dark, speed, weight, size }: ReturnType<typeof read>) => {
    try {
      localStorage.setItem(key, JSON.stringify({ dark, speed, weight, size }));
    } catch {
      /* Keep the current session usable. */
    }
  };
}
