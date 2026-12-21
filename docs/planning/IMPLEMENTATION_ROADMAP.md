# Implementation Roadmap & Engineering Standards: Pathfinding Visualizer v2

> [!IMPORTANT]
> **Primary Priority & Branching Discipline**:
> 1. Branch `main` remains **completely untouched**. All v2 development runs on `v2-development`.
> 2. **A working vertical slice (`M0`) and complete P0 functionality (`M1–M3`) strictly take precedence over optional P1 (`M4`) and P2 (`M5`) enhancements.** Do not pull P1/P2 scope forward into P0 milestones.

---

## 1. Iteration Sequence

```mermaid
flowchart LR
    subgraph PrimaryTrack["Primary Delivery Track (P0 — Mandatory for v2.0)"]
        M0["M0: C++→Wasm→Browser\nVertical Slice PoC"]
        M1["M1: Core C++20 Engine\n6 P0 Algos + 4 Generators\n+ Independent Oracle"]
        M2["M2: Explore Workbench\n2D Canvas + Controls\n+ Scrub + Inspector"]
        M3["M3: 2-Pane Compare Lab,\nLearn, Share & Manual\nGitHub Pages (v2.0)"]
    end

    subgraph OptionalTrack["Post-v2.0 Optional Enhancements"]
        M4["M4 (P1): Bi-Dir, JPS,\nDiff Overlay, Batch Bench,\nPseudocode Sync"]
        M5["M5 (P2): IDA*, D* Lite\n+ Replanning, Deferred\nNative SFML Adapter"]
    end

    M0 --> M1 --> M2 --> M3 -.-> M4 -.-> M5
```

---

## 2. Primary Track — Vertical Slice & Complete P0 (`M0–M3`)

### Milestone M0 — C++20 → WebAssembly → Browser Vertical Slice (P0 Foundation)
- **Objective**: Prove the entire C++20 → Emscripten Wasm → Web Worker → Canvas → Playwright pipeline on `v2-development` before building broad features.
- **Scope & Features**:
  - Add approved **MIT `LICENSE`**, `THIRD_PARTY_LICENSES.md`, root `CMakeLists.txt`, `CMakePresets.json`, `scripts/setup-cloud-env.sh`, `scripts/build-wasm.sh`.
  - Minimal `packages/core`: flat 1D `Grid`, 16-byte POD `SearchEvent`, minimal `Dijkstra` (configurable `CornerPolicy`).
  - Minimal `packages/wasm`: flat C ABI (`_pf_create_context`, `_pf_run_search`, `_pf_destroy_context`) with explicit Wasm-to-Worker copy-out + Transferable Worker-to-Main handoff.
  - Minimal `apps/cli`: native JSON-in / metrics-out parity runner.
  - Minimal `tests/cpp`: Catch2 + minimal independent `oracleBellmanFord` (no shared grid/algorithm code).
  - Minimal `packages/web`: Vite + React 19 + TS + Tailwind v4 + 1 Web Worker + 1 2D Canvas solving a clickable `20×20` grid.
  - Baseline `.github/workflows/ci.yml`.
- **Acceptance Criteria**:
  - Browser runs C++ Dijkstra in a Web Worker, renders explored cells + shortest path on Canvas, and displays exact geometric cost with zero console errors.
  - `.wasm` loads cleanly when served under `/pathfinding-visualizer-in-cpp/`.
- **Required Tests**: Catch2 + independent Bellman-Ford tests under ASan/UBSan; 1 Native ↔ Wasm parity test; 1 Playwright E2E smoke test + screenshot artifact.
- **Completion Criteria**: CI green end-to-end on `v2-development`.

---

