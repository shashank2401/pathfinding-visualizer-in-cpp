# Cloud Development & Deployment Plan: Pathfinding Visualizer v2

## 1. Cloud-First Development & Verification Architecture

The entire v2 development, C++/Wasm compilation, automated verification, and visual screenshot inspection workflow runs **100% inside a cloud Linux development environment** without requiring local PC setup.

### 1.1 Capability Matrix (Verified on Cloud Linux VM)

| Capability | Status on Cloud VM (Ubuntu 24.04.5 LTS) | Setup / Notes |
|---|---|---|
| **Native C++20 Build & Sanitizers** | **Verified Preinstalled** (`g++ 13.3.0`, `clang++ 18.1.3`, `cmake 3.28.3`, `ninja`) | Catch2 fetched via CMake `FetchContent`. |
| **Frontend Toolchain** | **Verified Preinstalled** (`node v22.23.5`, `npm 12.2.2`, `python3 3.12.16`) | `npm --prefix packages/web ci`. |
| **Emscripten SDK (`emcc` / `emcmake`)** | **Scripted Setup** (not preinstalled) | Installed cleanly into `~/.emsdk` via `scripts/setup-cloud-env.sh` with a pinned release version. |
| **Headless Browser E2E & Visual Screenshots** | **Verified Preinstalled CLI** (`playwright` on PATH; Chromium via `npx playwright install chromium`) | Runs against `vite preview`, captures desktop & mobile PNG screenshots for visual inspection directly in cloud/CI artifacts. |
| **Optional P2 Headless SFML 3.x** | **Verified `xvfb` Preinstalled**; apt `libsfml-dev` is **`2.6.1` (incompatible with SFML 3.0)** | Deferred to P2. When enabled (`-DPF_BUILD_SFML=ON`), fetches SFML 3.x via CMake `FetchContent` + X11/OpenGL/FreeType dev libs, launched under `xvfb-run -a`. |
| **GitHub Operations (`gh` CLI)** | **Verified Connected** | Branching, PRs, and Actions inspection directly from cloud VM. |
| **Requires External / Manual Action** | **Outside cloud sandbox** | (1) One-time GitHub Repo Settings → Pages → Source = **"GitHub Actions"** (allow deploying from `v2-development` under environment deployment branch policy if configured); (2) Manual physical mobile touch & native Apple Safari testing outside Linux WebKit. |

### 1.2 Reproducible Cloud Setup Script (`scripts/setup-cloud-env.sh` — Planned for M0)
```bash
#!/usr/bin/env bash
set -euo pipefail

EMSDK_VERSION="5.0.1" # Pin exact tested Emscripten version during M0
EMSDK_DIR="${HOME}/.emsdk"

if [ ! -d "${EMSDK_DIR}" ]; then
  git clone --depth 1 https://github.com/emscripten-core/emsdk.git "${EMSDK_DIR}"
fi
"${EMSDK_DIR}/emsdk" install "${EMSDK_VERSION}"
"${EMSDK_DIR}/emsdk" activate "${EMSDK_VERSION}"

npm --prefix packages/web ci
npx --prefix packages/web playwright install chromium
```

### 1.3 Minimal Proof-of-Concept (M0) Validation Plan
Before building the full algorithm library or UI, validate the complete **C++20 → Emscripten Wasm → Web Worker → HTML5 Canvas → Playwright** pipeline in Milestone M0:
1. Create `packages/core` with flat 1D `Grid`, 16-byte `SearchEvent`, minimal `Dijkstra`, and Catch2 tests + minimal independent Bellman-Ford oracle.
2. Create `packages/wasm/src/wasm_api.cpp` exporting `_pf_create_context`, `_pf_run_search`, `_pf_destroy_context`.
3. Build natively (`native-asan` + `native-release`) and to Wasm (`wasm-release`).
4. Run Node.js Native CLI ↔ Wasm parity smoke test (verifying both Wasm linear memory copy-out and exact cost parity).
5. Scaffold minimal `packages/web` (Vite + React + TS + 1 Web Worker + 1 Canvas) solving a `20×20` grid with clickable walls and passing 1 Playwright E2E test mounted at `/pathfinding-visualizer-in-cpp/`.

---

## 2. Static Hosting Platform Comparison (Zero-Backend)

Verified against official platform documentation (December 2026):

| Criterion | **GitHub Pages (Approved)** | **Cloudflare Pages** | **Vercel (Hobby)** | **Netlify (Free)** |
|---|---|---|---|---|
| **Free-Tier Limits** | Free for public repos; **1 GB** site hard limit; **100 GB/mo** soft bandwidth (rate-limited, never billed); 10 min deploy timeout. | Free tier; unlimited static bandwidth; 500 deploys/mo; 25 MiB max file. | Free non-commercial Hobby tier; pauses on overage. | Credit-based free plan; 1 concurrent build. |
| **Wasm MIME (`application/wasm`)** | Native, automatic + gzip/Brotli. | Native, automatic. | Native, automatic. | Native, automatic. |
| **Custom Headers (`COOP`/`COEP`)** | Not supported natively. *(Not needed — single-threaded Wasm + Web Workers uses zero `SharedArrayBuffer`!)* | Supported via `_headers`. | Supported via `vercel.json`. | Supported via `_headers`. |
| **PR Previews** | No native per-PR URL. **Approved approach:** CI-uploaded Playwright screenshots + `dist/` build artifacts on every PR. | Built-in preview URLs. | Built-in preview URLs. | Built-in Deploy Previews. |
| **Base Path** | `/pathfinding-visualizer-in-cpp/` via Vite `base`. | Root domain. | Root domain. | Root domain. |
| **Accounts & Complexity** | **Lowest** — lives natively in GitHub with OIDC deploy; zero external accounts or secrets. | Requires external Cloudflare account. | Requires external Vercel account. | Requires external Netlify account. |

