# Implementation Handoff Guide (`v2-development`)

This document summarizes the locked-in architectural decisions, implementation order, verification commands, acceptance criteria, and critical invariants so a coding agent can begin **Milestone M0** immediately without repeating the planning phase.

---

## 1. Locked-In Constraints & Approved Decisions

- **Branching**: Work exclusively on **`v2-development`** (or feature branches targeting `v2-development`). **NEVER modify, overwrite, or push to `main`** (preserves v1 SFML baseline).
- **Zero-Backend Architecture**: 100% client-side static web app. No backend, external database, auth, telemetry, or paid services.
- **Single Algorithm Source of Truth**: Pure **C++20** (`packages/core`, zero SFML/Emscripten dependencies) compiled natively (Catch2 tests + CLI) and to **single-threaded WebAssembly** via Emscripten (`packages/wasm`). Never duplicate pathfinding algorithms in TypeScript.
- **Frontend Stack (`packages/web`)**: React 19 + TypeScript (strict) + Vite 6+ + Tailwind CSS v4 + Radix UI + Lucide + Zustand + Zod + 4-layer HTML5 2D Canvas + imperative off-React `PlaybackController`.
- **Licensing & Fonts**: Add an **MIT `LICENSE`** and `THIRD_PARTY_LICENSES.md` in M0. Do **not** use proprietary `arial.ttf` from v1; self-host OFL-licensed **`Inter`** and **`JetBrains Mono`**.
- **Deployment & Previews**:
  - Primary host: **GitHub Pages** (`https://shashank2401.github.io/pathfinding-visualizer-in-cpp/`).
  - Trigger: **Manual `workflow_dispatch` from `v2-development` initially**.
  - PR verification: CI-generated Playwright screenshots + HTML report + `dist/` artifacts (no external preview host).
- **Native SFML Adapter**: **Deferred to P2** (`apps/native-sfml`, opt-in `-DPF_BUILD_SFML=OFF` by default).

---

## 2. Critical Technical Invariants (Do Not Violate)

1. **Wasm Linear Memory Copy vs. Worker Transferable Handoff**:
   - `WebAssembly.Memory.buffer` **cannot** be transferred via `postMessage` and detaches on `memory.grow()`.
   - Pipeline semantics: **(1)** Copy grid bytes into Wasm linear memory (`HEAPU8.set`) → **(2)** run `_pf_run_search` → **(3)** refresh `HEAP*` views post-call and make **one contiguous copy** out of Wasm linear memory into standalone `ArrayBuffer`s (`HEAPU8.slice(...)`) → **(4)** transfer those standalone `ArrayBuffer`s **zero-copy** from Web Worker to Main Thread via `postMessage(msg, transferList)`.
   - Never use Embind per-event JS object marshaling; keep `SearchEvent` a flat 16-byte POD struct (`static_assert(sizeof(SearchEvent) == 16)`).
