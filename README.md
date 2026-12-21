# Pathfinding Lab

An interactive, browser-based pathfinding visualization, comparison, and benchmarking platform powered by a **C++20 algorithm engine compiled to WebAssembly**. Everything runs locally in your browser with no backend, accounts, external database, or cookies (the hosted demo uses privacy-friendly, cookieless [GoatCounter](https://www.goatcounter.com/) pageview counts).

**Live Demo:** https://shashank2401.github.io/pathfinding-visualizer-in-cpp/

![Explore mode solving a seeded backtracking maze with A* Search in light theme](docs/screenshots/explore-light.png)

---

## Features

- **Real C++20 Engine in the Browser**: All pathfinding algorithms and procedural map generators execute from a single C++20 codebase compiled to WebAssembly via Emscripten and run inside Web Workers, keeping the UI responsive on large grids.
- **Interactive Grid Editor**: Grids from `5 × 5` up to `256 × 256` with click-and-drag wall painting (Bresenham stroke interpolation), weighted terrain brushes (`1–99`), eraser, draggable Start (`S`) and Goal (`G`), 100-step Undo/Redo, zoom/pan, keyboard navigation, and mobile Paint/Pan controls.
- **Movement, Heuristics & Multi-Stop Routes**:
  - 4-way and 8-way movement with configurable corner-cutting (`Never`, `At most one wall`, `Always`) and custom straight ($\alpha$) and diagonal ($\beta$) step costs (`Geometric`, `Uniform`, `10 / 14`, or `Custom`).
  - Five heuristics (`Octile`, `Euclidean`, `Manhattan`, `Chebyshev`, `Zero`) and three strict secondary tie-breakers (`Cell index`, `Higher g`, `Cross product`).
  - Up to 8 **ordered waypoints** (with per-leg and total costs) or **alternative goals** (nearest-goal search).
- **Timeline Inspection & Learning**:
  - Play, pause, step forward/backward, variable speed (`1 ev/s` to `Instant`), and random-access timeline scrubbing backed by a sparse keyframe cache.
  - **Node Inspector** showing `(x, y)`, terrain weight, search state, `g(n)`, `h(n)`, `f(n)`, parent direction, and discovery/expansion step.
  - Optional **Pseudocode & overlays** (synchronized active step highlighting, zoomed-in `g`/`h`/`f` labels and parent arrows at `≥ 36 px/cell`, heuristic distance heatmap) and **Live endpoint search** while dragging `S`/`G` on grids up to `100 × 100`.
  - **Learn** drawer with 8 curated interactive counterexamples (Octile vs. Chebyshev, concave trap, weighted swamp, corner-cutting illusion, tie-breaking plateau, Weighted A\* trade-off, inadmissible Manhattan on 8-way grids, and unreachable island).
- **Side-by-Side Comparison & Multi-Seed Benchmarking**:
  - **Compare** 2 or 4 algorithm configurations on the same editable grid with synchronized playback (by step count or percentage), **Exploration Diff** overlay (`Only A`, `Only B`, `Both`), deterministic "Why results differ" summary, and cost ratios (`Cost / C*`) against matching optimal baselines.
  - **Benchmark** runs cancellable multi-seed suites (`1–100` seeds across `25²`–`256²` grids) inside a dedicated Worker, reporting pure C++ compute median and IQR (warm-up + 7 timed batches with trace recording disabled), SVG comparison bars, and CSV/JSON export.
- **Local Persistence, Sharing & Export**:
  - Save up to 50 named scenarios locally (`IndexedDB` with `localStorage` fallback), import/export schema-validated v1 JSON (up to 2 MiB), share compressed `#s=v1.` URL links (up to 4,000 characters), and export high-DPI PNG snapshots or JSON metrics.

![Compare mode running Dijkstra and A* Search side by side in dark theme](docs/screenshots/compare-dark.png)

![Benchmark lab comparing Dijkstra, A* Octile, and Weighted A* across seeded division mazes](docs/screenshots/benchmark-dark.png)

---

## Supported Algorithms & Guarantees

Edge cost for stepping from cell $u$ to walkable cell $v$ is $\text{step}(u, v) \times \text{weight}(v)$. Optimality badges are computed directly by the C++ engine (`evaluateOptimality`) for the active grid, movement rules, step costs, and heuristic.

| Algorithm | Optimality Guarantee | Notes & Limitations |
| --- | --- | --- |
| **Breadth-First Search (BFS)** | Optimal only on uniform terrain with equal step costs | Minimizes hop count; flags non-optimal on weighted terrain or when $\alpha \ne \beta$. |
| **Depth-First Search (DFS)** | Non-optimal | Iterative stack traversal (safe on `256 × 256` corridors); useful as a baseline. |
| **Dijkstra** | Always optimal ($w \ge 0$) | Exact shortest-path reference for weighted and geometric grids. |
| **A\* Search** | Optimal when heuristic is admissible | Supports all 5 heuristics and strict secondary tie-breaking; flags inadmissible configurations (e.g., Manhattan when $\beta < 2\alpha$, Euclidean when $\beta < \sqrt{2}\alpha$, Octile when $\beta < \alpha$). |
| **Greedy Best-First** | Non-optimal | Orders purely by $h(n)$; fast on open maps, vulnerable to concave traps. |
| **Weighted A\*** | Bounded ($\le w \cdot C^*$ with consistent admissible $h$, $w \in [1, 5]$) | Trades path optimality for fewer expansions; reduces to A\* at $w = 1$. |
| **Bidirectional BFS** | Optimal only on uniform terrain with equal step costs | Layer-by-layer expansion from the smaller frontier; single-goal only (no nearest-goal mode). |
| **Bidirectional Dijkstra** | Always optimal ($w \ge 0$) | Preserves asymmetric forward destination costs in reverse traversal and terminates only when $\min(Q_F) + \min(Q_B) \ge \mu$; single-goal only. |
| **Jump Point Search (JPS)** | Optimal on supported grids | Iterative JPS+ ray sweeps with full step-by-step path reconstruction; requires unit terrain (`weight = 1`), single goal, no waypoints, 8-way movement, strict corners (`Never`), $\alpha \le \beta \le 2\alpha$, and admissible `Octile` or `Euclidean`. |

Additional operational limits:
- Event recording is capped at **1,000,000 events** (16 MB) per run to bound browser memory; if truncated, the search still completes with exact final path and metrics.
- Compute timings reflect browser clock resolution and host CPU contention and are intended for relative comparison rather than cross-machine SLAs.

---

## Procedural Map Generators

All 7 generators run deterministically in C++20 using a 64-bit `SplitMix64` PRNG and a visible numeric seed:

1. **Random walls** — configurable obstacle density (`5%–60%`) and optional solvability guarantee.
2. **Backtracking maze** — iterative spanning-tree maze with optional braiding (`0%–30%` loops).
3. **Division maze** — recursive room-and-doorway structure.
4. **Weighted terrain** — multi-octave smooth value noise (`weights 1–20`) with optional impassable ridge walls.
5. **Prim's maze** — randomized Prim spanning tree with high branching.
6. **Kruskal's maze** — Union-Find randomized spanning tree.
7. **Cellular caves** — `B5678/S45678` smoothing retaining the largest 4-connected cavern with connected endpoints.

---

## Architecture & Technology Stack

```text
packages/core/   Pure C++20 library (zero external runtime deps: Grid, 9 algorithms, 7 generators, 16-byte SearchEvent)
packages/wasm/   Thin Emscripten C ABI bridge -> single-threaded WebAssembly (pf_engine.wasm)
packages/web/    React 19, TypeScript (strict), Vite, Tailwind CSS v4, Radix UI, Zustand, Zod, HTML5 2D Canvas
apps/cli/        Native C++20 CLI runner (JSON stdin -> metrics/path stdout for Native <-> Wasm parity)
tests/cpp/       Catch2 suite + independent reference oracles (Bellman-Ford, standalone Dijkstra & BFS)
```

- **No Algorithm Duplication**: `packages/core` compiles natively (GCC/Clang with ASan/UBSan) and to single-threaded WebAssembly via Emscripten (`-O3 -flto -fno-exceptions -fno-rtti -ffp-contract=off`).
- **Web Workers & Binary Event Transport**: Each comparison pane runs an independent Wasm instance in a standard Web Worker (requiring no `COOP`/`COEP` headers or `SharedArrayBuffer`, so it deploys cleanly on static hosts like GitHub Pages). After `_pf_run_search` completes, the Worker copies compact 16-byte `SearchEvent` and path buffers out of Wasm linear memory once into standalone `ArrayBuffer`s and hands them to the main thread via zero-copy `Transferable` `postMessage`.
- **Off-React 2D Canvas Rendering**: Playback runs imperatively in `requestAnimationFrame` over a 4-layer HiDPI 2D Canvas (`terrain`, `state`, `path`, `cursor`), using incremental dirty-cell painting during playback and `ImageData` blitting when zoomed out.

---

## Local Setup & Build

### Prerequisites
- Linux (Ubuntu 24.04 tested), **CMake 3.24+**, **Ninja**, **GCC** (C++20) and **Clang** (with ASan/UBSan), **Python 3**, **Git**, **Node.js 22+**, and **npm**.
- First-time setup installs **Emscripten 5.0.1** (`~/.emsdk`), locked frontend dependencies, and Playwright browsers.

### Build & Run Locally

```bash
git clone https://github.com/shashank2401/pathfinding-visualizer-in-cpp.git
cd pathfinding-visualizer-in-cpp

# 1. Install Emscripten 5.0.1, npm dependencies, and Playwright Chromium
./scripts/setup-cloud-env.sh
source ~/.emsdk/emsdk_env.sh

# 2. Build the WebAssembly engine -> packages/web/src/wasm/pf_engine.{js,wasm}
./scripts/build-wasm.sh

# 3. Start the Vite dev server (open http://localhost:5173/pathfinding-visualizer-in-cpp/)
cd packages/web
npm run dev
```

Rebuild WebAssembly (`./scripts/build-wasm.sh`) whenever you edit C++ files in `packages/core` or `packages/wasm`.

---

## Testing & Verification

```bash
# Native C++20 tests under AddressSanitizer & UndefinedBehaviorSanitizer
cmake --preset native-asan
cmake --build --preset native-asan
ctest --preset native-asan --output-on-failure

# Native release CLI (used as reference for Native <-> Wasm parity tests)
cmake --preset native-release
cmake --build --preset native-release --target pf_cli

# WebAssembly build, frontend lint, strict typecheck, unit + parity tests, dist verification, and Playwright E2E
./scripts/build-wasm.sh
cd packages/web
npm run lint
npm run typecheck
npm run test:ci
VITE_BASE_PATH=/pathfinding-visualizer-in-cpp/ npm run build
node ../../scripts/verify-dist.mjs
npm run test:e2e
```

---

## Manual GitHub Pages Deployment

1. Confirm `Verify v2` CI is green on `main`.
2. Ensure **Settings → Pages → Build and deployment → Source** is set to **GitHub Actions** and **Settings → Environments → `github-pages`** allows deployments from `main`.
3. Run **Actions → Deploy v2 to GitHub Pages → Run workflow** on branch `main`. Playwright E2E tests must pass before the site artifact is uploaded and deployed.

---

## Contributing

Contributions, bug reports, and algorithmic test cases are welcome:

1. Fork the repository and create a branch from `main`.
2. Keep algorithm logic inside `packages/core` (do not duplicate search logic in TypeScript) and add Catch2 / independent-oracle tests for any algorithmic change.
3. Run native sanitizer tests, `npm run lint`, `npm run typecheck`, `npm run test:ci`, and `npm run test:e2e` before opening a pull request against `main`.

---

## License & Legacy Version

- Licensed under the [MIT License](LICENSE). Third-party software and bundled SIL OFL 1.1 fonts (`Inter`, `JetBrains Mono`) are attributed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
- The original standalone C++/SFML 3.0 desktop application is preserved untouched on the [`v1-legacy`](https://github.com/shashank2401/pathfinding-visualizer-in-cpp/tree/v1-legacy) branch.
