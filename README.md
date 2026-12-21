# Pathfinding Lab 2.0

Explore pathfinding on editable grids, compare two or four algorithms on the same terrain, and try eight guided experiments. The web app runs entirely in the browser. Web Workers run the C++20 engine compiled to WebAssembly. No accounts, server, tracking, or external fonts are required.

**Live demo:** [https://shashank2401.github.io/pathfinding-visualizer-in-cpp/](https://shashank2401.github.io/pathfinding-visualizer-in-cpp/)

## Try a search

Draw walls, drag the green S and red G, and choose **Run search**. Use **Weight** for terrain costs, or right-click to erase. Select Wall or Erase twice to change brush size. Generate a map from a numeric seed, experiment with custom step costs, and scrub the timeline. **Inspect** pins the current cell's values.

**Compare** shares edits, zoom and pan. Choose two or four panes. In two-pane mode **Diff** highlights cells expanded only by A, only by B or by both up to the current step. Set each pane's algorithm, heuristic and movement rules with its settings button. Synchronize by event count or percentage. Cost ratios require an optimal reference and matching movement rules. A step charges the destination's weight times the movement cost. BFS minimizes hops. Only the C++ engine classifies optimality. Compute time excludes tracing and rendering and uses the median of seven timed batches after warm-up. Small times are sensitive to browser clock precision and CPU contention.

**Learn** opens interactive counterexamples and a guide. **Scenarios** stores up to 50 named maps locally and imports or exports v1 JSON up to 2 MiB. Sites can lose this data if browser storage is cleared. Export PNG at the displayed position or export metrics after playback finishes. **Share** puts the map and pane configurations in a compressed URL fragment. Use JSON for links longer than 4,000 characters.

## Additional capabilities

**Benchmark** runs one dedicated Worker across 1–100 seeds per size. Each map uses opposite corners, geometric 8-way movement, no corner cutting, 25% random wall density where applicable, no braiding or ridges and guaranteed connectivity. The charts show median expanded nodes and compute time. The table includes timing IQR across seeds and the median cost ratio against Dijkstra. Export the per-map CSV or JSON before closing. Cancel terminates the Worker.

The generator menu also includes randomized Prim and Kruskal mazes and cellular caves. Caves retain the largest four-connected room and connect both endpoints.

Bidirectional BFS expands whole layers and minimizes hops. Bidirectional Dijkstra prices reversed edges using the original destination and certifies the cheapest connection from both queue minima. Blue shows forward search and purple shows reverse search. A ring marks the chosen meeting point during path reconstruction. Reverse g values give cost toward the goal along the recorded chain. Discovery counts unique cells, expansions count work in both directions, and peak frontier counts pending entries across both searches.

In Explore, expand **Pseudocode & overlays**. Step through a recorded search to follow the active operation. Turn on cost labels and zoom to 36 pixels per cell to see g, h, f and parent directions. For informed searches the heatmap shows the engine’s estimate from each walkable cell to the goal.

Expand **Goals & waypoints** in Explore, use Inspect to pin a walkable cell and add an ordered stop or an alternative goal. Repeat for up to eight extra stops. The route panel shows leg costs or the goal reached. Each ordered leg starts fresh, with total search work summed across legs. Use Dijkstra or admissible A* for the cheapest goal. Alternative goals require one-way search. A new map clears extra stops.

Jump Point Search uses iterative horizontal, vertical and diagonal sweeps to find jump points. Orange cells mark jump rays. The reported path includes every step and timings include preprocessing. Use unit terrain, one goal, no waypoints, 8-way movement and strict corners. Choose Octile with diagonal cost between one and two straight steps. Euclidean also requires a diagonal cost of at least √2 times the straight cost.

Turn on **Live endpoint search** in Explore to show the updated result as you drag S or G on grids up to 100 × 100. Larger boards use the normal Run button.

## Controls

| Action | Keyboard or pointer |
| --- | --- |
| Paint, move endpoints, pin | Focus grid, arrows, Enter or Space, S or G, I |
| Erase | Delete on grid or right-click |
| Step / jump | Outside grid, Left or Right / Home or End |
| Play or pause | Space outside grid and controls |
| Pan or zoom | Pan tool, middle drag, wheel or pinch |
| Fit / unpin | F or 0 / Escape |
| Undo / redo | Ctrl or Cmd + Z / Ctrl or Cmd + Shift + Z |

## Build and verify

Use Linux, CMake 3.24+, Ninja, Clang with ASan/UBSan, GCC with C++20, Python 3, Git, Node 22.12+ and npm. The first build needs package access. Setup installs Emscripten 5.0.1, locked web dependencies and Playwright browsers. Install Playwright system dependencies if needed on a fresh runner.

```sh
./scripts/setup-cloud-env.sh
source ~/.emsdk/emsdk_env.sh
cmake --preset native-asan
cmake --build --preset native-asan
ctest --preset native-asan --output-on-failure
cmake --preset native-release
cmake --build --preset native-release --target pf_cli
./scripts/build-wasm.sh
cd packages/web
npm run lint
npm run test:ci
VITE_BASE_PATH=/pathfinding-visualizer-in-cpp/ npm run build
node ../../scripts/verify-dist.mjs
npm run test:e2e
```

The production build runs strict TypeScript checks. The parity suite looks for the release CLI at the preset location or uses `PF_CLI_PATH`. For local development use `npm run dev` from `packages/web` and visit `/pathfinding-visualizer-in-cpp/`. Rebuild Wasm after C++ changes. The distribution is `packages/web/dist`. Serve over HTTP with the correct base path and `application/wasm` MIME type.

Native CLI input is a single JSON object on stdin. `width`, `height`, `start`, `goal` and `cells` use row-major indices and uncompressed terrain bytes. `config` is an array of algorithm, heuristic, direction count, corner policy, tie-break, straight cost, diagonal cost and heuristic weight. See [the C++ enums](packages/core/include/pf/search.hpp) and [parity examples](packages/web/tests/unit/parity.test.ts). Use `benchmark: true` for median and IQR or `mapOnly: true` with `generator` for a deterministic map.

## Manual GitHub Pages deployment

1. Confirm the latest `Verify v2` CI run on `main` is green.
2. In repository settings, ensure **Settings → Pages → Build and deployment → Source** is set to **GitHub Actions**, and **Settings → Environments → github-pages** allows deployments from `main`.
3. In **Actions → Deploy v2 to GitHub Pages → Run workflow**, select branch `main` and dispatch. Both the `build` and `deploy` jobs enforce `refs/heads/main`, and Playwright E2E checks must pass before upload and deployment.
4. Open the live site at [https://shashank2401.github.io/pathfinding-visualizer-in-cpp/](https://shashank2401.github.io/pathfinding-visualizer-in-cpp/) after deployment completes and run a search to verify. To roll back, revert or restore a known-good commit on `main`, confirm CI passes, and re-run the manual deployment workflow.

The v2 source uses the [MIT license](LICENSE). See [third-party notices](THIRD_PARTY_LICENSES.md). Planning contracts live under [docs/planning](docs/planning/HANDOFF.md).

---

## Original native SFML application (v1)

The original standalone C++/SFML 3.0 desktop implementation is preserved untouched on the [`v1-legacy` branch](https://github.com/shashank2401/pathfinding-visualizer-in-cpp/tree/v1-legacy) (commit `7d831f0`).

A C++ application built with SFML 3.0 that interactively visualizes Dijkstra's and A\* pathfinding algorithms on a grid. Users can define obstacles (walls) and observe the step-by-step search process, culminating in the display of the geometrically accurate shortest path found by each algorithm.

---

## Features

- **Interactive Grid:** Click cells to toggle them between traversable ground (orange) and impassable walls (white).
- **Dijkstra's Algorithm:** Visualize the classic shortest-path algorithm with **geometric costs** (1 unit for straight moves, √2 for diagonals).
- **A\* Search Algorithm:** Informed search using **Chebyshev distance heuristic** for 8-directional movement with geometric costs.
- **Animated Search:** Observe the algorithms' exploration process step-by-step:
  - **Open nodes** (considered): Cyan
  - **Visited nodes** (processed): Grey
  - **Final path**: Green (Dijkstra) / Magenta (A\*)
- **SFML 3.0 Compatibility:** Modern API usage including:
  - `std::optional` for event handling
  - `sf::Vector2<T>` for coordinates/sizes

---

## Usage

- **Toggle Walls:** Left-click grid cells (white ↔ orange)
- **Run Dijkstra:** Click green "DIJKSTRA" button (right panel)
- **Run A\*:** Click magenta "A\*" button (right panel)
- **Clear Animation:** Toggle any wall to reset visualization
- **Exit:** Esc key or close window

---

## Implementation Notes
- **8-directional movement** uses geometric costs:
  - **Straight moves**: 1.0 unit
  - **Diagonal moves**: √2 units (~1.414)
- **Chebyshev distance heuristic** is admissible with geometric costs
- **Path costs** represent true geometric distance on the grid

---

## Author
**Shashank Raj**
