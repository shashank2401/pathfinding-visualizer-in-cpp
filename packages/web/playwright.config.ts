import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4173/pathfinding-visualizer-in-cpp/";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60000,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    actionTimeout: 12000,
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "firefox", use: { browserName: "firefox" } },
    {
      name: "webkit",
      retries: process.env.CI ? 1 : 0,
      use: { browserName: "webkit", trace: "retain-on-failure" },
    },
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        launchOptions: process.env.PF_CHROMIUM
          ? { executablePath: process.env.PF_CHROMIUM }
          : {},
      },
    },
  ],
  webServer: {
    command: "vite preview --port 4173 --strictPort --host 127.0.0.1",
    url: baseURL,
  },
});
