# Technical Architecture: Pathfinding Visualizer v2

## 1. Architecture Options Evaluation

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **1. Refactored Native C++ + SFML** | Direct native speed; familiar to v1 codebase; zero JS tooling. | Requires OS-specific builds/downloads; not usable in a normal browser; awkward URL sharing; SFML 3.x requires source builds on Ubuntu 24.04. | **Rejected as primary delivery** (`main` preserved untouched; optional thin SFML adapter deferred to P2). |
| **2. Pure TypeScript Browser App** | Simplest single-language build; instant HMR; zero Emscripten CI overhead. | Abandons C++ (contradicts requirement to preserve C++ as primary algorithm language); V8 JIT variance complicates compute micro-benchmarking; loses native ASan/UBSan test coverage. | **Rejected**. |
| **3. C++20 Engine → WebAssembly (Emscripten) + React/TS/Vite Frontend** | Single C++20 algorithm & generator engine powering native tests, CLI, Wasm, and optional P2 SFML; zero algorithm duplication; 100% client-side static hosting; deterministic native-like compute; modern accessible web UI. | Adds Emscripten build step and explicit Wasm/JS memory copy boundary; ~120–250 KB gzipped `.wasm` initial asset. | **Selected (Approved)**. |
| **4. Alternative A: Emscripten + SFML/SDL2 + Dear ImGui compiled wholly to Wasm/WebGL** | 100% C++, no React/TS frontend. | Multi-MB Wasm payload; poor accessibility (no semantic DOM/screen readers); degraded mobile touch UX and responsive layout. | **Rejected**. |
| **5. Alternative B: Rust Engine → Wasm (`wasm-bindgen`)** | Ergonomic Wasm tooling. | Rewrites the C++ identity of `pathfinding-visualizer-in-cpp` into another language without a compelling algorithmic advantage. | **Rejected**. |

---

## 2. Critical Evaluation of Approved Stack

| Technology | Critical Evaluation & Architectural Decision |
|---|---|
| **C++20 (`packages/core`)** | **Adopt C++20** (exceeding C++17 minimum). Supported cleanly by GCC 13.3, Clang 18.1, MSVC 2022, and modern Emscripten; provides `std::span`, `std::numbers::sqrt2`, designated initializers, and concepts with zero runtime cost. |
| **Emscripten + Flat C ABI (vs. Embind)** | **Critique:** Embind object wrappers create severe GC pressure when marshaling 200k+ search events. **Decision:** Use a minimal **`extern "C"` flat binary ABI** over Wasm linear memory (`HEAPU8`/`HEAPU32`/`HEAPF32`), wrapped by a strictly typed TypeScript client (`wasmClient.ts`). Note: this avoids per-event JS object allocation, **not** the single contiguous memcpy required to copy results out of Wasm linear memory (see §6.2). |
| **Single-Threaded Wasm + Standard Web Workers (vs. Wasm Pthreads)** | **Critique:** Emscripten `-pthread` requires `SharedArrayBuffer`, which requires `COOP`/`COEP` headers that **GitHub Pages does not support**. **Decision:** Compile **single-threaded Wasm** and run 1–4 independent Wasm instances inside standard **Web Workers**. Delivers non-blocking UI, parallel side-by-side Comparison panes, instant cancellation via `Worker.terminate()`, and 100% GitHub Pages compatibility with zero service-worker hacks. |
| **React 19 + TypeScript (Strict) + Vite 6+** | **Adopt.** Fast HMR, clean ES module Web Worker bundling (`new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' })`), straightforward GitHub Pages `base` configuration. |
| **Multi-Layer HTML5 2D Canvas (vs. WebGL / SVG)** | **Adopt 2D Canvas.** SVG degrades above ~2,000 DOM nodes; WebGL adds context-loss complexity and blurry text overlays. Layered 2D Canvas supports crisp grid lines, `ImageData` pixel-blitting when zoomed out, incremental dirty-rect playback updates, and crisp zoomed-in `g`/`h`/`f` text. |
| **Zustand + Off-React `PlaybackController`** | **Critique:** Storing the 60 FPS playback cursor in React state causes severe reconciliation overhead. **Decision:** Use **Zustand** for editor/scenario/config state (with command-patch Undo/Redo), while an imperative `PlaybackController` drives `requestAnimationFrame` directly against the Canvas and pushes throttled (~15 Hz) HUD updates to React. |
| **Browser Storage (`localStorage` + `IndexedDB`)** | **Adopt hybrid.** `localStorage` for small UI preferences; `IndexedDB` (with fallback) for named saved scenarios without hitting `localStorage` size or sync serialization limits. |
| **GitHub Pages (Manual Deploy Initially)** | **Adopt.** Zero-backend, zero external accounts, native `application/wasm` MIME type, HTTPS, triggered manually via `workflow_dispatch` from `v2-development` without modifying `main`. |

