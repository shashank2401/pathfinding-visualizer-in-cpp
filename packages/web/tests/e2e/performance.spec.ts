import { test, expect } from "@playwright/test";
import { blank } from "../../src/engine/editor";
import { encodeUrl, capture } from "../../src/engine/scenario";

test("record browser performance samples on the Pages build", async ({
  page: p,
  browserName,
}, info) => {
  test.skip(browserName !== "chromium", "CDP measurements require Chromium");
  const session = await p.context().newCDPSession(p);
  const results: object[] = [];
  const url = async (size: number, compare: boolean) => {
    const g = blank(size, size);
    const rle: number[] = [];
    for (let left = g.cells.length; left > 0; left -= 255)
      rle.push(Math.min(left, 255), 1);
    return encodeUrl(
      {
        ...capture(),
        width: size,
        height: size,
        start: 0,
        goal: size * size - 1,
        rle,
        config: compare ? capture().config : [2, 0, 8, 0, 1, 1, Math.SQRT2, 1],
        compare,
      },
      String(info.project.use.baseURL),
    );
  };
  await p.goto("./");
  await expect(p.getByText("Ready", { exact: true })).toBeVisible();
  for (const [size, compare] of [
    [100, false],
    [100, true],
    [256, false],
  ] as const) {
    await p.goto("about:blank");
    await p.goto(await url(size, compare));
    await expect(p.locator(".board").first()).toHaveAttribute(
      "aria-label",
      new RegExp("Goal column " + (size - 1)),
    );
    await expect(p.getByText("Ready", { exact: true })).toBeVisible();
    await p.evaluate(() => {
      const durations: number[] = [];
      new PerformanceObserver((list) =>
        durations.push(...list.getEntries().map((e) => e.duration)),
      ).observe({ type: "longtask" });
      Object.assign(window, { durations });
    });
    await p.getByRole("button", { name: "Run search" }).click();
    await expect(p.getByRole("button", { name: "Pause" })).toBeVisible();
    const stats = await p.evaluate(
      () =>
        new Promise<object>((resolve) => {
          let frames = 0;
          const start = performance.now();
          function next() {
            frames++;
            const elapsed = performance.now() - start;
            if (elapsed < 1500) {
              requestAnimationFrame(next);
              return;
            }
            resolve({
              fps: (frames * 1000) / elapsed,
              longTasks: Reflect.get(window, "durations"),
              marks: performance
                .getEntriesByType("mark")
                .map((e) => [e.name, (e as PerformanceMark).detail]),
            });
          }
          requestAnimationFrame(next);
        }),
    );
    results.push({
      size,
      compare,
      ...stats,
      heap: await session.send("Runtime.getHeapUsage"),
    });
  }
  console.log(JSON.stringify(results));
  await info.attach("performance", {
    body: JSON.stringify(results, null, 2),
    contentType: "application/json",
  });
});
