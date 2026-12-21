# Product Specification: Pathfinding Visualizer v2

## 1. Product Vision & Goals

Transform `pathfinding-visualizer-in-cpp` from a single-grid SFML desktop demo into a **100% client-side, zero-backend, production-grade C++/WebAssembly pathfinding experimentation, visualization, and benchmarking platform**.

### Target Audience
1. **CS Students & Learners**: Building intuition for *why* algorithms expand different regions, how heuristics affect optimality, and what `g(n)`, `h(n)`, and `f(n)` mean step by step.
2. **Software & Robotics/Game Engineers**: Comparing pathfinding algorithms side by side on weighted, geometric-diagonal, and maze environments with reproducible metrics.
3. **Educators & Presenters**: Sharing reproducible seeded scenarios via a single URL to demonstrate classic edge cases (inadmissible heuristics, diagonal corner-cutting, concave traps, weighted terrain vs. unweighted BFS).

### Non-Negotiable Product Constraints (Approved)
- **100% Client-Side**: Zero backend servers, external databases, authentication, telemetry, or paid infrastructure.
- **Static Web Deployment**: Accessible through any normal browser without installing software; deployed manually from `v2-development` to GitHub Pages initially without modifying `main`.
- **Single Source of Truth in C++**: Every pathfinding algorithm and procedural map generator executes from the same C++20 engine compiled to WebAssembly (and natively for tests/CLI). Zero duplicated algorithm implementations in TypeScript.
- **Open-Source Licensing**: MIT License for v2 source code; strictly OFL/open-source fonts (`Inter` + `JetBrains Mono`) and properly attributed dependencies.
- **Scientific & Mathematical Honesty**: No fabricated benchmark numbers, no misleading optimality claims on incompatible heuristic/movement/weight configurations, and strict separation of pure compute timing from rendering overhead.

---

## 2. Prioritization & Scope Discipline

> [!IMPORTANT]
> **Delivery Priority**: A working C++ → Wasm → Browser vertical slice (`M0`) and complete **P0** functionality (`M1–M3`) strictly take precedence over all optional **P1** (`M4`) and **P2** (`M5`) features. Optional P1/P2 features must never complicate or delay P0 delivery.

| Tier | Definition | Release Role |
|---|---|---|
| **P0** | Essential release requirements for a polished, technically credible v2.0 launch | Mandatory primary track (`M0–M3`) |
| **P1** | High-value optional differentiators elevating the platform into a deeper lab | Post-v2.0 optional (`M4`) |
| **P2** | Specialized advanced capabilities (including native SFML adapter) | Optional later (`M5`) |

---

## 3. Feature Specification

### 3.1 Algorithm Library

Detailed mathematical contracts, admissibility checks, and compatibility rules live in [ALGORITHM_SPEC.md](./ALGORITHM_SPEC.md).

| Algorithm | Priority | Core Value in Platform |
|---|---|---|
| **BFS (Breadth-First Search)** | **P0** | Unweighted shortest-path baseline; contrasts with weighted search on terrain maps. |
| **DFS (Depth-First Search)** | **P0** | Non-optimal traversal baseline; vividly demonstrates worst-case path quality. |
| **Dijkstra's Algorithm** | **P0** | Exact weighted & geometric optimal baseline (`h(n) = 0`). |
| **A\* Search** | **P0** | Flagship informed optimal search with selectable heuristics and strict secondary tie-breaking. |
| **Greedy Best-First Search (GBFS)** | **P0** | Pure heuristic pursuit (`f = h`); demonstrates speed vs. non-optimality and obstacle traps. |
| **Weighted A\*** | **P0** | Configurable heuristic weight $w \in [1.0, 5.0]$; demonstrates bounded suboptimality ($\le w \cdot C^*$). |
| **Bidirectional BFS** | **P1** | Unweighted meet-in-the-middle; illustrates search-space reduction $O(b^{d/2})$. |
| **Bidirectional Dijkstra** | **P1** | Weighted meet-in-the-middle with exact stopping criterion ($\min_F + \min_B \ge \mu$) and reversed backward edges. |
| **Jump Point Search (JPS)** | **P1** | Symmetry-breaking acceleration strictly on uniform-cost 8-dir grids (`CornerPolicy::Never`). |
| **IDA\* (Iterative Deepening A\*)** | **P2** | Demonstrates $O(d)$ memory vs. re-expansion time trade-off with $f$-threshold contours (budget-capped). |
| **D\* Lite** | **P2** | Incremental dynamic replanning—**only** shipped alongside interactive agent-stepping + live obstacle editing. |