---

## 3. System Architecture & Data Flow

```mermaid
flowchart TB
    subgraph BrowserMain["Browser Main Thread (React + TypeScript + Vite)"]
        UI["UI Shell & Controls\n(Toolbar, Config, Comparison HUD, Learning Drawer)"]
        Store["Zustand App Store\n(Grid Model, Undo/Redo, Settings, Scenarios)"]
        Playback["Imperative PlaybackController\n(rAF Loop, Keyframe Cache, Timeline Scrub)"]
        Canvas["Multi-Layer HTML5 2D Canvas\n(L0 Terrain | L1 Search | L2 Paths | L3 Cursor)"]
        Storage["Persistence & Share\n(localStorage, IndexedDB, JSON/Zod, URL Hash)"]
        Pool["Worker Pool Manager\n(1–4 Pane Workers, Run IDs, Hard Cancel)"]
    end

    subgraph WorkerPool["Web Workers (1–4 Independent Wasm Instances)"]
        W1["Search Worker #1\n(Wasm Linear Memory + Copy Out)"]
        W2["Search Worker #2..N\n(Parallel Comparison / Batch Bench)"]
    end

    subgraph CoreCpp["Single C++20 Core Library (packages/core — Zero External Deps)"]
        Grid["Grid & Movement Rules\n(Flat 1D Cells, Weights, Corner Policies)"]
        Algos["Algorithm Registry\n(P0: BFS, DFS, Dijkstra, A*, GBFS, WA*\nP1/P2: Bi-*, JPS, IDA*, D* Lite)"]
        Gen["Seeded Map Generators\n(SplitMix64, Mazes, Noise Terrain)"]
        Trace["Binary Trace Recorder\n(16-byte SearchEvent Buffer)"]
    end

    subgraph NativeTargets["Native Targets (Shared C++20 Core)"]
        Tests["Catch2 Unit, Independent-Oracle Differential & ASan/UBSan"]
        CLI["Native CLI Benchmark & Parity Runner"]
        SFML["Deferred P2 Thin SFML 3.x Adapter\n(apps/native-sfml)"]
    end

    UI --> Store
    Store --> Canvas
    Store --> Storage
    UI --> Pool
    Pool -- "postMessage (Grid + Config)" --> W1
    Pool -- "postMessage (Grid + Config)" --> W2
    W1 -- "Transferable ArrayBuffer\n(Copied out of Wasm -> Zero-Copy Transfer)" --> Pool
    W2 -- "Transferable ArrayBuffer" --> Pool
    Pool --> Playback
    Playback --> Canvas
    Playback -. "Throttled HUD stats" .-> UI

    CoreCpp -. "Emscripten (emcmake)\npackages/wasm" .-> W1
    CoreCpp -. "Emscripten" .-> W2
    CoreCpp --> Tests
    CoreCpp --> CLI
    CoreCpp -. "P2 Optional" .-> SFML
```

---

## 4. Repository & Directory Structure (`v2-development` Branch)

Branch `main` remains completely unmodified (preserving v1 SFML `main.cpp`, `README.md`, `arial.ttf`, `.gitignore`). All v2 work lives on `v2-development`:

```text
pathfinding-visualizer-in-cpp/           # branch: v2-development
├── .github/
│   └── workflows/
│       ├── ci.yml                       # Native C++ + Sanitizers + Wasm + Web Lint/Unit + Playwright E2E
│       └── deploy-pages.yml             # Manual (workflow_dispatch) build & deploy to GitHub Pages
├── CMakeLists.txt                       # Root CMake orchestration (core, tests, cli, wasm, optional P2 sfml)
├── CMakePresets.json                    # Presets: native-debug, native-asan, native-release, wasm-release
├── docs/
│   └── planning/                        # Planning documents + HANDOFF.md
├── packages/
│   ├── core/                            # Pure C++20 library (ZERO SFML / ZERO Emscripten deps)
│   │   ├── CMakeLists.txt
│   │   ├── include/pf/
│   │   │   ├── types.hpp                # Coord, CellIndex, Cost, SearchStatus, OptimalityReason
│   │   │   ├── grid.hpp                 # Flat 1D Grid, terrain weights, movement & corner policies
│   │   │   ├── graph.hpp                # Lightweight neighbor-iteration concept for extensibility
│   │   │   ├── heuristics.hpp           # Octile, Euclidean, Manhattan, Chebyshev, Zero + admissibility check
│   │   │   ├── events.hpp               # 16-byte POD SearchEvent, SearchMetrics, SearchResult
│   │   │   ├── algorithm.hpp            # IPathfinder interface, SearchConfig, AlgorithmRegistry
│   │   │   ├── algorithms/              # P0: bfs, dfs, dijkstra, astar, gbfs, weighted_astar; P1/P2 later
│   │   │   ├── generators.hpp           # SplitMix64 PRNG + deterministic map generators
│   │   │   └── validator.hpp            # Path cost & legality verification utility
│   │   └── src/
│   ├── wasm/                            # Thin Emscripten C ABI bridge
│   │   ├── CMakeLists.txt
│   │   └── src/wasm_api.cpp             # extern "C" entry points & PfContext scratch arena
│   └── web/                             # React + TypeScript + Vite SPA
│       ├── package.json
│       ├── vite.config.ts
│       ├── tsconfig.json
│       ├── playwright.config.ts
│       ├── src/
│       │   ├── wasm/                    # Generated .js/.wasm artifacts (gitignored) + typed client
│       │   ├── workers/                 # search.worker.ts, workerPool.ts
│       │   ├── engine/                  # playbackController.ts, keyframeCache.ts, canvasRenderer.ts
│       │   ├── state/                   # gridStore.ts, workspaceStore.ts, undoRedo.ts
│       │   ├── schemas/                 # Zod scenario v1 schema, RLE + deflate-raw URL codec
│       │   ├── components/              # Layout, CanvasViewport, Toolbar, Inspector, ComparisonLab, Learn
│       │   ├── data/                    # Curated scenarios, pseudocode lines, algorithm metadata
│       │   └── styles/                  # Tailwind v4 tokens, light/dark CVD-safe palettes, OFL fonts
│       └── tests/
│           ├── unit/                    # Vitest unit/component/parity tests
│           └── e2e/                     # Playwright specs + screenshot captures
├── apps/
│   ├── cli/                             # Native C++ CLI runner (JSON scenario in -> metrics/parity out)
│   └── native-sfml/                     # Deferred P2 optional thin SFML 3.x adapter (-DPF_BUILD_SFML=OFF)
├── tests/
│   └── cpp/                             # Catch2 tests + independent reference_oracle.hpp
├── scripts/
│   ├── setup-cloud-env.sh               # Reproducible cloud setup (emsdk + npm + playwright)
│   └── build-wasm.sh                    # Single-command Emscripten build -> packages/web/src/wasm/
├── LICENSE                              # MIT License (added in M0)
├── THIRD_PARTY_LICENSES.md              # OFL fonts & OSS attribution (added in M0)
└── README.md                            # Updated v2 documentation (on v2-development)
```

---

## 5. Decoupling the C++20 Engine from SFML & Browser

**`packages/core` has zero `#include <SFML/...>` and zero `#include <emscripten/...>`.**

