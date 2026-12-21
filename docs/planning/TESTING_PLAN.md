# Testing & Quality Assurance Plan: Pathfinding Visualizer v2

## 1. Verification Philosophy

Correctness in a pathfinding platform is **mathematically verifiable**. Every algorithm claim—optimality, completeness, bounded suboptimality, heuristic admissibility, corner-cutting legality, determinism, and native-to-Wasm parity—must be automatically verified in CI against **independent reference oracles**, never solely against shared production code or by visual inspection alone.

---

## 2. Layer 1 — C++20 Core Testing (`tests/cpp/` via Catch2)

Framework: **Catch2 v3** (via CMake `FetchContent`), executed under `native-debug`, `native-release`, and **`native-asan`** (`clang++ -fsanitize=address,undefined -fno-omit-frame-pointer -ffp-contract=off`).

### 2.1 Independent Reference Oracle (`tests/cpp/reference_oracle.hpp`)

> [!IMPORTANT]
> **Preventing Shared-Code Blind Spots**: Using production `pf::Dijkstra` (which shares `pf::Grid::forEachNeighbor`, corner-cutting logic, and edge-cost formulas) as the sole differential oracle cannot catch bugs inside `pf::Grid` or shared helpers! Therefore, `tests/cpp/` maintains a **strictly independent, test-only reference oracle** that shares **zero** implementation code with `packages/core`:

- **Oracle Inputs**: Takes raw `const uint8_t* rawCells`, `(W, H)`, `(sx, sy)`, `(gx, gy)`, `bool eightDir`, `CornerPolicy`, `alpha`, `beta` directly—never calls `pf::Grid`.
- **Independent Edge Enumeration**: Separately implements raw 2D `(x, y)` bounds checks, diagonal corner-blocking rules (`Never`, `AtMostOneObstacle`, `Always`), and edge weight `step * rawCells[ny * W + nx]`.
- **Three Independent Solvers**:
  1. **`oracleBellmanFord(...)`** (for small grids $\le 15 \times 15$): Exhaustive $|V|-1$ edge-relaxation Bellman-Ford directly over all legal directed edges — dead-simple, zero priority-queue logic, completely immune to heap/closed-set bugs.
  2. **`oracleDijkstra(...)`** (for grids `16×16` to `64×64`): Minimal standalone textbook `std::priority_queue` Dijkstra (cross-checked against `oracleBellmanFord` on 200 small grids first!).
  3. **`oracleUnweightedBfs(...)`**: Minimal standalone `std::queue` BFS computing exact minimum hop count.
- **Two-Stage Verification**:
  1. First, verify production **`pf::Dijkstra`** (and `pf::Grid` movement/corner/cost logic) against **`oracleBellmanFord`** (300 random small grids) and **`oracleDijkstra`** (700 random medium grids).
  2. Next, verify **every other production algorithm** (`A*`, `BFS`, `DFS`, `GBFS`, `Weighted A*`, and later `Bi-BFS`, `Bi-Dijkstra`, `JPS`, `IDA*`, `D* Lite`) against the independent oracle.

### 2.2 Independent Path & Trace Validator (`validatePathIndependent`)
Every test runs a standalone post-condition validator asserting:
1. If `found == 1`: `path.front() == start`, `path.back() ∈ goals`.
2. Every cell is in bounds and walkable (`rawCells[idx] > 0`), with no duplicate vertices in single-leg paths.
3. Every consecutive step `(path[i], path[i+1])` satisfies raw 2D `MovementMode` and `CornerPolicy` rules.
4. Independently recomputed `double` sum of edge costs matches `metrics.pathCost` within $10^{-9}$.
5. `path.size() - 1 == metrics.pathLength`.
6. Every emitted `SearchEvent` has valid `cellIndex < W * H`, valid `EventType`, and finite `gCost`/`hCost` where applicable.

### 2.3 Deterministic Edge-Case & Optimality-Guardrail Matrix

