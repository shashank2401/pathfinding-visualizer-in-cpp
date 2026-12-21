# Pathfinding Visualizer 2.0

Work exclusively on `v2-development`. The original SFML files and `main` remain unchanged. No deployment or settings change authorized.

## Verified history

- M0 `54e1a3a` delivered the native → Wasm → Worker → Canvas vertical slice.
- M1 `87b91d5` added six searches, five heuristics, four deterministic generators, optimality classification, compute timings and independent oracles.
- M2 `b791869` added the responsive Explore editor, bounded history, layered Canvas, playback, node inspection and themes.
- GitHub Actions passed all three revisions. See runs 50802789086, 50803329959 and 50804707975.

## M3 release candidate

Two synchronized Workers share the editor and viewport. Compare includes separate movement rules, metrics and explanations. Learn has eight experiments. Preferences, a local scenario library, validated v1 JSON, compressed fragment links, PNG and metrics exports work client-side. README covers setup and the manual, branch-guarded Pages workflow.

Local verification used Clang 19 ASan/UBSan, release CLI, Emscripten 5.0.1, Node 22 and the production Pages subpath. Native tests passed including 1,000 differential grids. ESLint, Prettier, strict TypeScript, nine Vitest tests (50 parity scenarios, growth, 1,000 repeats, history, scrub, axe, serialization and cancellation), production build, asset checks and actionlint passed. System Chromium passed 13 Playwright checks including axe and screenshots at 1440×900 and 390×844. Stock Firefox ESR via Playwright BiDi passed the initial 11 functional checks. WebKitGTK passed eight WebDriver flows (447px minimum window). The bundled Playwright browser downloads are blocked locally. Use hosted Verify v2 for the mandatory three-browser gate before M4.

At 320×640 and 667×375 the original table could collapse both grids. Compact screens now open a transposed metrics dialog and keep a minimum board height. Chromium and WebKitGTK checks covered both orientations. Short windows scroll vertically.

### Local measurements

- Worker and Wasm combined gzip size was 14,050 bytes. Warm-up plus seven compute samples for seed 42 gave median native / Node Wasm times of 0.354 / 0.317 ms for the 100² maze and 20.865 / 15.294 ms for 256² terrain.
- Chromium sampled 60.6 FPS on 100² Explore, 61.1 on 100² Compare and 58.9 on 256² Explore over 1.5 seconds each. No observed long tasks. Worker boot took 7.4–10.7 ms. The 100² comparison sample had 14.5 MB of used page JS heap and two 16 MiB Wasm heaps. This excludes Worker JS and does not measure peak memory.
- Mean 200k-event seek took 0.049 ms. Copy plus handoff took 1.7–7.5 ms for 694–142,794 events. A separate Chromium test copied a synthetic 3.2 MB payload (200k events) from WebAssembly.Memory and transferred the buffer from a Worker. The median was 10.7 ms and p95 was 30 ms across 31 samples under concurrent build load, above the 5 ms target. These are local observations, not guarantees.

### Decisions and next steps

Follow the mathematical bounds in ALGORITHM_SPEC §1.3. Scaled Chebyshev remains safe for cheap diagonals. Four-way Octile is bounded by Manhattan and expensive diagonals clamp to Manhattan. BFS uses exact step equality. A* ignores the weight reserved for Weighted A*. Ties use exact equality for strict weak ordering. Movement costs above 1e20 are rejected to keep float traces finite.

Follow [HANDOFF](docs/planning/HANDOFF.md) §4 for verification. Check the hosted run at the branch head and resolve any failure before continuing M4 in roadmap order. Do not start M5. Pages dispatch requires workflow registration on the default branch. See [manual steps](README.md#manual-github-pages-deployment).

## M4 progress

Hosted M3 run [50838534304](https://github.com/shashank2401/pathfinding-visualizer-in-cpp/actions/runs/50838534304) passed 34 Playwright checks across Chromium, Firefox and WebKit. The two skips are the Chromium-only CDP sample on the other browsers. Local compact-screen checks also passed Firefox ESR. A second 31-sample 3.2 MB copy test after the build measured 3.9 ms median and 34.3 ms p95. Serving the extracted M3 ZIP over plain HTTP confirmed both Wasm responses used application/wasm and every resource was under the project subpath.

Bidirectional BFS and Dijkstra use level and distance bounds, respectively. The native ASan/UBSan suite passed the original 1,000 grids with both algorithms and 1,000 additional asymmetric grids. Eight algorithms passed 80 native/Wasm parity cases in total.
Lint, strict build, asset validation, nine Vitest tests and 14 Chromium checks passed. Next verify Prim, Kruskal and caves before extending comparison.

The P0 release point is `caa118b` with 37 Playwright passes and two CDP-only skips in [50839280052](https://github.com/shashank2401/pathfinding-visualizer-in-cpp/actions/runs/50839280052). M4 `c3d1565` added the two-ended searches. Prim, Kruskal and B5678/S45678 caves now support deterministic seeds and pin connectivity. Native ASan/UBSan passed 135 new map checks including 256², all seven generators participated in parity, and the web checks passed including three targeted Chromium flows. Next extend synchronized comparisons and verify Diff.

The two-ended search commit passed hosted run 50840182471. Four-pane Compare supports separate settings, shared edits, timing, ratios per movement policy, synchronized playback, links and exports. Two-pane Diff uses first expansion events up to the current cursor. All 17 Chromium checks, nine Vitest tests, lint, strict TypeScript, production build and asset checks passed. Next add cancellable benchmarks.

M4 `8ea76d1` added four-pane comparison and Diff. Hosted run 50840500335 for the previous generator commit passed 42 tests and timed out clicking Pause in WebKit. Pause flows now use the slowest playback rate and allow slow browser input. Batch Benchmark supports grid sizes, seeds, cancel, SVG bars, timing and cost statistics, CSV and JSON. Ten unit tests and five targeted Chromium checks passed including cancellation, rerun, axe, CSV download, mobile and pause. Lint, typecheck and asset validation passed. Next verify the hosted run and Explore teaching overlays.

M4 `b4c27b4` added benchmarks. Explore now highlights C++ pseudocode steps and displays the C++ heuristic field, cell costs and parent arrows. Clang sanitizers, event-to-field checks, lint, strict TypeScript, ten Vitest tests, build, subpath and five targeted Chromium flows passed. Next verify multi-goal and ordered stops independently.

Hosted run 50841374093 passed four-pane and Diff. M4 `a7edfc3` added synchronized teaching aids. Nearest-goal and ordered routes now support up to eight additional cells, validation, undo and link persistence. A heatmap is only shown for a single search, since ordered legs change target. Native ASan/UBSan passed 1,000 additional route-oracle cases. Six targeted Chromium checks and 11 unit tests passed including 16 additional CLI/Wasm combinations. Next verify JPS including compatibility, rays and reconstructed paths.
