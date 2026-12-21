import { test, expect, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
export const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
export async function shot(p: Page, info: TestInfo, name: string) {
  await p.evaluate(() => document.fonts.ready);
  const path = info.outputPath(name + ".png");
  await p.screenshot({ path, fullPage: true });
  await info.attach(name, { path, contentType: "image/png" });
}
async function axe(p: Page) {
  const a = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    a.violations
      .filter((v) => ["critical", "serious"].includes(v.impact || ""))
      .map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
  ).toEqual([]);
}
async function point(p: Page, x: number, y: number) {
  const r = (await p.locator(".board").first().boundingBox())!;
  const s = Math.min(r.width / 40, r.height / 25);
  return {
    x: r.x + r.width / 2 + (x - 19.5) * s,
    y: r.y + r.height / 2 + (y - 12) * s,
  };
}
async function drag(p: Page, x: number, y: number, u: number, v: number) {
  const a = await point(p, x, y),
    b = await point(p, u, v);
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  await p.mouse.move(b.x, b.y, { steps: 4 });
  await p.mouse.up();
}
test.beforeEach(async ({ page: p }) => {
  await p.goto("./");
  await expect(p.getByText("Ready", { exact: true })).toBeVisible();
});
test("1 • Boot Worker and load Wasm on the Pages subpath", async ({
  page: p,
}, info) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const wasm = p.waitForResponse((res) => res.url().endsWith(".wasm"));
  await p.reload();
  expect((await wasm).url()).toContain(
    "/pathfinding-visualizer-in-cpp/assets/",
  );
  await expect(p.getByText("Guaranteed optimal")).toBeVisible();
  await shot(p, info, "desktop");
  await axe(p);
  expect(errors).toEqual([]);
});
test("2 • Edit, solve, and draw path pixels", async ({ page: p }, info) => {
  await drag(p, 19, 5, 19, 19);
  await drag(p, 6, 10, 5, 9);
  await drag(p, 33, 14, 35, 16);
  await expect(p.locator(".board")).toHaveAttribute(
    "aria-label",
    /Start column 5, row 9. Goal column 35, row 16/,
  );
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  await expect(p.locator(".metrics strong").first()).toHaveText(
    /^\d+\.?(\d+)?$/,
  );
  expect(
    await p.locator("[data-layer=path]").evaluate((c: HTMLCanvasElement) => {
      const a = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      return a.some(
        (v, i) => i % 4 === 0 && v === 4 && a[i + 1] === 120 && a[i + 2] === 87,
      );
    }),
  ).toBe(true);
  await shot(p, info, "solved");
  await button(p, "Dark theme").click();
  await shot(p, info, "dark");
  await axe(p);
});
test("3 • Pause, step, scrub, pin and check mathematical warnings", async ({
  page: p,
}, info) => {
  await p.getByLabel("Heuristic", { exact: true }).selectOption("2");
  await expect(p.getByText(/Manhattan can overestimate/)).toBeVisible();
  await p.getByLabel("Heuristic", { exact: true }).selectOption("0");
  await p.getByLabel("Algorithm", { exact: true }).selectOption("2");
  await p.getByLabel("Playback speed").press("Home");
  await button(p, "Run search").click();
  await button(p, "Pause").click();
  const timeline = p.getByLabel("Timeline");
  await timeline.press("Home");
  await button(p, "Step forward").click();
  await expect(timeline).toHaveValue("1");
  await button(p, "Step back").click();
  await expect(timeline).toHaveValue("0");
  await timeline.click();
  await button(p, "Inspect").click();
  const { x, y } = await point(p, 6, 10);
  await p.mouse.click(x, y);
  await expect(p.locator(".inspector .mono")).toContainText(/g 0.*h 0.*f 0/);
  await shot(p, info, "inspect");
});
test("4 • No-path state appears only at the end", async ({ page: p }, info) => {
  await drag(p, 20, 0, 20, 24);
  await p.getByLabel("Algorithm", { exact: true }).selectOption("2");
  await p.getByLabel("Playback speed").press("Home");
  await button(p, "Run search").click();
  await button(p, "Pause").click();
  await expect(p.getByText(/No Path Found/)).toHaveCount(0);
  await button(p, "Jump to end").click();
  await expect(p.getByText(/No Path Found/)).toBeVisible();
  await shot(p, info, "unreachable");
});
test("8 • Mobile and keyboard controls", async ({ page: p }, info) => {
  await p.locator(".board").focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("s");
  await expect(p.locator(".board")).toHaveAttribute(
    "aria-label",
    /Start column 7/,
  );
  await p.keyboard.press("Control+z");
  await expect(p.locator(".board")).toHaveAttribute(
    "aria-label",
    /Start column 6/,
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator(".zoom").getByText("Pan").click();
  await p.locator(".zoom").getByText("Paint").click();
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  for (const name of ["mobile", "mobile-dark"]) {
    if (name === "mobile-dark") await button(p, "Dark theme").click();
    await shot(p, info, name);
    await axe(p);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      390,
    );
  }
  await button(p, "Settings").click();
  await expect(p.getByRole("dialog")).toBeVisible();
  await shot(p, info, "mobile-settings");
  await axe(p);
});
test("5 • Compare optimal searches and synchronize by percent", async ({
  page: p,
}, info) => {
  await button(p, "Compare").click();
  await p.getByLabel("Playback speed").press("Home");
  await button(p, "Run search").click();
  await button(p, "Pause").click();
  await p.getByLabel("Sync", { exact: true }).selectOption("1");
  await p.getByLabel("Timeline").click();
  await button(p, "Jump to end").click();
  const rows = p.locator("tbody tr");
  await expect(rows).toHaveCount(2);
  const values = await rows.evaluateAll((rows) =>
    rows.map((r) =>
      Array.from(r.querySelectorAll("td"), (el) => el.textContent),
    ),
  );
  expect(values[0]![1]).toEqual(values[1]![1]);
  expect(Number(values[1]![3])).toBeLessThanOrEqual(Number(values[0]![3]));
  await shot(p, info, "compare");
  await axe(p);
  await p.setViewportSize({ width: 390, height: 844 });
  await shot(p, info, "compare-mobile");
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
const gridBytes = (p: Page) =>
  p
    .locator("canvas[data-layer=terrain]")
    .first()
    .evaluate((el: HTMLCanvasElement) => {
      // Compare every terrain cell independent of scrollbar widths and PNG encoders.
      const { width, height } = el,
        unit = Math.min(width / 40, height / 25);
      const pixels = el
        .getContext("2d")!
        .getImageData(0, 0, width, height).data;
      return Array.from({ length: 1000 }, (_, i) => {
        const x = Math.floor(width / 2 + ((i % 40) - 19.5) * unit);
        const y = Math.floor(height / 2 + (Math.floor(i / 40) - 12) * unit);
        return pixels[(y * width + x) * 4]! < 128 ? "#" : ".";
      }).join("");
    });
test("6 • Seeded maze share round trip in clean context", async ({
  page: p,
  browser,
}, info) => {
  await p.getByLabel("Map type", { exact: true }).selectOption("1");
  await button(p, "Generate map").click();
  await expect(button(p, "Undo")).toBeEnabled();
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  const cost = await p.locator(".metrics strong").first().innerText();
  expect(+cost).toBeGreaterThan(0);
  await shot(p, info, "maze");
  await button(p, "Share").click();
  const link = p.getByRole("textbox", { name: "Scenario link" });
  await expect(link).toBeVisible();
  const url = await link.inputValue();
  expect(url).toContain("#s=v1.");
  const other = await browser.newPage({ viewport: p.viewportSize()! });
  try {
    await other.goto(url);
    await expect(other.getByLabel("Map type", { exact: true })).toHaveValue(
      "1",
    );
    await button(other, "Run search").click();
    await button(other, "Jump to end").click();
    await expect(other.locator(".metrics strong").first()).toHaveText(cost);
    expect((await gridBytes(other)) === (await gridBytes(p))).toBe(true);
  } finally {
    await other.close();
  }
});
test("7 • Export, restore, save and handle invalid files", async ({
  page: p,
}, info) => {
  await drag(p, 15, 5, 15, 20);
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  const original = await gridBytes(p);
  await button(p, "Scenarios").click();
  await p.getByLabel("Scenario name").fill("Demo");
  await button(p, "Save scenario").click();
  await expect(button(p, "Demo")).toBeVisible();
  const download = async (name: string) => {
    // Stock Firefox via BiDi writes real files but lacks Playwright download events.
    if (info.project.name === "esr" && process.env.PF_DOWNLOADS) {
      const { readdir, stat } = await import("node:fs/promises");
      const dir = process.env.PF_DOWNLOADS;
      const existing = await readdir(dir);
      await button(p, name).click();
      let path = "";
      await expect
        .poll(async () => {
          const file = (await readdir(dir)).find(
            (f) => !existing.includes(f) && /\.(png|json)$/.test(f),
          );
          if (!file) return 0;
          path = dir + "/" + file;
          return (await stat(path)).size;
        })
        .toBeGreaterThan(0);
      return path;
    }
    const event = p.waitForEvent("download");
    await button(p, name).click();
    const d = await event;
    const file = info.outputPath(d.suggestedFilename());
    await d.saveAs(file);
    return file;
  };
  const { readFile } = await import("node:fs/promises");
  const scenario = await download("Export JSON");
  const png = await readFile(await download("Export PNG"));
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(png.readUInt32BE(16)).toBeGreaterThan(1200);
  expect(
    JSON.parse(await readFile(await download("Export metrics"), "utf8")).runs[0]
      .cost,
  ).toBeGreaterThan(0);
  await button(p, "Close").click();
  await button(p, "Clear").click();
  expect((await gridBytes(p)) === original).toBe(false);
  await button(p, "Scenarios").click();
  const file = p.locator("input[type=file]");
  await file.setInputFiles(scenario);
  await expect(p.getByText("Scenario imported")).toBeVisible();
  await file.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"schemaVersion":2}'),
  });
  await expect(p.getByText(/Invalid scenario/)).toBeVisible();
  expect((await gridBytes(p)) === original).toBe(true);
  await shot(p, info, "library");
  await p.reload();
  await button(p, "Scenarios").click();
  await button(p, "Demo").click();
  expect((await gridBytes(p)) === original).toBe(true);
});
test("Learn launches a genuine counterexample", async ({ page: p }, info) => {
  await button(p, "Learn").click();
  await shot(p, info, "learn");
  await axe(p);
  await p.getByText("When Manhattan overestimates").click();
  await button(p, "Jump to end").click();
  const cells = p.locator("tbody tr td:nth-child(3)");
  await expect(cells).toHaveText(["18.657", "19.243"]);
  await shot(p, info, "lesson");
});
test("Edit weights, change custom costs, resize and undo", async ({
  page: p,
}, info) => {
  await button(p, "Weight").click();
  await button(p, "3×3").click();
  await button(p, "Close brush").click();
  await drag(p, 9, 11, 28, 11);
  await p.getByLabel("Algorithm", { exact: true }).selectOption("0");
  await expect(p.getByText(/Minimum hops only/)).toBeVisible();
  await p.getByLabel("Algorithm", { exact: true }).selectOption("3");
  await p.getByLabel("Step costs", { exact: true }).selectOption("3");
  const beta = p.getByLabel("Diagonal β");
  await beta.fill("0.7");
  await beta.press("Enter");
  await expect(p.getByText(/Octile can overestimate/)).toBeVisible();
  await shot(p, info, "custom");
  await p.getByLabel("Grid size", { exact: true }).selectOption("0");
  await expect(p.locator(".topline>.mono")).toContainText("20 × 20");
  await button(p, "Undo").click();
  await expect(p.locator(".topline>.mono")).toContainText("40 × 25");
  await button(p, "Zoom in").click();
  await expect(p.getByText("125%")).toBeVisible();
  await button(p, "Fit").click();
  await expect(p.getByText("100%")).toBeVisible();
});
test("Bad share link preserves the map", async ({ page: p }) => {
  const before = await gridBytes(p);
  await p.evaluate(() => {
    location.hash = "s=v1.ABCD";
  });
  await expect(p.getByRole("alert")).toBeVisible();
  expect((await gridBytes(p)) === before).toBe(true);
  await button(p, "Dismiss error").click();
  await expect(p.getByRole("alert")).toHaveCount(0);
});
test("Compact comparisons keep both grids usable with metrics and no path", async ({
  page: p,
}, info) => {
  await button(p, "Learn").click();
  await p.getByText("Unreachable island").click();
  await button(p, "Jump to end").click();
  for (const [width, height] of [
    [320, 640],
    [667, 375],
  ] as const) {
    await p.setViewportSize({ width, height });
    await expect(p.locator(".notice").first()).toContainText("No Path Found");
    for (const board of await p.locator(".board").all()) {
      expect((await board.boundingBox())!.height).toBeGreaterThan(90);
    }
    await expect(button(p, "Metrics")).toBeVisible();
    await button(p, "Metrics").click();
    await expect(
      p.getByRole("dialog").getByRole("row", { name: "Found No No" }),
    ).toBeVisible();
    if (width === 320) await shot(p, info, "compact-metrics");
    await button(p, "Close").click();
  }
});
test("Bidirectional frontiers, hop warning and optimal cost", async ({
  page: p,
}, info) => {
  await p.getByLabel("Algorithm", { exact: true }).selectOption("6");
  await expect(p.getByText(/Minimum hops only/)).toBeVisible();
  await expect(p.getByLabel("Heuristic", { exact: true })).toHaveCount(0);
  await p.getByLabel("Algorithm", { exact: true }).selectOption("7");
  await button(p, "Compare").click();
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  await expect(p.locator("tbody tr td:nth-child(3)")).toHaveText([
    "28.657",
    "28.657",
  ]);
  await expect(p.getByText("Backward", { exact: true })).toBeVisible();
  expect(
    await p
      .locator("[data-layer=state]")
      .last()
      .evaluate((c: HTMLCanvasElement) => {
        const pixels = c
          .getContext("2d")!
          .getImageData(0, 0, c.width, c.height).data;
        return pixels.some(
          (v, i) =>
            i % 4 === 0 &&
            v === 221 &&
            pixels[i + 1] === 214 &&
            pixels[i + 2] === 254,
        );
      }),
  ).toBe(true);
  await shot(p, info, "bidirectional");
});
test("Generate and solve seeded trees and caves", async ({ page: p }, info) => {
  const maps = new Set<string>();
  for (const i of ["4", "5", "6"]) {
    await p.getByLabel("Map type", { exact: true }).selectOption(i);
    await button(p, "Generate map").click();
    await expect(button(p, "Run search")).toBeEnabled();
    await button(p, "Run search").click();
    await button(p, "Jump to end").click();
    await expect(p.locator(".metrics strong").first()).toHaveText(
      /^\d+\.?\d*$/,
    );
    maps.add(await gridBytes(p));
    await shot(p, info, ["prim", "kruskal", "caves"][+i - 4]!);
  }
  expect(maps.size).toBe(3);
});