| Category | Required Test Cases |
|---|---|
| **Trivial & Degenerate** | `start == goal` (`cost = 0`, `length = 0`, `path = [start]`); `5×5` minimum grid; adjacent start/goal; blocked start (`StartBlocked`); blocked goal (`GoalBlocked`); out-of-bounds coordinates (`InvalidGrid`). |
| **Unreachable Targets** | Walled-off start island; walled-off goal island; diagonal checkerboard barrier under `CornerPolicy::Never` (MUST report unreachable!) vs. `CornerPolicy::Always` (MUST find diagonal path!). |
| **Diagonal Corner-Cutting** | Exact L-corner and diagonal pinhole fixtures testing `Never`, `AtMostOneObstacle`, and `Always` across Dijkstra, A\*, BFS, and later Bi-Dijkstra / JPS. |
| **Weighted Terrain** | Swamp detour fixture (long weight-1 path cheaper than short weight-20 straight line): verifies Dijkstra/A\* take the detour while BFS takes the shorter-hop expensive path and sets `guaranteedOptimal = false`. Asymmetric terrain weights ($c(u) \ne c(v)$) verifying P1 Bi-Dijkstra reversed backward edges. |
| **Admissibility & No-Misleading-Optimality Matrix** | Exhaustively test `evaluateOptimality(grid, cfg)` across all `(algorithm, heuristic, movement, α, β, terrainUniformity, w)` combinations, explicitly asserting `guaranteedOptimal == false` for: (a) `Manhattan` on `8-dir` with $\beta < 2\alpha$, (b) `Euclidean` on `8-dir` with $\beta < \sqrt{2}\alpha$ (including uniform $\alpha=\beta=1$!), (c) `Octile` on `8-dir` with $\beta < \alpha$, (d) `Weighted A*` with $w > 1$, (e) `BFS`/`Bi-BFS` on weighted terrain or `8-dir` with $\alpha \ne \beta$, (f) `DFS` and `GBFS`. |
| **Tie-Breaking Purity** | Verify `TieBreaking::None`, `HigherG`, and `CrossProduct` ALL preserve exact optimal cost matching `oracleDijkstra` across 200 grids (proving tie-breakers never perturb $f$), while `HigherG` expands significantly fewer nodes than `None` on a `50×50` empty grid. |
| **Determinism & Event Purity** | Running identical `(grid, config)` twice produces bit-identical metrics, path, and `SearchEvent` bytes; `recordEvents = false` produces identical path and counts as `recordEvents = true`. |
| **Large & Adversarial Grids** | `256×256` full snake corridor (verifies iterative DFS never stack-overflows); `256×256` open grid; concave U-trap (GBFS suboptimal vs. A\* optimal); `maxEvents` truncation test (exact path & metrics even when `traceTruncated == 1`); IDA\* `maxExpansions` cap (P2). |

### 2.4 Randomized Differential Testing (1,000+ Seeded Grids per CI Run)
Across `5×5`–`64×64` grids (random walls, recursive mazes, weighted noise terrain, 4-dir & 8-dir, all 3 corner policies, standard & custom $(\alpha, \beta)$):
- Any configuration where `evaluateOptimality()` returns `guaranteedOptimal == true`: **MUST match `oracleBellmanFord` / `oracleDijkstra` reachability and `|cost - C_oracle| <= 1e-9`!** (This simultaneously validates both the algorithm AND the optimality classifier!)
- `Weighted A*` (admissible $h$, $w > 1$): `C_oracle - 1e-9 <= cost <= w * C_oracle + 1e-9`.
- `BFS` / `Bi-BFS`: exact hop-count parity with `oracleUnweightedBfs`.
- `DFS` / `GBFS`: reachability parity and `cost >= C_oracle - 1e-9`.

### 2.5 Memory Safety & Undefined Behavior
- All C++ tests run under **Clang ASan + UBSan** with `-Wall -Wextra -Wpedantic -Werror`. Zero leaks, zero UB, zero warnings allowed.

---

## 3. Layer 2 — WebAssembly Integration & Parity Testing

Executed in **Node.js** (`-sENVIRONMENT=worker,node`) via Vitest:

| Test Suite | Verification Goal |
|---|---|
| **Native CLI ↔ Wasm Bit-Exact Parity** | Run 50 canonical JSON scenarios (all algorithms, heuristics, weights, corner policies, custom costs, unreachable grids) through native `pf_cli` and compiled `.wasm`. Assert exact match on `status`, `found`, `guaranteedOptimal`, `optimalityReason`, `pathLength`, `nodesExpanded`, `nodesDiscovered`, `peakFrontierSize`, `eventCount`, `|pathCost_native - pathCost_wasm| < 1e-9`, and identical `path`. |
| **Memory Copy & Detachment Safety** | Force `WebAssembly.Memory.grow()` by running a `20×20` search followed by a `256×256` search on the same `PfContext`; verify `HEAP*` views are refreshed after `_pf_run_search` and sliced output `ArrayBuffer`s contain uncorrupted data. |
| **Input Validation & Fuzzing** | Malformed dimensions (`0×0`, `1000×1000`), invalid enum IDs, negative/NaN/Inf costs — assert typed error codes, never unhandled Wasm traps. |
| **Repeated Execution / Leak Stress** | Execute **1,000 consecutive searches** across varying grid sizes on one `PfContext`; verify Wasm memory stabilizes after initial growth with zero unbounded leaks. |
| **Worker Concurrency & Cancellation** | Rapid sequential search dispatch drops stale `runId` responses; hard `worker.terminate()` cleanly cancels and respawns a working replacement. |