### 5.1 Flat Grid & Movement Model (`pf::Grid`)
- **Memory layout**: Contiguous `std::vector<uint8_t> cells_` of size `width * height`.
  - `0` = impassable wall (`kWallCost = 0`).
  - `1..255` = traversable cell terrain multiplier (UI exposes `1..99`; `1` = standard floor).
- **Index mapping**: `uint32_t idx = y * width + x` (`kInvalidIndex = UINT32_MAX`).
- **Edge traversal cost**: Stepping from cell `u` to walkable neighbor `v`:
  $$\text{edge\_cost}(u \to v) = \text{step\_multiplier}(u, v) \times \text{weight}(v)$$
  where `step_multiplier` is `cardinalCost` ($\alpha > 0$, default `1.0`) or `diagonalCost` ($\beta > 0$, default $\sqrt{2}$).
- **Corner-Cutting Policy (`CornerPolicy`)**: `Never` (default), `AtMostOneObstacle`, `Always`.
- **Graph Extensibility**: Algorithms consume a lightweight `forEachNeighbor(NodeId, Callback&&)` concept so grid-specialized inlined iteration runs at full speed while permitting future non-grid graph adapters without rewriting search logic.

### 5.2 Compact Binary `SearchEvent` (`16 bytes`, POD)
```cpp
namespace pf {

enum class EventType : uint8_t {
    Discover    = 0,  // Node first pushed to open/frontier
    Relax       = 1,  // Existing open node improved with lower g
    Expand      = 2,  // Node popped from frontier & settled (closed)
    PathNode    = 3,  // Node belongs to reconstructed final path
    MeetPoint   = 4,  // Bidirectional search meeting vertex (P1)
    JumpRay     = 5,  // JPS pruned scan segment / jump point (P1)
    Threshold   = 6,  // IDA* f-threshold iteration boundary (P2)
    ReplanPatch = 7   // D* Lite local rhs/key update (P2)
};

struct alignas(4) SearchEvent {
    uint32_t  cellIndex;       // Flat 1D index (y * width + x)
    uint8_t   type;            // EventType
    uint8_t   flags;           // Bit 0: backward frontier (0=fwd, 1=bwd); Bits 1-7: dir/leg
    uint16_t  pseudocodeLine;  // 1-based line ID for synchronized pseudocode highlighting
    float     gCost;           // Best known g(n) at event time (NaN if N/A)
    float     hCost;           // Heuristic h(n) at event time (0.0f if uninformed)
};
static_assert(sizeof(SearchEvent) == 16, "SearchEvent must remain 16 bytes");

} // namespace pf
```
- Internal search arithmetic uses IEEE 754 **`double`** (compiled with `-ffp-contract=off` for cross-target parity); `g`/`h` are cast to `float` only when serialized into `SearchEvent` for UI inspection.
- Completely color-free and theme-independent: re-theming or toggling diff views never requires re-running C++.
- `500,000` events occupy `8.0 MB` in contiguous memory.

### 5.3 Algorithm Interface & Pure Compute Mode (`IPathfinder`)
```cpp
namespace pf {

enum class AlgorithmId : uint8_t {
    BFS = 0, DFS, Dijkstra, AStar, GreedyBestFirst, WeightedAStar, // P0
    BidirectionalBFS, BidirectionalDijkstra, JPS,                  // P1
    IDAStar, DStarLite                                             // P2
};

struct SearchConfig {
    AlgorithmId   algorithm         = AlgorithmId::AStar;
    HeuristicId   heuristic         = HeuristicId::Octile;
    MovementMode  movement          = MovementMode::EightDir;
    CornerPolicy  cornerPolicy      = CornerPolicy::Never;
    TieBreaking   tieBreaking       = TieBreaking::HigherG;
    double        cardinalCost      = 1.0;
    double        diagonalCost      = std::numbers::sqrt2;
    double        heuristicWeight   = 1.0;       // Used by Weighted A*
    uint32_t      maxEvents         = 1'000'000; // Hard trace memory cap (16 MB)
    uint32_t      maxExpansions     = 2'000'000; // Hard compute budget
    bool          recordEvents      = true;      // False during pure compute benchmarking
};

struct SearchMetrics {
    SearchStatus     status             = SearchStatus::Ok;
    uint8_t          found              = 0;
    uint8_t          guaranteedOptimal  = 0;     // Computed by authoritative optimality verifier
    OptimalityReason optimalityReason   = OptimalityReason::Guaranteed;
    double           pathCost           = 0.0;
    uint32_t         pathLength         = 0;
    uint32_t         nodesExpanded      = 0;
    uint32_t         nodesDiscovered    = 0;
    uint32_t         peakFrontierSize   = 0;
    uint32_t         eventCount         = 0;
    uint8_t          traceTruncated     = 0;
    double           computeTimeMs      = 0.0;   // Pure C++ execution time
};

} // namespace pf
```
- Algorithms instantiate over a templated `EventSink` (`RecordingSink` vs. `NoOpSink`), so `recordEvents == false` eliminates event recording completely during compute benchmarks.