test("Four independent panes share edits and settings across links", async ({
  page: p,
}, info) => {
  await button(p, "Compare").click();
  await p.getByLabel("Pane count").selectOption("4");
  await expect(p.locator(".board")).toHaveCount(4);
  await p.getByLabel("Algorithm C", { exact: true }).selectOption("6");
  await button(p, "Settings D").click();
  await button(p, "4-way").click();
  await button(p, "Close").click();
  await drag(p, 20, 4, 20, 20);
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  await expect(p.locator("tbody tr")).toHaveCount(4);
  const costs = await p.locator("tbody td:nth-child(3)").allTextContents();
  expect(costs[0]).toBe(costs[1]);
  expect(+costs[0]!).toBeGreaterThan(28.657);
  expect(costs[3]).not.toBe(costs[0]);
  await shot(p, info, "four");
  await button(p, "Share").click();
  const url = await p
    .getByRole("textbox", { name: "Scenario link" })
    .inputValue();
  await p.goto("about:blank");
  await p.goto(url);
  await expect(p.getByLabel("Algorithm C", { exact: true })).toHaveValue("6");
  await p.setViewportSize({ width: 390, height: 844 });
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  await shot(p, info, "four-mobile");
  await button(p, "Metrics").click();
  await expect(
    p.getByRole("dialog").getByRole("row").nth(2).getByRole("cell"),
  ).toHaveText(costs);
});
test("Diff shows expanded sets at the current step", async ({
  page: p,
}, info) => {
  await button(p, "Compare").click();
  await p.getByLabel("Algorithm B", { exact: true }).selectOption("7");
  await button(p, "Diff").click();
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  const colors = () =>
    p.locator("[data-layer=state]").evaluateAll((list) =>
      list.map((el) => {
        const c = el as HTMLCanvasElement,
          pixels = c
            .getContext("2d")!
            .getImageData(0, 0, c.width, c.height).data;
        const rgb = new Set<number>();
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i + 3] === 255)
            rgb.add(pixels[i]! * 65536 + pixels[i + 1]! * 256 + pixels[i + 2]!);
        return [...rgb].sort();
      }),
    );
  const sets = await colors();
  expect(sets[0]).toEqual(sets[1]);
  expect(sets[0]).toContain(0x2563eb);
  expect(sets[0]).toContain(0x94a3b8);
  expect(sets[0]).toContain(0xea580c);
  await shot(p, info, "diff");
  await button(p, "Jump to start").click();
  expect(await colors()).toEqual([[], []]);
  await button(p, "Jump to end").click();
  await button(p, "Diff").click();
  expect((await colors())[0]).not.toContain(0x2563eb);
});
test("Cancel a suite, rerun in isolation and export all measurements", async ({
  page: p,
}, info) => {
  await button(p, "Benchmark").click();
  const dlg = p.getByRole("dialog");
  await dlg.getByLabel("Seeds per size").fill("100");
  await dlg.getByLabel("Seeds per size").blur();
  await button(p, "Run benchmark").click();
  await button(p, "Cancel benchmark").click();
  await expect(dlg.getByRole("status")).toContainText("Cancelled");
  await dlg.getByLabel("Seeds per size").fill("2");
  await dlg.getByLabel("Seeds per size").blur();
  await button(p, "Run benchmark").click();
  await expect(dlg.getByRole("status")).toContainText("Complete · 6 / 6", {
    timeout: 20000,
  });
  await expect(dlg.locator("tbody tr")).toHaveCount(9);
  await expect(dlg.locator("tbody svg")).toHaveCount(18);
  await shot(p, info, "benchmark");
  await axe(p);
  if (info.project.name !== "esr") {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      button(p, "Export CSV").click(),
    ]);
    const { readFile } = await import("node:fs/promises");
    const data = await readFile(await d.path(), "utf8");
    expect(data.split("\r\n")).toHaveLength(19);
    expect(data).toContain("Dijkstra");
  }
  await button(p, "Close").click();
  await expect(button(p, "Run search")).toBeEnabled();
});
test("Pseudocode and heuristic overlays follow the Wasm trace", async ({
  page: p,
}, info) => {
  await p.getByText("Pseudocode & overlays").click();
  await p.getByLabel("Heuristic heatmap").check();
  await p.getByLabel("Cell costs and parent arrows").check();
  await p.getByLabel("Playback speed").press("Home");
  await button(p, "Run search").click();
  await button(p, "Pause").click();
  await button(p, "Jump to start").click();
  await button(p, "Step forward").click();
  const step = p.locator("li[aria-current=step]");
  await expect(step).toHaveText("Insert start with cost 0");
  await button(p, "Step forward").click();
  await expect(step).toHaveText("Expand minimum g + h");
  await button(p, "Jump to end").click();
  await expect(step).toHaveText("Trace and display route");
  await shot(p, info, "heatmap");
  const alpha = await p
    .locator("[data-layer=path]")
    .evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      return d.some((v, i) => i % 4 === 3 && v > 65 && v < 80);
    });
  expect(alpha).toBeTruthy();
  await button(p, "Zoom in").click();
  await button(p, "Zoom in").click();
  await button(p, "Zoom in").click();
  await step.scrollIntoViewIfNeeded();
  await shot(p, info, "costs");
});
test("Ordered waypoint costs and nearest goals survive sharing", async ({
  page: p,
}, info) => {
  await p.getByText("Goals & waypoints").click();
  await button(p, "Inspect").click();
  await drag(p, 10, 2, 10, 2);
  await button(p, "Add waypoint").click();
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  await expect(p.locator(".legs")).toContainText("Leg costs");
  await shot(p, info, "waypoint");
  await button(p, "Clear extra stops").click();
  await drag(p, 9, 10, 9, 10);
  await button(p, "Add goal").click();
  await button(p, "Share").click();
  const url = await p
    .getByRole("textbox", { name: "Scenario link" })
    .inputValue();
  await p.goto("about:blank");
  await p.goto(url);
  await p.getByText(/Goals & waypoints/).click();
  await button(p, "Run search").click();
  await button(p, "Jump to end").click();
  await expect(p.locator(".legs")).toContainText("Reached G2 · Total 3");
  await shot(p, info, "goals");
  await p.getByLabel("Algorithm", { exact: true }).selectOption("7");
  await expect(p.getByText(/Incompatible settings/)).toBeVisible();
  await button(p, "Run search").click();
  await expect(p.getByRole("alert")).toContainText(
    "Nearest-goal search requires",
  );
});
test("JPS displays jump rays and blocks invalid moves", async ({
  page: p,
}, info) => {
  await p.getByLabel("Algorithm", { exact: true }).selectOption("8");
  await button(p, "4-way").click();
  await expect(p.getByText(/JPS requires weight 1/)).toBeVisible();
  await button(p, "8-way").click();
  await expect(p.getByText("Guaranteed optimal")).toBeVisible();
  await p.getByLabel("Playback speed").press("Home");
  await button(p, "Run search").click();
  await button(p, "Pause").click();
  await button(p, "Jump to start").click();
  for (let i = 0; i < 3; i++) await button(p, "Step forward").click();
  await p.getByText("Pseudocode & overlays").click();
  await expect(p.locator("li[aria-current=step]")).toHaveText(
    "Scan ray to next jump point",
  );
  await button(p, "Jump to end").click();
  await expect(p.locator(".metrics strong").first()).toHaveText("28.657");
  await shot(p, info, "jps");
});
test("Live endpoint search updates before release and preserves undo", async ({
  page: p,
}) => {
  await p.getByLabel("Live endpoint search").check();
  const a = await point(p, 33, 14),
    b = await point(p, 10, 10);
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  await p.mouse.move(b.x, b.y, { steps: 6 });
  await expect(p.locator(".metrics strong").first()).toHaveText("4");
  await p.mouse.up();
  await expect(button(p, "Replay")).toBeVisible();
  await button(p, "Undo").click();
  await expect(p.locator(".board")).toHaveAttribute(
    "aria-label",
    /Goal column 33, row 14/,
  );
  await expect(button(p, "Run search")).toBeEnabled();
});
