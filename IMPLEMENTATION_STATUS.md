# Pathfinding Visualizer 2.0

Work exclusively on `v2-development`. The original SFML files and `main` remain unchanged. No deployment or settings change authorized.

## Verified history

- M0 `54e1a3a` delivered the native → Wasm → Worker → Canvas vertical slice.
- M1 `87b91d5` added six searches, five heuristics, four deterministic generators, optimality classification, compute timings and independent oracles.
- M2 `b791869` added the responsive Explore editor, bounded history, layered Canvas, playback, node inspection and themes.
- GitHub Actions passed all three revisions. See runs 50802789086, 50803329959 and 50804707975.

## M3 release candidate

Two synchronized Workers share the editor and viewport. Compare includes separate movement rules, metrics and explanations. Learn has eight experiments. Preferences, a local scenario library, validated v1 JSON, compressed fragment links, PNG and metrics exports work client-side. README covers setup and the manual, branch-guarded Pages workflow.

Local verification used Clang 19 ASan/UBSan, release CLI, Emscripten 5.0.1, Node 22 and the production Pages subpath. Native tests passed including 1,000 differential grids. ESLint, Prettier, strict TypeScript, nine Vitest tests (50 parity scenarios, growth, 1,000 repeats, history, scrub, axe, serialization and cancellation), production build, asset checks and actionlint passed. System Chromium passed 12 Playwright checks including axe and screenshots at 1440×900 and 390×844. WebKitGTK passed eight WebDriver flows (447px minimum window). The bundled Playwright browser downloads are blocked locally. Use hosted Verify v2 for the mandatory three-browser gate before M4.

### Local measurements

- Worker and Wasm combined gzip size was 14,050 bytes. Warm-up plus seven compute samples for seed 42 gave median native / Node Wasm times of 0.354 / 0.317 ms for the 100² maze and 20.865 / 15.294 ms for 256² terrain.
- Chromium sampled 60.6 FPS on 100² Explore, 61.1 on 100² Compare and 58.9 on 256² Explore over 1.5 seconds each. No observed long tasks. Worker boot took 7.4–10.7 ms. The 100² comparison sample had 14.5 MB of used page JS heap and two 16 MiB Wasm heaps. This excludes Worker JS and does not measure peak memory.
- Mean 200k-event seek took 0.049 ms. Copy plus handoff took 1.7–7.5 ms for 694–142,794 events. The 5 ms target was exceeded on one run and 200k transfer remains unverified. These are local observations, not guarantees.

### Decisions and next steps

Follow the mathematical bounds in ALGORITHM_SPEC §1.3. Scaled Chebyshev remains safe for cheap diagonals. Four-way Octile is bounded by Manhattan and expensive diagonals clamp to Manhattan. BFS uses exact step equality. A* ignores the weight reserved for Weighted A*. Ties use exact equality for strict weak ordering. Movement costs above 1e20 are rejected to keep float traces finite.

Follow [HANDOFF](docs/planning/HANDOFF.md) §4 for verification. Check the hosted run at the branch head and resolve any failure before starting M4 in roadmap order. Do not start M5. Pages dispatch requires workflow registration on the default branch. See [manual steps](README.md#manual-github-pages-deployment).
