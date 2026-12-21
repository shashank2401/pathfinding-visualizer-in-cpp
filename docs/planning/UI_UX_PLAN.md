# UI/UX Design Plan: Pathfinding Visualizer v2

## 1. Design Philosophy: Precision Engineering Instrument

The interface is designed as a clean, modern engineering tool (comparable to Desmos, Excalidraw, Chrome DevTools, or Linear) — free of decorative marketing cards, gradients, visual noise, and redundant headings.

### Core Principles
1. **Canvas First ($\ge 70\%$ Viewport Area)**: The interactive grid dominates the viewport; side panels collapse cleanly.
2. **Progressive Disclosure**: Immediate zero-friction start (`A*`, `Octile`, `8-Dir`, `Corner-Cutting: Never`), with advanced controls (custom movement costs, tie-breaking, heuristic weight $w$) tucked neatly into compact expandable sections.
3. **Truthful Status Encoding**: Optimality badges (`Optimal ✓`, `Bounded ≤ w·C*`, `Not Guaranteed Optimal`, `Incompatible`) are driven **exclusively** by the C++ engine's authoritative `evaluateOptimality()` result—never hardcoded per algorithm name!
4. **Dual-Channel Accessibility (WCAG 2.1 AA)**: Color is never the sole visual cue. Start (`S`), Goal (`G`), Waypoints (`1, 2, …`), Terrain Weights (numeric/hatch cue when zoomed), and Path (solid polyline) remain clear under color-vision deficiency (CVD).
5. **Tabular Numerals**: All metrics, timings, coordinates, and `g`/`h`/`f` values use `font-variant-numeric: tabular-nums` in monospace so columns never jitter during playback.

---

## 2. Typography & Color Token System

### Open-Source Fonts (Approved — Replacing Proprietary `arial.ttf`)
- **UI Sans**: `Inter` (SIL OFL 1.1, self-hosted WOFF2 subset, system sans fallback).
- **Numeric / Code / Pseudocode**: `JetBrains Mono` (SIL OFL 1.1, self-hosted WOFF2 subset).
- License texts archived in `THIRD_PARTY_LICENSES.md`.

### Semantic Color Tokens (Light & Dark, CVD-Safe)

| Semantic Role | Light Theme (`default`) | Dark Theme | Non-Color Cue |
|---|---|---|---|
| **App Surface / Panel** | `#F8FAFC` / `#FFFFFF` | `#0B0F14` / `#131922` | `1px` hairline border (`#E2E8F0` / `#263040`) |
| **Walkable Floor (`w = 1`)** | `#FFFFFF` | `#161D27` | Subtle grid line (`#E2E8F0` / `#243041`) |
| **Wall (`w = 0`)** | `#1E293B` | `#CBD5E1` (or `#334155` raised) | Solid high-contrast fill |
| **Weighted Terrain (`w > 1`)** | Ochre scale `#FEF3C7` → `#D97706` | Muted amber scale `#2E2614` → `#92400E` | Numeric `w` / hatch at zoom ≥ 28px |
| **Frontier / Open (Forward)** | `#38BDF8` (Sky 400) | `#0284C7` (Sky 600) | Discovery cell highlight |
| **Visited / Closed (Forward)** | `#BAE6FD` (Sky 200) | `#164E63` (Cyan 900) | Flat fill |
| **Frontier / Visited (Backward — P1)** | `#C084FC` / `#E9D5FF` (Purple) | `#9333EA` / `#3B0764` | Distinct hue from Forward Sky/Cyan |
| **Current Expanding Node** | `#F97316` (Orange 500) | `#FB923C` (Orange 400) | `2px` focus outline |
| **Final Path** | `#10B981` + `#047857` stroke | `#34D399` + `#6EE7B7` stroke | Center-to-center polyline |
| **Start Node** | `#16A34A` | `#22C55E` | Bold white `S` glyph |
| **Goal Node** | `#DC2626` | `#EF4444` | Bold white `G` / target icon |
| **Diff Overlay: Only A / Only B / Both (P1)** | `#2563EB` / `#EA580C` / `#94A3B8` | `#60A5FA` / `#FB923C` / `#475569` | High-contrast Blue vs. Orange (CVD-safe) |

*(Optional strict Okabe-Ito High-Contrast mode available in Settings.)*

---

## 3. Application Layout & Wireframes

### 3.1 Main Workspace — Explore Mode (Desktop `≥ 1280px`, P0)