2. **No Misleading Optimality Guarantees**:
   - Centralize exact optimality verification in one C++ function `evaluateOptimality(grid, cfg)` returning `{guaranteedOptimal, OptimalityReason}` (see [ALGORITHM_SPEC.md](./ALGORITHM_SPEC.md#14-authoritative-optimality-verification)).
   - Enforce exact custom-cost admissibility inequalities (e.g., `Manhattan` inadmissible on 8-dir when $\beta < 2\alpha$; `Euclidean` inadmissible on 8-dir when $\beta < \sqrt{2}\alpha$, including uniform $\alpha=\beta=1$; `Octile` inadmissible when $\beta < \alpha$; `BFS` non-optimal on weighted terrain or $\alpha \ne \beta$ 8-dir).
   - All tie-breakers (`None`, `HigherG`, `CrossProduct`) must act **strictly as secondary comparators on exact $f$-ties**—never perturb $f$.
   - Drive all UI optimality badges exclusively from C++ `evaluateOptimality()`.
3. **Independent Test Oracle (Prevent Shared-Code Blind Spots)**:
   - Implement a completely independent test-only oracle in `tests/cpp/reference_oracle.hpp` (raw 2D-array `oracleBellmanFord` for small grids $\le 15\times 15$, standalone `oracleDijkstra`, standalone `oracleUnweightedBfs`) sharing **zero** code with `pf::Grid` or `pf::Dijkstra`.
   - First verify production `pf::Dijkstra` against the independent oracle; then differentially verify all other algorithms.
4. **Performance Targets Are Measurable Goals, Not Guarantees**:
   - Treat figures in [ARCHITECTURE.md](./ARCHITECTURE.md#9-measurable-performance-goals-targets-not-guarantees) (e.g., `< 250 KB` gzipped Wasm, `60 FPS` reference desktop playback, `< 5–10 ms` scrub seek) as regression budgets to measure empirically across real runs—never report fabricated numbers or claim universal SLAs.
5. **Strict P0 Priority**:
   - Complete the working vertical slice (**M0**) and full **P0** track (**M1 → M2 → M3**) before touching optional **P1** (**M4**) or **P2** (**M5**) features.

---

## 3. Implementation Order & Milestone Acceptance Criteria

| Step | Milestone | Scope Summary | Mandatory Exit Gate |
|---|---|---|---|
| **1** | **M0: Vertical Slice PoC (P0)** | `LICENSE`, `CMakeLists.txt`, `CMakePresets.json`, `scripts/`, minimal `packages/core` (`Grid`, 16-byte `SearchEvent`, `Dijkstra`), `packages/wasm` C ABI, `apps/cli`, `tests/cpp` (`oracleBellmanFord`), minimal `packages/web` (1 Worker + 1 Canvas), baseline `ci.yml`. | `native-asan` tests pass; Wasm builds; Node parity passes; Playwright runs C++ Dijkstra under `/pathfinding-visualizer-in-cpp/` with 0 console errors & screenshot artifact. |
| **2** | **M1: P0 C++20 Engine (P0)** | All 6 P0 algos (`BFS`, iterative `DFS`, `Dijkstra`, `A*`, `GBFS`, `Weighted A*`), 5 heuristics + `evaluateOptimality()`, strict secondary tie-breaking, 4/8-dir + `CornerPolicy` + custom costs, `_pf_run_benchmark` (`recordEvents=false`), 4 seeded `SplitMix64` generators. | 1,000+ grid independent-oracle differential tests pass under ASan/UBSan; exhaustive `evaluateOptimality()` negative matrix passes; 50-scenario Native ↔ Wasm parity + `memory.grow()` + 1,000-run leak stress pass. |
| **3** | **M2: Explore Workbench (P0)** | 4-layer HiDPI 2D Canvas, full grid editor (drag wall/weight/erase, drag `S`/`G`, resize `5×5–256×256`, zoom/pan, 100-step Undo/Redo, keyboard/touch), off-React `PlaybackController` + `KeyframeCache` scrubbing, Node Inspector, Light/Dark CVD-safe themes (OFL fonts), delayed No-Path banner. | Vitest Undo/Redo + keyframe-scrub equivalence + `vitest-axe` pass; Playwright flows 1–4 pass with desktop & mobile screenshots. |
| **4** | **M3: Compare Lab, Learn, Share & Manual Pages (v2.0 P0)** | 2-pane synchronized Comparison Lab (parallel Workers, metrics table, pure compute timing, deterministic explainer), 8 curated Learning scenarios, `localStorage` + `IndexedDB` + Zod v1 JSON + RLE/`deflate-raw` URL share (`4,000`-char cap) + PNG export, manual `deploy-pages.yml`. | All 8 Playwright E2E flows pass across Chromium/Firefox/WebKit; subpath asset check passes; `main` untouched; ready for manual GitHub Pages deploy from `v2-development`. |
| **5** | **M4: Optional P1** | `Bi-BFS`, `Bi-Dijkstra` (reversed backward edges + $\min_F + \min_B \ge \mu$), `JPS` (uniform 8-dir, `CornerPolicy::Never`), Prim/Kruskal/Caves, multi-goal/waypoints, 4-pane + Diff overlay, Batch Benchmark + SVG charts, Pseudocode sync, `h`-heatmap. | Independent-oracle 1,000-grid tests pass (incl. asymmetric weighted Bi-Dijkstra & JPS); Playwright Diff & Benchmark Cancel flows pass. |
| **6** | **M5: Optional P2** | Budget-capped `IDA*`, `D* Lite` + Dynamic Replanning Mode, optional `apps/native-sfml` (SFML 3.x via `FetchContent`). | IDA\* budget cap & D\* Lite 20-step dynamic oracle tests pass; SFML target builds & launches under `xvfb-run`. |

---

## 4. Standard Build, Test & Verification Commands (Target M0+ Interface)

```bash
# 1. One-time cloud VM toolchain bootstrap (installs pinned emsdk, npm deps, Playwright Chromium)
./scripts/setup-cloud-env.sh
source ~/.emsdk/emsdk_env.sh

# 2. Native C++20 Debug + ASan/UBSan tests (independent oracle + Catch2)
cmake --preset native-asan -G Ninja
cmake --build --preset native-asan
ctest --preset native-asan --output-on-failure

# 3. Native Release CLI (parity reference)
cmake --preset native-release -G Ninja
cmake --build --preset native-release --target pf_cli

# 4. WebAssembly build (-> packages/web/src/wasm/pf_engine.{js,wasm})
./scripts/build-wasm.sh

# 5. Frontend lint, strict typecheck, Vitest unit + Native-vs-Wasm parity tests
PF_CLI_PATH="$(pwd)/build/native-release/apps/cli/pf_cli" npm --prefix packages/web run lint
npm --prefix packages/web run typecheck
PF_CLI_PATH="$(pwd)/build/native-release/apps/cli/pf_cli" npm --prefix packages/web run test:ci

# 6. Production build (GitHub Pages subpath) & Playwright E2E + screenshot artifacts
VITE_BASE_PATH=/pathfinding-visualizer-in-cpp/ npm --prefix packages/web run build
npm --prefix packages/web run test:e2e
```

---

## 5. Top Known Risks & Gotchas

- **Emscripten GitHub Action**: Use **`emscripten-core/setup-emsdk@v15`** with a pinned `version` (the old `mymindstorm/setup-emsdk` migrated and broke in April 2026).
- **Subpath `.wasm` Loading**: Resolve `.wasm` via `new URL('./pf_engine.wasm', import.meta.url).href` in `locateFile` and test E2E mounted at `/pathfinding-visualizer-in-cpp/` starting in M0.
- **Cross-Target Float Parity**: Compile C++ native and Wasm with `-ffp-contract=off` and IEEE 754 `double` internally so x86_64 FMA does not diverge from Wasm32 `f64`.
- **Ubuntu 24.04 SFML**: Apt `libsfml-dev` is `2.6.1` (incompatible with SFML 3.0); keep `packages/core` 100% SFML-free and defer SFML 3.x (`FetchContent`) to P2.
- **GitHub Pages Environment Policy**: Before triggering manual `deploy-pages.yml` from `v2-development`, ensure GitHub Repo Settings → Pages = *GitHub Actions* and the `github-pages` environment allows `v2-development`.

---

## 6. Planning Document Index

| Document | Domain |
|---|---|
| [REPOSITORY_AUDIT.md](./REPOSITORY_AUDIT.md) | Verified audit of v1 (`main` @ `7d831f0`) bugs, coupling, and licensing gaps |
| [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) | Prioritized P0/P1/P2 product requirements and explicit exclusions |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | C++20/Wasm/React architecture, ABI copy vs. transfer model, Canvas & Worker design, measurable perf goals |
| [ALGORITHM_SPEC.md](./ALGORITHM_SPEC.md) | Mathematical contracts, custom-cost admissibility table, `evaluateOptimality()`, 11 algorithm specs |
| [UI_UX_PLAN.md](./UI_UX_PLAN.md) | Canvas-first wireframes, CVD-safe themes, OFL fonts, accessibility, library choices |
| [TESTING_PLAN.md](./TESTING_PLAN.md) | Independent reference oracle, differential/sanitizer/parity/unit/Playwright suites & gates |
| [DEPLOYMENT_PLAN.md](./DEPLOYMENT_PLAN.md) | Cloud VM verification, hosting comparison, CI YAML, manual GitHub Pages deploy from `v2-development` |
| [IMPLEMENTATION_ROADMAP.md](./IMPLEMENTATION_ROADMAP.md) | Detailed M0–M5 roadmap, acceptance criteria, and engineering standards |
| [RISK_REGISTER.md](./RISK_REGISTER.md) | 13 identified risks, severity, and concrete mitigations |