### Milestone M1 — Complete P0 C++20 Engine & Independent Verification (P0 Core)
- **Objective**: Finish and mathematically verify the complete P0 C++20 engine before building the full UI.
- **Scope & Features**:
  - All 6 P0 algorithms: **BFS**, **DFS** (iterative), **Dijkstra**, **A\***, **Greedy Best-First**, **Weighted A\*** (`w ∈ [1.0, 5.0]`).
  - All 5 heuristics (**Octile**, **Euclidean**, **Manhattan**, **Chebyshev**, **Zero**) + authoritative `evaluateOptimality(grid, cfg)` preventing any misleading optimality claims across all custom $(\alpha, \beta)$ and terrain combinations.
  - Strict secondary tie-breaking (`None`, `HigherG`, `CrossProduct`) operating solely on exact $f$-ties.
  - Full movement & terrain settings (`4-dir` / `8-dir`, `CornerPolicy`, custom costs, weights `1–99`).
  - Pure compute benchmark API (`_pf_run_benchmark`, `recordEvents = false`, warm-up + median/IQR).
  - All 4 P0 seeded deterministic generators (`SplitMix64`): **Random Obstacles**, **Recursive Backtracking Maze** (with braid), **Recursive Division Maze**, **Weighted Noise Terrain**.
- **Dependencies**: M0 complete.
- **Acceptance Criteria**:
  - All 6 algorithms and 4 generators callable from both `pf_cli` and Wasm C ABI.
  - `recordEvents = false` matches `recordEvents = true` on path, cost, and node counts.
- **Required Tests**:
  - Independent `oracleBellmanFord` + `oracleDijkstra` + `oracleUnweightedBfs` differential testing on **1,000+ seeded grids** under ASan/UBSan.
  - Exhaustive `evaluateOptimality()` negative-case matrix.
  - 50-scenario Native ↔ Wasm bit-exact parity suite + `memory.grow()` detachment test + 1,000-run leak stress test.
- **Completion Criteria**: 100% C++ + ASan + Wasm parity tests green.

---

### Milestone M2 — P0 Interactive Explore Workbench (P0 UI)
- **Objective**: Deliver a polished, responsive, accessible Explore workspace on top of the verified M1 engine.
- **Scope & Features**:
  - 4-layer HiDPI 2D Canvas (`L0` Terrain/Grid, `L1` Search State with incremental dirty updates + `ImageData` zoom-out mode, `L2` Path polyline + Start/Goal glyphs, `L3` Hover/Cursor).
  - Full grid editor: drag-paint walls (Bresenham interpolation), weighted terrain brush + brush size, eraser, draggable Start/Goal, grid resize (`5×5` to `256×256`), zoom/pan + `Fit`, stroke-level Undo/Redo (`100+` steps), keyboard grid cursor & mobile Paint/Pan toggle.
  - Imperative off-React `PlaybackController` + sparse `KeyframeCache` timeline scrubbing, Play/Pause/Restart/Step Forward/Step Backward, continuous speed slider (`1 ev/s` → `Instant`).
  - Node Inspector (hover & pin: `x, y`, weight, state, `g`, `h`, `f`, step index).
  - Right Config Panel with truthful C++ optimality badges/warnings; delayed No-Path banner (only shown at final step); Light & Dark CVD-safe themes with self-hosted OFL `Inter` + `JetBrains Mono`.
- **Dependencies**: M1 complete.
- **Acceptance Criteria**:
  - Smooth interactive playback and timeline scrubbing measured against `ARCHITECTURE.md §9` goals; zero React re-renders per canvas frame; full WCAG 2.1 AA keyboard navigation.
- **Required Tests**: Vitest Undo/Redo + keyframe-scrub equivalence + `vitest-axe`; Playwright flows 1–4 + desktop/mobile screenshot artifacts.
- **Completion Criteria**: Standalone, production-quality Explore visualizer green in CI.

---