```text
+---------------------------------------------------------------------------------------------------+
| [Logo] Pathfinding Lab   ( [Explore] | Compare | Learn )            [Scenario v] [Share] [⚙] [☀/☾] |
+-----+-----------------------------------------------------------------+---------------------------+
|     |                                                                 | ALGORITHM                 |
| [■] |                                                                 | [ A* Search           v ] |
| Wal |                                                                 | Heuristic: [ Octile   v ] |
|     |                                                                 |   ✓ Admissible (8-dir)    |
| [~] |                     INTERACTIVE 2D CANVAS                       | Tie-Break: [ Higher g v ] |
| Wgt |              (Pan / Zoom / Paint / Drag S & G)                  |                           |
|     |                                                                 | GRID & MOVEMENT           |
| [⌫] |    [S]·········                                                 | Size: [ 60 × 40       v ] |
| Ers |          ·····  ██████                                          | Move: ( 4-Dir | [8-Dir] ) |
|     |               ··█    █                                          | Corners: [ Never      v ] |
| [S] |                 ██████······[G]                                 | Costs: [ 1 / √2       v ] |
| [G] |                                                                 |                           |
|     |                                                                 | GENERATE                  |
| --- |                                                                 | [ Rec. Backtracker    v ] |
| [↶] |  [100%] [Fit] [Layers v]                                        | Seed: [ 482910 ] [🎲] [Go] |
| [↷] |                                                                 |---------------------------|
| [🗑] |                                                                 | RESULTS (tabular-nums)    |
|     |                                                                 | Optimality: Guaranteed ✓  |
|     |                                                                 | Cost:     42.83 (36 step) |
|     |                                                                 | Expanded: 184 / 2,400     |
|     |                                                                 | Compute:  0.42 ms (Wasm)  |
|     |                                                                 |---------------------------|
|     |                                                                 | NODE INSPECTOR            |
|     |                                                                 | Cell (24, 15) · Closed    |
|     |                                                                 | g: 21.24  h: 18.41        |
|     |                                                                 | f: 39.65  w: 1 · Step #94 |
+-----+-----------------------------------------------------------------+---------------------------+
| [▶ Play] [|◁] [◁ Step] [Step ▷] [▷|]  Speed: [====●===] 500 ev/s   [========●-----------] 184/412  |
+---------------------------------------------------------------------------------------------------+
```

### 3.2 Algorithm Comparison Laboratory (`Compare` Mode — P0 2-Pane / P1 4-Pane)

```text
+---------------------------------------------------------------------------------------------------+
| [Logo] Pathfinding Lab   ( Explore | [Compare] | Learn )            [2 Panes] [Share] [⚙] [☀/☾]   |
+------------------------------------------------+--------------------------------------------------+
| Pane A: [ Dijkstra's Algorithm v ]  [⚙]        | Pane B: [ A* Search (Octile)     v ]  [⚙]        |
|                                                |                                                  |
|        SYNCHRONIZED CANVAS A                   |        SYNCHRONIZED CANVAS B                     |
|   (Locked pan/zoom/edit — draw in either       |   (Same grid — synchronized search playback;     |
|    pane and both update identically!)          |    P1 adds optional 4-pane & Diff overlay)       |
|                                                |                                                  |
| Expanded: 1,412 | Cost: 42.83 | 1.18 ms        | Expanded: 184 (-87%) | Cost: 42.83 | 0.42 ms     |
+------------------------------------------------+--------------------------------------------------+
| COMPARISON METRICS (Collapsible Bottom Drawer)                                [Export JSON / PNG] |
| Algorithm         | Found | Cost  | Steps | Expanded | Discovered | Peak Q | Compute | Guarantee  |
| Dijkstra          | Yes   | 42.83 | 36    | 1,412    | 1,590      | 112    | 1.18 ms | Optimal ✓  |
| A* (Octile)       | Yes   | 42.83 | 36    | 184      | 301        | 48     | 0.42 ms | Optimal ✓  |
| Summary: A* expanded 87.0% fewer nodes than Dijkstra while preserving exact optimal cost 42.83.   |
+---------------------------------------------------------------------------------------------------+
| Sync: ( [By Step] | By % )  [▶ Play Both] [◁] [▷]  Speed: [===●====]  [====●--------------] 184   |
+---------------------------------------------------------------------------------------------------+
```

### 3.3 Batch Benchmark View (`Benchmark` Tab — Optional P1)

```text
+---------------------------------------------------------------------------------------------------+
| Suite Config (Left 280px)       | Results & Charts (Fluid Center)                                 |
| Algorithms:                     | [▶ Run 20-Seed Benchmark]  [■ Cancel]   Progress: 14 / 20       |
|  [x] Dijkstra  [x] A* (Octile)  |                                                                 |
|  [x] A* (Cheb) [x] WA* (w=1.5)  |  +--------------------------+  +--------------------------+     |
|  [x] GBFS      [ ] JPS          |  | Median Nodes Expanded    |  | Pure C++ Compute (ms)    |     |
| Map Archetype: [ Rec. Div.  v ] |  | (Grouped SVG Bar Chart)  |  | (Scaling Line Chart)     |     |
| Grid Sizes: [25, 50, 100, 150]  |  +--------------------------+  +--------------------------+     |
| Base Seed: [ 1001 ] Seeds: [20] |                                                                 |
| Timing: Warmup 3 · Median of 7  |  Aggregated Table (Median, IQR, Optimality Ratio) [Export CSV]  |
+---------------------------------------------------------------------------------------------------+
```

