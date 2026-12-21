# Pathfinding Visualizer 2.0 • v2-development

M0 verified locally. Clang 19 ASan/UBSan vs independent Bellman-Ford, native release CLI, Wasm, ESLint, strict TypeScript, Node parity, Vite production build and Chromium Worker Dijkstra subpath smoke passed. Hosted CI unconfirmed.

This environment blocks the SDK and Playwright CDNs. Local verification uses Debian Emscripten 3.1.69 and system Chromium (PF_CHROMIUM=/usr/bin/chromium). CI and bootstrap pin SDK 5.0.1. Run docs/planning/HANDOFF.md §4 after setup. Next implement M1 against ALGORITHM_SPEC.md and TESTING_PLAN.md, then M2 and M3. No deployment authorized.

M1 passed locally. Six searches, five heuristics, four seeded generators, optimality reasons and trace-free timings in CLI and Wasm. ASan/UBSan passed 300 small + 700 medium grids against separate oracles, the classification matrix, large traversal and budget tests. Three Vitest tests passed (50 native/Wasm cases, forced growth, 1,000 repeats and timing); lint, build, Chromium smoke passed. Sample medians for seed 42 on this VM (ms, native / Node Wasm) were 0.300 / 0.326 on 100² maze and 16.291 / 14.182 on 256² terrain.

Clarifications to inconsistent table entries in ALGORITHM_SPEC §1.3 follow the formulas. Scaled Chebyshev remains safe for cheap diagonals. Four-way Octile is bounded by Manhattan and expensive diagonals clamp to Manhattan. BFS uses exact step equality. A* ignores the weight reserved for Weighted A*. Ties use exact equality for strict weak ordering. Movement costs above 1e20 are rejected to keep float traces finite. Next build M2 per UI_UX_PLAN.md, verify flows 1–4, then M3.