---

## 6. WebAssembly Bindings, Memory Copies & Transferable Buffers

### 6.1 Emscripten Build Flags (`wasm-release`)
- Compile flags: `-O3 -flto -fno-exceptions -fno-rtti -ffp-contract=off`
- Link flags:
  - `-sMODULARIZE=1 -sEXPORT_ES6=1`
  - `-sENVIRONMENT=worker,node` (supports browser Web Workers AND Node.js parity tests)
  - `-sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=16777216 -sMAXIMUM_MEMORY=268435456` (16 MB initial, 256 MB hard cap)
  - `-sEXPORTED_FUNCTIONS='["_pf_create_context","_pf_destroy_context","_pf_run_search","_pf_run_benchmark","_pf_generate_map","_pf_alloc","_pf_free"]'`
  - `-sEXPORTED_RUNTIME_METHODS='["HEAPU8","HEAPU32","HEAPF32","HEAPF64"]'`

### 6.2 Explicit Copy vs. Zero-Copy Boundary Model (Critical Distinction)

> [!IMPORTANT]
> **Wasm linear memory (`WebAssembly.Memory.buffer`) CANNOT be transferred via `postMessage` and detaches whenever `memory.grow()` occurs.** Therefore, the end-to-end Wasm → Worker → Main Thread pipeline is **NOT** zero-copy overall; it has **explicit, bounded linear copies** across the Wasm boundary followed by **zero-copy Transferable ownership handoff** between threads:

| Hop | Operation | Copy Semantics | Cost Profile (Example: `60×40` grid, `100k` events = 1.6 MB) |
|---|---|---|---|
| **1. Main → Worker (Input)** | `postMessage({ gridBytes, config })` | Small structured clone or transferable grid copy (`2.4 KB`) | Negligible (`< 0.05 ms`) |
| **2. Worker JS → Wasm Linear Memory** | `wasm.HEAPU8.set(gridBytes, inputPtr)` | **1 contiguous memcpy** into reusable `PfContext` input buffer | Negligible (`< 0.02 ms`) |
| **3. Inside C++/Wasm** | `_pf_run_search(ctx, configPtr)` writes directly into `PfContext` scratch `std::vector`s inside Wasm linear memory | In-place Wasm memory writes; zero JS/Wasm per-event calls | Pure C++ compute |
| **4. Wasm Linear Memory → Standalone Worker `ArrayBuffer`s** | `wasm.HEAPU8.slice(evPtr, evPtr + evBytes)` (and slices for `path`, `parents`, `g`, `h`) | **1 mandatory contiguous memcpy** out of Wasm linear memory into detached-safe JS `ArrayBuffer`s (must refresh `HEAP*` views *after* `_pf_run_search` in case memory grew!) | Very fast contiguous `memcpy` (~`0.3–1.0 ms` for 1.6 MB); **zero per-event JS object creation** |
| **5. Worker → Main Thread (Output)** | `self.postMessage(result, [eventsBuf, pathBuf, parentsBuf, gBuf, hBuf])` | **Zero-copy `Transferable` ownership transfer** (O(1) pointer move; Worker buffers detach) | Near-instant (`< 0.1 ms` regardless of buffer size) |