### Approved Hosting & Deployment Policy
- **Platform**: **GitHub Pages** (`https://shashank2401.github.io/pathfinding-visualizer-in-cpp/`).
- **Initial Deployment Trigger**: **Manual `workflow_dispatch` from `v2-development` only** — never modifies `main` and never auto-deploys unreviewed pushes.
- **PR Review Previews**: CI uploads Playwright HTML reports, desktop/mobile screenshots, and the built `dist/` bundle as workflow artifacts (no external preview host needed).

---

## 3. GitHub Actions CI/CD Pipeline Design

> [!IMPORTANT]
> **Verified Action Update (April 2026)**: Use the official **`emscripten-core/setup-emsdk@v15`** with a pinned `version` (replacing the deprecated `mymindstorm/setup-emsdk`).

### 3.1 CI Workflow (`.github/workflows/ci.yml`) — PRs & Pushes on `v2-development`

```yaml
name: CI

on:
  pull_request:
    branches: [v2-development]
  push:
    branches: [v2-development]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  cpp-native:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - name: Configure & Test Native ASan/UBSan
        run: |
          cmake --preset native-asan -G Ninja
          cmake --build --preset native-asan
          ctest --preset native-asan --output-on-failure
      - name: Build Native Release CLI (for Wasm Parity)
        run: |
          cmake --preset native-release -G Ninja
          cmake --build --preset native-release --target pf_cli
      - uses: actions/upload-artifact@v4
        with:
          name: pf-cli-linux
          path: build/native-release/apps/cli/pf_cli

  wasm-and-web:
    runs-on: ubuntu-24.04
    needs: cpp-native
    steps:
      - uses: actions/checkout@v4
      - uses: actions/download-artifact@v4
        with:
          name: pf-cli-linux
          path: build/native-release/apps/cli
      - run: chmod +x build/native-release/apps/cli/pf_cli

      - name: Setup Emscripten SDK
        uses: emscripten-core/setup-emsdk@v15
        with:
          version: "5.0.1"
          actions-cache-folder: "emsdk-cache"

      - name: Build WebAssembly Module
        run: ./scripts/build-wasm.sh

      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "npm"
          cache-dependency-path: packages/web/package-lock.json

      - run: npm --prefix packages/web ci

      - name: Lint, Typecheck, Unit & Native-Wasm Parity Tests
        env:
          PF_CLI_PATH: ${{ github.workspace }}/build/native-release/apps/cli/pf_cli
        run: |
          npm --prefix packages/web run lint
          npm --prefix packages/web run typecheck
          npm --prefix packages/web run test:ci

      - name: Production Build (GitHub Pages Base Path)
        env:
          VITE_BASE_PATH: /pathfinding-visualizer-in-cpp/
        run: npm --prefix packages/web run build

      - name: Install Playwright Chromium & Run E2E + Visual Screenshots
        run: |
          npx --prefix packages/web playwright install --with-deps chromium
          npm --prefix packages/web run test:e2e

      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report-and-screenshots
          path: |
            packages/web/playwright-report/
            packages/web/test-results/
          retention-days: 14

      - uses: actions/upload-artifact@v4
        with:
          name: web-dist-artifact
          path: packages/web/dist/
          retention-days: 7
```

### 3.2 Manual GitHub Pages Deployment Workflow (`.github/workflows/deploy-pages.yml`)

Triggered **manually** (`workflow_dispatch`) from `v2-development` (note: in GitHub Repo Settings → Environments → `github-pages`, allow `v2-development` as an allowed deployment branch so manual dispatch from `v2-development` succeeds without modifying `main`):

```yaml
name: Deploy to GitHub Pages (Manual)

on:
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: emscripten-core/setup-emsdk@v15
        with:
          version: "5.0.1"
          actions-cache-folder: "emsdk-cache"
      - run: ./scripts/build-wasm.sh
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "npm"
          cache-dependency-path: packages/web/package-lock.json
      - run: npm --prefix packages/web ci
      - name: Build Production Bundle
        env:
          VITE_BASE_PATH: /pathfinding-visualizer-in-cpp/
        run: npm --prefix packages/web run build
      - name: Verify Build Output & Wasm Asset
        run: |
          test -f packages/web/dist/index.html
          find packages/web/dist -name "*.wasm" | grep -q .
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: packages/web/dist

  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-24.04
    needs: build
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

### 3.3 Subpath Asset Resolution & Rollback
- `vite.config.ts` uses `base: process.env.VITE_BASE_PATH ?? '/pathfinding-visualizer-in-cpp/'`.
- `search.worker.ts` resolves `pf_engine.wasm` via `new URL('./pf_engine.wasm', import.meta.url).href` inside Emscripten's `locateFile`, verified by Playwright serving `dist/` under `/pathfinding-visualizer-in-cpp/`.
- **Rollback**: Re-run `deploy-pages.yml` manually from any prior known-good commit/tag on `v2-development` (`< 2 min` turnaround), with zero PAT secrets (OIDC `id-token: write`).