> [!WARNING]
> **No Misleading Optimality Guarantees**: The engine computes an authoritative `guaranteedOptimal` boolean plus explicit reason code for every `(algorithm, heuristic, movement, stepCosts, terrainWeights, heuristicWeight)` combination (see [ALGORITHM_SPEC.md](./ALGORITHM_SPEC.md#14-authoritative-optimality-verification)). Incompatible settings (e.g., JPS on weighted terrain or 4-dir grids) are blocked with an actionable explanation; non-optimal settings (e.g., BFS on weighted/geometric grids, Manhattan on standard 8-dir, Weighted A\* with $w > 1$) are explicitly labeled **Not Guaranteed Optimal** with the exact mathematical reason.

---

### 3.2 Interactive Environment & Grid Editor

| Feature | Priority | Specification |
|---|---|---|
| **Adjustable Grid Dimensions** | **P0** | Presets (`20×20`, `40×25`, `60×40`, `100×60`, `150×100`) plus custom `W × H` (`5×5` up to `256×256`, max 65,536 cells). Preserves overlapping cells on resize. |
| **Draggable Start & Goal Nodes** | **P0** | Click-and-drag Start (`S`) and Goal (`G`) anywhere on walkable cells. Distinct colors, glyphs, and ARIA labels. |
| **Click-and-Drag Wall Painting & Erasing** | **P0** | Continuous Bresenham line interpolation during fast mouse/touch drag so no gaps occur. Right-click or Eraser tool clears cells to walkable weight `1`. |
| **Weighted Terrain Brush** | **P0** | Preset terrain classes (`Grass = 1`, `Sand = 3`, `Mud = 5`, `Water = 10`, `Swamp = 20`) plus custom integer weight (`1–99`), brush radius (`1×1`, `2×2`, `3×3`). |
| **4-Directional & 8-Directional Movement** | **P0** | Toggle between 4-neighbor (cardinal) and 8-neighbor (cardinal + diagonal). |
| **Diagonal Corner-Cutting Policy** | **P0** | Three explicit modes when 8-dir is active: **Never** (strict — both adjacent cardinals open; default), **At Most One Wall**, **Always** (reproduces legacy v1 behavior). |
| **Custom Movement Costs** | **P0** | Presets (`Geometric: 1 / √2`, `Uniform: 1 / 1`, `Integer Approx: 10 / 14`) plus custom positive cardinal ($\alpha$) and diagonal ($\beta$) multipliers, automatically re-evaluating heuristic admissibility. |
| **Undo & Redo** | **P0** | Stroke-level command history ($\ge 100$ steps) via `Ctrl/Cmd+Z` and `Ctrl/Cmd+Shift+Z` / `Ctrl+Y`, covering strokes, drags, clear, resize, and procedural generation. |
| **Zoom & Pan** | **P0** | Wheel zoom toward cursor (`0.25×` to `8×`), middle-drag or `Space + drag` pan, touch pinch-zoom, and `Fit to View` (`F`) / `Reset Zoom` (`0`). |
| **Keyboard & Touch Accessibility** | **P0** | Keyboard cursor navigation on the grid (arrows, `Space`/`Enter`, `S`/`G`), plus touch Paint/Pan mode toggle on mobile/tablet. |
| **Intermediate Waypoints (Ordered Multi-Stop)** | **P1** | Ordered waypoints (`W1`, `W2`, …); solves chained legs `S → W1 → … → G` with per-leg and total cost. |
| **Multiple Goals (Nearest-Goal Search)** | **P1** | Multiple Goal nodes (`G1`, `G2`, …); terminates at nearest optimal goal using $h(n) = \min_i h(n, G_i)$. |
| **Live Instant Recompute on Drag** | **P1** | Optional toggle: dragging Start/Goal on grids $\le 100 \times 100$ instantaneously recomputes final state. |

---

### 3.3 Procedural Environment Generation

All generators execute deterministically inside the C++20 core using an explicit 64-bit PRNG (`SplitMix64`) and visible seed so every map is reproducible across browsers and native CLI builds.

| Generator | Priority | Behavior & Parameters |
|---|---|---|
| **Random Obstacles** | **P0** | Uniform obstacle density `5%–60%`; optional solvability check. |
| **Recursive Backtracking Maze** | **P0** | Perfect spanning-tree maze; optional braid factor (`0%–30%` loops for multi-path comparison). |
| **Recursive Division Maze** | **P0** | Room-and-doorway structure ideal for A\* heuristic guidance and JPS symmetry pruning. |
| **Weighted Terrain (Value/Simplex Noise)** | **P0** | Smooth multi-octave noise mapping cells to terrain weights (`1–20`) with optional ridge walls. |
| **Seeded Reproducibility & Difficulty Presets** | **P0** | Editable seed, "New Seed" button, and difficulty presets (`Open`, `Sparse`, `Balanced`, `Dense`, `Labyrinth`). |
| **Prim's Maze** | **P1** | High-branching randomized spanning tree with short dead ends. |
| **Kruskal's Maze** | **P1** | Union-Find randomized maze with uniform corridor distribution. |
| **Cellular Automata Caves** | **P1** | Organic cavern rooms (B5678/S45678) with largest-connected-component guarantee. |

---

### 3.4 Algorithm Visualization & Execution Inspection

| Feature | Priority | Specification |
|---|---|---|
| **Semantic Layer Rendering** | **P0** | Distinct visual encoding for Wall, Weighted Terrain, Frontier/Open, Visited/Closed, Current Expanding Node, Final Path (polyline + highlight), Start, Goal (plus Bidirectional Forward/Backward hues & Meeting Point, Waypoints, and JPS jump rays in P1). |
| **Playback Transport Controls** | **P0** | Play, Pause, Resume, Restart, Step Forward (`→`), Step Backward (`←`), Jump to Start (`Home`), Jump to End (`End`). |
| **Variable Speed & Adaptive Batching** | **P0** | Continuous speed control from `1 event/sec` to `50,000 events/sec` and `Instant`, using frame-budget batching. |
| **Interactive Execution Timeline & Scrubbing** | **P0** | Scrub bar spanning `0` to `totalEvents`, with milestone markers (goal discovered, path start) accelerated by sparse keyframe snapshots. |
| **Node Inspector (Hover & Pin)** | **P0** | Displays `(x, y)`, terrain cost, state at current timeline frame, `g(n)`, `h(n)`, `f(n)`, parent direction, and discovery/expansion step index. |
| **Heuristic Selection** | **P0** | Select `Octile`, `Euclidean`, `Manhattan`, `Chebyshev`, or `Zero`, with real-time admissibility indicator for the active movement & cost settings. |
| **Explicit No-Path & Invalid States** | **P0** | "No Path Found" appears **only when playback reaches the end of exploration** (fixing v1's premature-spoiler bug), highlights the reachable boundary, and reports invalid states cleanly. |
| **In-Cell `g/h/f` Overlay, Parent Vectors & `h(n)` Heatmap** | **P1** | Optional zoomed-in numeric labels (`cellPx >= 36px`), directional parent tree arrows, and translucent heuristic contour heatmap. |
| **Synchronized Pseudocode Highlighting** | **P1** | Collapsible code drawer highlighting the active line via each `SearchEvent`'s `pseudocodeLine` ID. |

---

### 3.5 Algorithm Comparison Laboratory (Flagship Feature)

| Capability | Priority | Specification |
|---|---|---|
| **Side-by-Side Synchronized Viewports** | **P0 (2 panes) / P1 (up to 4 panes)** | Run 2 (P0) to 4 (P1) independent algorithm configurations on the exact same grid with locked pan/zoom/edit and synchronized playback. |
| **Sync Modes** | **P0** | Synchronize timeline by **Step Count** or **Normalized Progress (0–100%)**. |
| **Comprehensive Metrics Table** | **P0** | Path Found, Total Path Cost, Path Length (steps), Nodes Expanded, Nodes Discovered, Peak Frontier Size, Pure Compute Time (ms), Guaranteed Optimal? (exact C++ contract), Suboptimality Ratio (`cost / C*` when optimal reference is present), and Search Efficiency (`pathSteps / expandedNodes`). |
| **Methodologically Sound Benchmarking** | **P0** | Pure algorithmic timing runs **inside C++/Wasm** with `recordEvents = false` (excluding trace recording, JS/Wasm buffer copies, Worker transfer, and Canvas rendering), using warm-up + multi-iteration median/IQR. |
| **Exploration Diff Overlay** | **P1** | 2-pane set-difference overlay highlighting cells explored `Only A`, `Only B`, and `Both`. |
| **Batch Benchmark Suite & SVG Charts** | **P1** | Multi-seed / multi-grid-size Worker benchmark suite with Cancel, progress bar, custom SVG charts, and CSV/JSON export. |

---

### 3.6 Learning Mode

Visual-first and interactive—never a text-heavy blog.

| Capability | Priority | Specification |
|---|---|---|
| **Curated Interactive Scenarios (8 presets)** | **P0** | One-click launchable maps illustrating: (1) *Why Octile beats Chebyshev*, (2) *Concave Trap vs. Greedy Best-First*, (3) *Weighted Swamp vs. BFS*, (4) *Corner-Cutting Illusion*, (5) *Tie-Breaking Plateau in Open Space*, (6) *Weighted A\* Trade-off*, (7) *Inadmissible Heuristic Breakage (Manhattan on 8-dir)*, (8) *Unreachable Island*. |
| **Contextual Algorithm Card** | **P0** | Concise drawer tab: 3-sentence intuition, optimality/completeness conditions, complexity, heuristic requirements, and "When to use / Avoid". |
| **Comparison Explainer ("Why Did Results Differ?")** | **P0 (basic) / P1 (extended)** | Deterministic rule-based diagnostic summary contrasting node count, cost delta, and optimality guarantee between compared algorithms. |
| **Common Misconceptions Mini-Demos** | **P1** | Interactive proof scenarios (e.g., Bidirectional Dijkstra stopping early vs. exact stopping condition). |

---

### 3.7 Persistence, Sharing & Export (Zero-Backend)

| Feature | Priority | Specification |
|---|---|---|
| **Local Persistence** | **P0** | `localStorage` for UI preferences; `IndexedDB` (with `localStorage` fallback) for up to 50 saved named scenarios. |
| **Versioned JSON Import / Export** | **P0** | Strict `schemaVersion: 1` validated with Zod (max `2 MB`), encoding dimensions, RLE walls/weights, start/goal/waypoints, movement config, and algorithm preset. |
| **URL Scenario Sharing** | **P0** | Compact binary RLE + native `CompressionStream('deflate-raw')` + Base64URL in URL hash (`#s=v1.<payload>`), with a `4,000`-character guardrail that gracefully falls back to JSON file export for huge noisy maps. |
| **Export Results & PNG** | **P0 (JSON + PNG) / P1 (CSV)** | High-DPI PNG canvas export (with optional legend/metrics bar) and structured JSON/CSV metrics export. |

---

### 3.8 Deliberately Excluded Features (Scope Discipline)
- User accounts, backend APIs, external databases, cloud sync, or telemetry.
- AI/LLM chat assistants or generated prose.
- 3D WebGL / Three.js rendering.
- Arbitrary non-grid node-edge graph editing in v2.0 (the C++ `core/` keeps clean abstractions for possible future extension).
- Unrelated metaheuristics (ACO, Genetic Algorithms, RRT\*).