This design gives us the best practical balance: safe Wasm memory growth, zero Embind per-event GC churn, zero double-copy across the thread boundary, and simple lifetime management inside `PfContext`.

### 6.3 End-to-End Search, Playback & Cancellation Sequence

```mermaid
sequenceDiagram
    participant User
    participant MainUI as Main Thread (React + Zustand)
    participant Pool as WorkerPoolManager
    participant Worker as Web Worker (Wasm PfContext)
    participant Playback as PlaybackController + Canvas

    User->>MainUI: Click "Run"
    MainUI->>Pool: runSearch(paneId, gridCopy, config) [runId = 42]
    alt Previous run still active on paneId
        Pool->>Worker: worker.terminate() & respawn warm worker
    end
    Pool->>Worker: postMessage({runId: 42, gridCopy, config}, [gridCopy.buffer])
    Worker->>Worker: Copy gridCopy -> Wasm HEAPU8 (1 copy)
    Worker->>Worker: _pf_run_search() in C++20 Wasm
    Worker->>Worker: Slice outputs out of Wasm linear memory into standalone ArrayBuffers (1 copy)
    Worker-->>Pool: postMessage({runId: 42, metrics, buffers...}, transferList) [Zero-Copy Transfer]
    Pool->>Pool: Verify runId == latestRunId (discard stale)
    Pool->>Playback: loadTrace(paneId, DataView(eventsBuf), path, metrics)
    Playback->>Playback: Build sparse keyframe index lazily
    loop requestAnimationFrame
        Playback->>Playback: Advance cursor by batchSize (speed * dt)
        Playback->>Playback: Paint dirty cells on Canvas L1 + L2
        Playback-->>MainUI: Throttled HUD update (~15 Hz)
    end
```

---

## 7. Rendering & Animation Architecture

