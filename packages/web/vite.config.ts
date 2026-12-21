import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwind()],
  resolve: {
    alias: process.env.VITEST
      ? []
      : [
          {
            find: /^(node:)?module$/,
            replacement: new URL(
              "./src/wasm/browser-module.ts",
              import.meta.url,
            ).pathname,
          },
        ],
  },
  base: process.env.VITE_BASE_PATH || "/pathfinding-visualizer-in-cpp/",
  worker: { format: "es" },
  build: { target: "es2022", license: { fileName: "licenses.md" } },
});
