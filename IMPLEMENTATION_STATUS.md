# Pathfinding Visualizer 2.0 • v2-development

M0 verified locally. Clang 19 ASan/UBSan vs independent Bellman-Ford, native release CLI, Wasm, ESLint, strict TypeScript, Node parity, Vite production build and Chromium Worker Dijkstra subpath smoke passed. Hosted CI unconfirmed.

This environment blocks the SDK and Playwright CDNs. Local verification uses Debian Emscripten 3.1.69 and system Chromium (PF_CHROMIUM=/usr/bin/chromium). CI and bootstrap pin SDK 5.0.1. Run docs/planning/HANDOFF.md §4 after setup. Next implement M1 against ALGORITHM_SPEC.md and TESTING_PLAN.md, then M2 and M3. No deployment authorized.