### 7.1 Four-Layer 2D Canvas Pipeline
- **L0: Terrain & Grid Lines (Offscreen cached)**: Redrawn only on grid edit, resize, theme change, or zoom/pan. Automatically hides grid lines when `cellPx < 6px` to prevent moiré.
- **L1: Search State (Open / Closed / Diff)**: Forward playback performs **incremental dirty-cell updates** (painting only cells touched in the current frame's event batch). Full state redraw (on seek/zoom/pan) uses `ImageData` pixel-blitting when `cellPx <= 4px` and color-batched `fillRect` when `cellPx > 4px`.
- **L2: Vector Overlays**: Subpixel final path polyline, Start/Goal/Waypoint vector glyphs, optional P1 parent arrows, JPS jump rays, and zoomed-in `g/h/f` typography (`cellPx >= 36px`).
- **L3: Interactive Cursor & Hover**: Lightweight brush preview and pinned-node inspector reticle.

### 7.2 Keyframe-Accelerated Timeline Scrubbing
- Maintain a flat `cellState: Uint8Array(W * H)` plus sparse **Keyframe Snapshots** every `K = 2,048` events (adaptive stride `K = 8,192` on grids `> 128×128` to cap keyframe memory `< 4 MB`).
- Seeking to any frame `t` restores the nearest preceding keyframe (`TypedArray.set`) and replays at most `K` events forward, avoiding linear replay from frame `0`.

---

## 8. State Management, Concurrency & Error Handling

- **Zustand `gridStore`**: Grid dimensions, flat `Uint8Array` terrain buffer, `start`, `goals[]`, `waypoints[]`, movement/corner/cost settings, active tool, brush size, and stroke-level **Command-Stack Undo/Redo** (compact `{idx, before, after}` patches).
- **Zustand `workspaceStore`**: Active mode, theme, pane algorithm configs (`1–2` in P0; up to `4` in P1), latest `SearchMetrics`, pinned inspector cell.
- **Imperative `PlaybackController` (outside React)**: Owns transferred `ArrayBuffer` traces, playback cursor, speed, and Canvas draw scheduling.
- **Worker Pool & Cancellation**: Pre-warms 1 Worker on startup; spawns up to `min(hardwareConcurrency || 2, 4)` Workers on demand for Compare/Benchmark. Stale results are dropped via `runId`; long-running operations support instant hard cancellation via `worker.terminate()` + replacement respawn.
- **Error Handling & Guardrails**: Typed `SearchStatus` codes (`Ok`, `InvalidGrid`, `StartBlocked`, `GoalBlocked`, `IncompatibleConfig`, `ExpansionLimitExceeded`, `MemoryLimitExceeded`, `InternalError`); Worker `try/catch` recovers from `WebAssembly.RuntimeError` (OOM) by respawning cleanly while preserving the user's edited grid; exceeding `maxEvents` (`1,000,000` = 16 MB) sets `traceTruncated = 1` while completing exact path and metrics.

---

## 9. Measurable Performance Goals (Targets, Not Guarantees)

> [!NOTE]
> The figures below are **measurable engineering goals and optimization budgets** on a reference mid-range desktop laptop (Chromium-based browser, 1080p/2× DPR display)—**not guaranteed SLAs** across all devices, mobile browsers, thermal states, or adversarial inputs. Actual performance will be measured empirically via our C++ CLI and Playwright harnesses and tracked against regressions.

| Dimension | Measurable Engineering Goal (Reference Desktop) | Measurement Method |
|---|---|---|
| **Wasm Initial Bundle Size** | Target `< 250 KB` gzipped (`.wasm + .js`) | Vite build output size check in CI |
| **Wasm Instantiation Latency** | Target `< 150 ms` warm Worker boot | Playwright `performance.mark` |
| **Pure C++ A\* (`100×100` maze, `recordEvents=false`)** | Target `< 2–5 ms` median (Wasm); `< 1 ms` (native `-O3`) | C++ `pf_cli` + in-worker benchmark harness (warm-up + median of 7 runs) |
| **Pure C++ A\* (`256×256` weighted, `recordEvents=false`)** | Target `< 15–30 ms` median (Wasm) | Automated benchmark suite |
| **Wasm Copy-Out + Worker Transfer (`200k` events, 3.2 MB)** | Target `< 5 ms` combined (contiguous slice + zero-copy transfer) | Worker-to-main timing instrumentation |
| **Playback Responsiveness (Explore & 2-Pane Compare)** | Target `60 FPS` (`< 8 ms` main-thread JS + Canvas work/frame) | DevTools / Playwright frame timing |
| **Timeline Random-Access Scrub (`200k` events)** | Target `< 5–10 ms` per seek | Keyframe seek unit benchmark |
| **Main-Thread Responsiveness During Search** | Target `0` long tasks `> 50 ms` caused by algorithm execution | Playwright `PerformanceObserver('longtask')` |
| **Peak Browser Heap (2-Pane Compare, `100×100`)** | Target `< 120 MB` total JS + Wasm heap | Playwright CDP memory metrics |

---

## 10. Native & WebAssembly Build Pipelines (`CMakePresets.json`)

| Preset | Toolchain | Purpose | Output |
|---|---|---|---|
| `native-debug` | `g++` / `clang++` (`-O0 -g -Wall -Wextra -Wpedantic -Werror`) | Development & debugging | `libpathfinding_core.a`, `pf_tests`, `pf_cli` |
| `native-asan` | `clang++` (`-fsanitize=address,undefined -fno-omit-frame-pointer -ffp-contract=off`) | Memory safety & UB gate in CI | Sanitized `pf_tests` |
| `native-release` | `g++` / `clang++` (`-O3 -DNDEBUG -ffp-contract=off`) | Native benchmark & parity reference | Optimized `pf_cli`, `pf_tests` |
| `wasm-release` | `emcmake cmake` (`-O3 -flto -fno-exceptions -fno-rtti -ffp-contract=off`) | Browser WebAssembly module | `packages/web/src/wasm/pf_engine.{js,wasm}` |
| `native-sfml` (P2 opt-in, `-DPF_BUILD_SFML=OFF` by default) | CMake `FetchContent` SFML `3.x` | Deferred P2 native desktop adapter | `pf_sfml` |

No precompiled `.wasm` binaries are committed to Git; CI and local scripts build Wasm reproducibly from C++ source with a pinned Emscripten version.
