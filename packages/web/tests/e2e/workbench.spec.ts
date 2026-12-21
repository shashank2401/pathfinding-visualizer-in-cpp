import { test, expect } from "@playwright/test";
test("Worker Dijkstra", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("./");
  await expect(page.getByText("Ready")).toBeVisible();
  await page.getByText("Run Dijkstra").click();
  await expect(page.getByText("Cost 26.87", { exact: false })).toBeVisible();
  expect(errors).toEqual([]);
  await info.attach("Dijkstra", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
});