### 3.4 Learning Mode (`Learn` Drawer — Visual First, P0)

Opens a compact **Curated Scenarios & Algorithm Guide** drawer beside the live Explore or Compare canvas:
- 8 one-click interactive experiments launching exact grids + configurations (including *Octile vs. Chebyshev*, *Manhattan Inadmissibility on 8-Dir*, *Weighted Swamp vs. BFS*, and *Corner-Cutting Illusion*).
- Short, scannable algorithm reference tabs (`Intuition`, `Optimality Conditions`, `Complexity`, `Misconceptions`).

### 3.5 Mobile & Tablet Responsive Layout (`< 1024px`, P0)

```text
+------------------------------------+
| [☰] Pathfinding Lab    [▶] [⚙] [☾] |
+------------------------------------+
|       FULL-BLEED 2D CANVAS         |
|   (Pinch zoom · Toggle Paint/Pan)  |
|  [✋ Pan | ✏ Paint]   [Fit]        |
+------------------------------------+
| [▶] [◁] [▷] [====●------] 184/412 |
+------------------------------------+
| [Tools] [Algo] [Metrics] [Learn]   |  <- Opens slide-up sheet
+------------------------------------+
```

---

## 4. Essential States & Edge-Case UX

| State | UX Behavior |
|---|---|
| **Wasm Loading** | Immediate shell + static grid render; inline status chip `Initializing C++ engine…` in playback dock until ready. |
| **Fresh / Empty Grid** | Clean grid with Start & Goal positioned + subtle dismissible 1-line hint (`Draw walls on the grid or pick a generator →`). |
| **No Path Found** | Plays full exploration first; **only at the final step** shows non-blocking banner `"No path found — Goal is unreachable"` and highlights reachable boundary. |
| **Non-Optimal / Inadmissible Config** | Inline amber indicator next to Heuristic/Algorithm stating the exact C++ `OptimalityReason` (e.g., `"Manhattan overestimates diagonal cost (2α > β); A* optimality not guaranteed"`). Never silently implies optimality! |
| **Incompatible Config (e.g., JPS on weighted grid)** | Explains why Run is disabled and provides a 1-click fix (`"Reset terrain weights to 1"` or `"Switch to A*"`). |
| **Trace Cap / Expansion Limit** | Clear amber notice (`"Trace capped at 1M events — final path and metrics remain exact"`). |
| **Invalid Import / URL Payload** | Friendly toast showing exact Zod error while leaving current grid untouched. |
| **Worker OOM / Crash** | Auto-respawns clean Worker, preserves user's grid, displays recoverable error toast with `Retry`. |

---

## 5. Recommended Frontend Libraries (Minimal & Justified)

| Library | Role | Justification |
|---|---|---|
| **React 19 + TypeScript (strict)** | UI composition | Standard, strongly typed alignment with C++ ABI types. |
| **Vite 6+** | Build & dev server | Fast HMR, native Worker & Wasm URL bundling, simple subpath `base`. |
| **Tailwind CSS v4** | Styling & theme tokens | Zero-runtime CSS, compact output, clean CSS-variable themes. |
| **Radix UI Primitives** (`Dialog`, `Popover`, `Select`, `Slider`, `Tabs`, `Tooltip`, `Switch`) | Accessible widgets | WCAG 2.1 AA keyboard navigation, ARIA roles, focus trapping without visual bloat. |
| **Lucide React** | Icons | Tree-shakable crisp `1.5px` stroke icons. |
| **Zustand** | App state | Tiny footprint, fine-grained subscriptions avoiding render cascades. |
| **Zod** | Validation | Safe versioned JSON import, URL decoding, and `localStorage` parsing. |
| **Custom Lightweight SVG Charts (P1)** | Benchmark bar/line plots | Avoids 150+ KB charting libraries; exact light/dark theme parity. |

---

## 6. Essential UI (P0) vs. Optional Polish (P1/P2)

- **Essential UI (P0 — Primary Track)**: Explore & 2-Pane Compare layouts, Left Tool Rail, Right Config + Truthful Optimality Indicator + Metrics + Node Inspector, Bottom Playback Dock + Timeline Scrubber, Light/Dark CVD-safe palettes, Keyboard/Touch accessibility, Save/Load JSON, Share URL, PNG Export, 8 Curated Learning Scenarios, Error/No-Path/Incompatible states.
- **Optional Polish & Advanced UI (P1/P2)**: 4-Pane Comparison, Exploration Diff overlay, In-cell `g/h/f` & parent arrows, `h(n)` contour heatmap, Synchronized Pseudocode drawer, Batch Benchmark SVG charts, subtle discovery transitions (honoring `prefers-reduced-motion`).