---

## 4. Layer 3 — Frontend Unit & Component Testing (`packages/web/tests/unit/`)

Framework: **Vitest + React Testing Library + `vitest-axe`**.
- **Grid Store & Undo/Redo**: Bresenham drag strokes, erasing, Start/Goal drag protection, resize clamping, 50-step Undo/Redo exact round-trip.
- **Keyframe Cache Scrub Parity**: Verify `seekTo(t)` yields the **exact same `cellState` array** as stepping sequentially `0 → t` for random forward/backward seeks and boundaries `0` and `N`.
- **Optimality Badge Honesty**: Verify UI displays exact C++ `OptimalityReason` warnings when selecting inadmissible heuristics or non-uniform BFS.
- **Persistence, JSON & URL Codec**: Zod rejects corrupt/oversized JSON & unknown schema versions; RLE + `deflate-raw` + Base64URL round-trip preserves full state; >4,000-char URL triggers JSON fallback warning.
- **Accessibility**: Automated `vitest-axe` checks on primary views and Radix dialogs; keyboard navigation tests.

---

## 5. Layer 4 — End-to-End & Visual Verification (`packages/web/tests/e2e/`)

Framework: **Playwright** running against `vite preview` serving the production bundle (real `.wasm` + Web Workers) mounted under `/pathfinding-visualizer-in-cpp/`.

### Mandatory Critical User Flows
1. **Boot & Wasm Readiness**: Zero console/page errors; engine reaches `Ready`.
2. **Draw & Solve**: Paint walls, drag Start/Goal, run A\* (Octile), verify finite metrics and rendered path pixels on Canvas.
3. **Playback, Scrub & Inspect**: Pause, step forward/backward, scrub timeline, hover cell and verify `g`/`h`/`f` values in Node Inspector.
4. **Delayed No-Path Banner**: Wall off Goal, run Dijkstra, verify `"No Path Found"` is hidden during exploration and appears at the final step.
5. **2-Pane Comparison Lab**: Compare Dijkstra vs. A\* (Octile), assert identical optimal `Path Cost` and `A* Expanded <= Dijkstra Expanded`.
6. **URL Share Round-Trip**: Generate seeded maze, copy share URL, open in clean context, verify identical grid and solved cost.
7. **JSON & PNG Export**: Export JSON, clear, re-import and verify restoration; verify non-empty valid PNG download.
8. **Responsive & Accessibility**: Verify desktop (`1440×900`) and mobile (`390×844`) layouts (zero horizontal overflow; touch Paint/Pan toggle) + `@axe-core/playwright` (zero critical/serious WCAG AA violations).

### CI Visual Artifacts (Approved PR Review Flow)
- Every PR runs Playwright **Chromium** and uploads the HTML report + desktop/mobile Light/Dark screenshots as CI artifacts for inspection (no external preview host needed).
- Pre-release runs expand to **Chromium, Firefox, and WebKit**.

---

## 6. Mandatory Quality Gates per Milestone

| Milestone | Mandatory Gates to Pass Before Advancing |
|---|---|
| **M0: Wasm Vertical Slice PoC (P0)** | `native-asan` build & Catch2 tests green; Wasm compiles via `emcmake`; Node parity smoke test passes; Playwright loads `/pathfinding-visualizer-in-cpp/`, runs C++ Dijkstra in Worker, draws path on Canvas with 0 console errors. |
| **M1: Core C++20 Engine (P0)** | Independent Bellman-Ford/Dijkstra oracle differential tests (1,000+ grids) pass; exhaustive `evaluateOptimality()` matrix passes; ASan + UBSan 0 errors; 50-scenario Native ↔ Wasm parity & 1,000-run leak stress pass. |
| **M2: Explore Workbench (P0)** | Frontend unit + keyframe-scrub equivalence tests pass; `tsc --noEmit` + ESLint clean; Playwright flows 1–4 pass; zero `axe` critical/serious issues. |
| **M3: Comparison Lab, Learn, Sharing & v2.0 Complete (P0)** | All 8 Playwright flows pass across Chromium/Firefox/WebKit; subpath build & manual GitHub Pages workflow verified; bundle & performance goals measured and documented. |
| **M4: Optional P1 Enhancements** | Bi-Dijkstra (including asymmetric weights) & JPS 1,000-grid independent-oracle differential tests pass; Diff & Batch Benchmark Playwright flows pass. |
| **M5: Optional P2 Capabilities** | IDA\* expansion-budget tests pass; D\* Lite dynamic replan sequence matches independent oracle at every step; optional SFML 3.x adapter builds & launches under `xvfb-run`. |
