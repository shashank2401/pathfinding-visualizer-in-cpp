# Pathfinding Visualizer 2.0

Work only on `v2-development`. Original SFML sources and `main` are unchanged. No public deployment, settings changes or M5 work.

## Release history

| Stage | Revision | Delivered |
| --- | --- | --- |
| M0 | `54e1a3a` | Native → Wasm → Worker → Canvas |
| M1 | `87b91d5` | Six searches, five heuristics, four seeded generators, oracles and timing |
| M2 | `b791869` | Responsive editor, history, playback, inspection and themes |
| M3 | `158d5aa`, `caa118b` | Comparison, Learn, storage, sharing, exports, mobile metrics and manual Pages |
| M4 | `c3d1565`, `0bf6026` | Bidirectional BFS and Dijkstra, Prim, Kruskal and cellular caves |
| M4 | `8ea76d1`, `b4c27b4` | Four independent Workers, exploration Diff and cancellable benchmark suites |
| M4 | `a7edfc3`, `ebccb6f` | Synchronized teaching aids, ordered routes and nearest-goal search |
| M4 | Current | Iterative Jump Point Search, ray visualization and live endpoint searches |

The verified v2.0 P0 release point is [caa118b](https://github.com/shashank2401/pathfinding-visualizer-in-cpp/actions/runs/50839280052). All mandatory flows passed Chromium, Firefox and WebKit. 37 checks passed and two CDP measurements were Chromium-only. M0–M2 and the first M3 build also passed hosted CI. Local static HTTP testing verified both Worker requests, Wasm MIME type and project subpath with no external requests.

## Verification and decisions

- Clang 19 ASan/UBSan passed 109,974 assertions in 10 cases covering 1,000 original differential grids, 1,000 additional asymmetric grids, 1,000 multi-stop cases, 1,500 JPS grids and 135 seeded generator checks. The independent tests validate costs, hop counts and legal cell-by-cell paths.
- Emscripten 5.0.1 and Node 22 passed 12 Vitest tests including 80 parity cases, 16 route combinations, 42 JPS cases, forced memory growth, 1,000 repeated runs, playback, accessibility, persistence and benchmark statistics. The web build uses strict TypeScript. Use the hosted browser builds when local Playwright downloads are unavailable.
- Two earlier hosted runs timed out on distinct WebKit clicks. Later revisions passed those flows, including [55 checks on a7edfc3](https://github.com/shashank2401/pathfinding-visualizer-in-cpp/actions/runs/50842384218). CI now preserves WebKit failure traces and allows a single retry for that engine. Check the final report for retries.
- Search classification follows the mathematical bounds in ALGORITHM_SPEC §1.3. Scaled Chebyshev is safe for cheap diagonals. Four-way Octile is bounded by Manhattan and expensive diagonals clamp to Manhattan. BFS requires exact step equality. A* ignores the weight reserved for Weighted A*. Costs above 1e20 are rejected to keep float traces finite.
- Extra route stops are limited to eight. Leg totals sum independent searches. Ordered routes omit the heatmap since their target changes. JPS requires one goal, no waypoints, weight 1, strict 8-way moves and admissible Octile or Euclidean. Live dragging is opt-in for Explore up to 100 × 100.

## Local performance observations

The P0 Worker and Wasm totaled 14,050 gzip bytes. Median native / Node Wasm A* times were 0.354 / 0.317 ms on the 100² maze and 20.865 / 15.294 ms on 256² terrain. Chromium sampled 58.9–61.1 FPS for 1.5 seconds each across 100² Explore, 100² Compare and 256² Explore. Compare used 14.5 MB of page JS and two 16 MiB Wasm heaps in that sample, excluding Worker JS. Mean 200k-event seek took 0.049 ms. For a synthetic 3.2 MB Wasm copy plus transfer, two sets of 31 samples gave medians of 10.7 and 3.9 ms, p95 of 30 and 34.3 ms. The 5 ms target is load-sensitive. Timings are observations on this VM.

## Continue

Fetch the branch, inspect the latest Verify v2 run and review its v2-review artifact. Reproduce with [the build instructions](README.md#build-and-verify). Follow the [manual Pages steps](README.md#manual-github-pages-deployment) only after release approval. GitHub must recognize the dispatch workflow on the default branch. M5 and the SFML adapter remain deferred.
