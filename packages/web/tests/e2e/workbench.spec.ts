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