### Milestone M3 — P0 Comparison Lab, Learning, Persistence & Manual GitHub Pages (v2.0 Complete)
- **Objective**: Complete all P0 product features to achieve a full v2.0 release candidate on `v2-development`.
- **Scope & Features**:
  - **2-Pane Synchronized Comparison Lab**: Parallel Web Workers (`WorkerPoolManager`), locked pan/zoom/edit, synchronized playback (`By Step` or `By %`), full metrics table (Path Cost, Steps, Expanded, Discovered, Peak Frontier, Pure C++ Compute Time, Authoritative Optimality Guarantee, Efficiency), and deterministic "Why results differed" summary.
  - **Learning Mode**: 8 curated interactive scenarios (including *Octile vs. Chebyshev*, *Manhattan Inadmissibility on 8-Dir*, *Concave Trap vs. GBFS*, *Weighted Swamp vs. BFS*, *Corner-Cutting Illusion*, *Tie-Breaking Plateau*) + concise per-algorithm Intuition/Optimality/Complexity cards.
  - **Zero-Backend Persistence & Sharing**: `localStorage` preferences, `IndexedDB` saved scenario library, Zod-validated v1 JSON Import/Export, compact RLE + `deflate-raw` + Base64URL Share URL (`#s=v1.…`) with 4,000-char guardrail, high-DPI PNG export, JSON metrics export.
  - **Manual GitHub Pages Workflow**: `.github/workflows/deploy-pages.yml` (`workflow_dispatch` from `v2-development` only) + updated v2 `README.md`.
- **Dependencies**: M2 complete.
- **Acceptance Criteria**:
  - All 8 Playwright E2E flows pass across Chromium, Firefox, and WebKit.
  - Empirical measurements recorded against `ARCHITECTURE.md §9` performance goals (reported honestly, no fabricated claims).
  - `main` remains completely unmodified.
- **Completion Criteria**: **v2.0 P0 Complete** on `v2-development`, ready for owner review and manual GitHub Pages deploy.

---

## 3. Optional Post-v2.0 Track (`M4–M5`)

### Milestone M4 — Optional P1 Enhancements (v2.1)
- **Scope**: Bidirectional BFS, Bidirectional Dijkstra (reversed backward edge costs + exact $\min_F + \min_B \ge \mu$ termination), Jump Point Search (uniform 8-dir, `CornerPolicy::Never`, iterative `jump`), Prim's/Kruskal's/Cellular Automata generators, multi-goal & ordered waypoints, 4-pane comparison, **Exploration Diff Overlay**, multi-seed **Batch Benchmark Lab + custom SVG charts + CSV export**, Synchronized Pseudocode drawer, in-cell `g/h/f` + parent vectors + `h(n)` heatmap, live drag-recompute.
- **Verification**: Independent-oracle 1,000-grid differential tests for Bi-Dijkstra (asymmetric weights) and JPS; Playwright Diff & Batch Benchmark + Cancel tests.

### Milestone M5 — Optional P2 Capabilities (v2.2+)
- **Scope**: Budget-capped **IDA\***, **D\* Lite** paired exclusively with Interactive Dynamic Replanning Mode, and **deferred optional thin SFML 3.x native adapter (`apps/native-sfml`)** consuming `packages/core` via CMake `FetchContent` (`-DPF_BUILD_SFML=OFF` by default).
- **Verification**: IDA\* budget-cap tests; D\* Lite 20-step dynamic replan sequence vs. independent oracle; optional SFML 3.x build + `xvfb-run` launch check.

---

## 4. Engineering Standards (Enforced Across All Milestones)

1. **Formatting & Linting**: `clang-format` on C++20; ESLint + Prettier + `tsc --strict` (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) on TypeScript.
2. **Compiler Strictness**: `-Wall -Wextra -Wpedantic -Werror -ffp-contract=off` on GCC/Clang/Emscripten.
3. **Minimal Dependencies**: Zero runtime third-party deps in `packages/core`; lean vetted frontend deps only.
4. **Determinism**: Explicit 64-bit PRNG (`SplitMix64`), canonical neighbor ordering, total-order secondary tie-breaking.
5. **Licensing & Attribution**: MIT `LICENSE` (approved for `v2-development`), OFL fonts (`Inter` + `JetBrains Mono`) replacing `arial.ttf`, `THIRD_PARTY_LICENSES.md`.
6. **Integrity**: Zero backend/database, zero hardcoded secrets, zero telemetry, zero fabricated benchmarks.
