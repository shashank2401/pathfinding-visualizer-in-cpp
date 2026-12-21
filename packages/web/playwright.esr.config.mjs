// Optional Linux fallback for stock Firefox when the bundled builds are unavailable.
import cfg from "./playwright.config.ts";
if (!process.env.PF_FIREFOX || !process.env.PF_DOWNLOADS)
  throw Error(
    "Set PF_FIREFOX and PF_DOWNLOADS to the executable and a dedicated downloads directory",
  );
export default {
  ...cfg,
  timeout: 60000,
  projects: [
    {
      name: "esr",
      use: {
        browserName: "_bidiFirefox",
        launchOptions: {
          executablePath: process.env.PF_FIREFOX,
          firefoxUserPrefs: {
            "browser.download.dir": process.env.PF_DOWNLOADS,
            "browser.download.folderList": 2,
          },
        },
      },
    },
  ],
};
