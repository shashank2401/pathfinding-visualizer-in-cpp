# Repository Audit: `pathfinding-visualizer-in-cpp`

> [!NOTE]
> All findings in this document are verified directly against commit [`7d831f0`](https://github.com/shashank2401/pathfinding-visualizer-in-cpp/commit/7d831f0af1784ee1aee9bce51703fe565197ef16) on branch `main` (including merged PR #1, which added a Clear button to `main.cpp`). Assumptions and inferences are explicitly labeled as such.

---

## 1. Repository Inventory & Metadata

| Property | Verified Value |
|---|---|
| **Repository** | `https://github.com/shashank2401/pathfinding-visualizer-in-cpp` |
| **Default Branch** | `main` (preserved untouched at `7d831f0` for v1 SFML baseline) |
| **Commit History** | 5 commits (`edad494` initial commit, `47bb231` README fix, `2c892eb` geometric costs, `3556157` PR #1 clear button, `7d831f0` merge PR #1) |
| **Visibility / License** | Public; **no `LICENSE` file on `main`** (`licenseInfo: null`) — **MIT License approved for `v2-development`** |
| **CI / Build / Test Infrastructure** | None on `main` (no `CMakeLists.txt`, `Makefile`, `.github/`, or test suite) |

### File Inventory (Baseline `main` @ `7d831f0`)

| File | Size | Purpose | Status / Notes |
|---|---|---|---|
| [main.cpp](../../main.cpp) | 23,997 B (513 lines) | Entire application: windowing, UI (Dijkstra, A\*, Clear buttons), grid state, algorithms, animation, rendering | Monolithic single `main()` function; tightly coupled to SFML 3.0 |
| [README.md](../../README.md) | 1,717 B (42 lines) | Feature overview, usage controls, implementation notes | Contradicts implementation on A\* heuristic; omits Clear button added in PR #1 and build instructions |
| `arial.ttf` | 367,112 B | Bundled TrueType font loaded at runtime | **Licensing issue**: proprietary Monotype/Microsoft font committed to Git (replaced by OFL fonts in v2) |
| [.gitignore](../../.gitignore) | 399 B (37 lines) | Ignores Windows/Visual Studio/IDE/object artifacts | Covers basic native builds; lacks CMake/Emscripten/Node rules |

---

## 2. Algorithmic Correctness & Edge-Case Audit

### 2.1 Existing Algorithms

Only two algorithms are implemented, both inline inside the `sf::Event::MouseButtonPressed` handler in [main.cpp](../../main.cpp):

- **Dijkstra's Algorithm**: [main.cpp](../../main.cpp#L195-L285)
- **A\* Search**: [main.cpp](../../main.cpp#L299-L397)

### 2.2 Verified Algorithmic Bugs & Subtle Defects

#### 1. Documentation–Implementation Mismatch on A\* Heuristic (Verified — High)
- **Documentation** ([README.md](../../README.md#L11), [L36](../../README.md#L36)) claims A\* uses the **Octile distance heuristic** for 8-directional movement with geometric costs (`1.0` cardinal, $\sqrt{2}$ diagonal).
- **Actual code** ([main.cpp](../../main.cpp#L314-L319)) implements **Chebyshev distance**:
  ```cpp
  auto heuristic = [&](int x, int y) {
      int dx = std::abs(x - endX);
      int dy = std::abs(y - endY);
      return static_cast<float>(std::max(dx, dy)); // Chebyshev distance
  };
  ```
- **Correctness impact**: Chebyshev distance satisfies $h_{\text{cheb}}(n) \le h_{\text{octile}}(n) \le h^*(n)$ under $(1, \sqrt{2})$ costs, so A\* remains **admissible and optimal**. However, it systematically underestimates every diagonal step by $\sqrt{2} - 1 \approx 0.414$, weakening heuristic pruning and expanding more nodes than true Octile distance:
  $$h_{\text{octile}}(\Delta x, \Delta y) = \max(\Delta x, \Delta y) + (\sqrt{2} - 1)\min(\Delta x, \Delta y)$$

#### 2. Unchecked Diagonal Corner-Cutting (Verified — High)
- In both Dijkstra ([main.cpp](../../main.cpp#L234-L242)) and A\* ([main.cpp](../../main.cpp#L345-L353)), diagonal moves (`dir.x != 0 && dir.y != 0`) only verify `!wall[ny][nx]`.
- Neither adjacent cardinal cell (`wall[cy][nx]`, `wall[ny][cx]`) is checked.
- **Consequence**: Paths cut directly across wall corners and pass diagonally through airtight diagonal wall junctions (e.g., walls at `(x+1, y)` and `(x, y+1)` do not block moving from `(x, y)` to `(x+1, y+1)`). Corner-cutting policy must be explicit and configurable (`Never`, `AtMostOneObstacle`, `Always`).

#### 3. Flawed Floating-Point Stale-Entry Guard (Verified — Medium)
- Both algorithms discard stale priority-queue entries via ([main.cpp](../../main.cpp#L222), [L333](../../main.cpp#L333)):
  ```cpp
  if (cd > dist[cy][cx] + std::numeric_limits<float>::epsilon())
      continue;
  ```
- **Technical flaws**:
  1. `std::numeric_limits<float>::epsilon()` ($\approx 1.19 \times 10^{-7}$) is the ULP spacing at `1.0f`, **not** scaled to `dist[cy][cx]`. Once `dist[cy][cx] >= 2.0f`, adding `epsilon()` rounds away to zero in IEEE 754 `float`.
  2. Because `pq.push({nd, nx, ny})` stores the **exact bit pattern** written to `dist[ny][nx] = nd`, checking `cd > dist[cy][cx]` needs **no** epsilon; adding `+ epsilon` at small distances can mistakenly accept stale entries.
  3. There is no `closed` / `settled` array. An explicit `closed[idx]` check prevents duplicate expansion unambiguously.
  4. Single-precision `float` accumulates rounding drift on long diagonal paths; `double` is strongly preferred internally.

#### 4. Missing Deterministic Tie-Breaking in Priority Queues (Verified — Medium)
- Dijkstra comparator ([main.cpp](../../main.cpp#L206)): `return a.d > b.d;`
- A\* comparator ([main.cpp](../../main.cpp#L310)): `return a.f > b.f;`
- **Consequences**:
  - `std::priority_queue` is unstable; equal-priority nodes pop in heap-shape-dependent order, undermining reproducibility.
  - For A\*, omitting secondary tie-breaking (preferring higher `g` / lower `h` on exact `f` ties) causes unnecessary exploration of large equal-`f` plateaus in open space.

#### 5. Path Reconstruction Fragility & Missing Defensive Guards (Verified — Medium)
- Path reconstruction ([main.cpp](../../main.cpp#L259-L269), [L371-L381](../../main.cpp#L371-L381)):
  ```cpp
  while (!(tx == startX && ty == startY)) {
      finalPath.emplace_back(tx, ty);
      sf::Vector2i p = prev[ty][tx];
      tx = p.x; ty = p.y;
  }
  ```
- No guard checks for invalid parent `(-1, -1)`, out-of-bounds coordinates, or step count exceeding `N * N` (cycle guard).
- `start == end` is never exercised because start and end are hardcoded to `(0, 0)` and `(19, 19)` ([main.cpp](../../main.cpp#L57-L58)).

#### 6. Premature "No Path Found" Message & Wasted Animation Frame (Verified — Low/Medium)
- `currentMessage = "Dijkstra: No Path Found!";` ([main.cpp](../../main.cpp#L282), [L394](../../main.cpp#L394)) is set **before** animation plays, spoiling the result immediately while cells are still animating.
- Both algorithms push `{start, sf::Color::Cyan}` as frame 0 ([main.cpp](../../main.cpp#L212), [L323](../../main.cpp#L323)), which playback explicitly ignores ([main.cpp](../../main.cpp#L431), [L451](../../main.cpp#L451)), producing a silent 20 ms no-op delay.

---

## 3. Code Structure, Coupling & Maintainability Audit

| Dimension | Finding (Verified) | Severity |
|---|---|---|
| **Monolithic `main()`** | All 513 lines live inside a single `main.cpp` with zero headers, classes, modules, or helper functions beyond two inline lambdas (`resetGridColors`, `heuristic`). | High |
| **Algorithm–Renderer Coupling** | Algorithms directly manipulate `sf::Vector2i`, `sf::Color`, and push `AnimationStep{coord, sf::Color}` inside `window.pollEvent()`. Algorithms cannot run headless, cannot be unit-tested, and cannot target WebAssembly without full extraction. | Critical |
| **Duplicated Logic** | Dijkstra ([L185-L286](../../main.cpp#L185-L286)) and A\* ([L288-L398](../../main.cpp#L288-L398)) duplicate ~90 lines of setup, priority queue loop, relaxation, path reconstruction, and animation playback ([L425-L462](../../main.cpp#L425-L462)). | High |
| **Hardcoded Constants** | `GRID_SIZE = 20`, `CELL_SIZE = 25`, `start = (0,0)`, `end = (19,19)`, `animationDelay = 20ms`, and fixed colors are compile-time constants or local literals. | High |
| **Non-Portable Initialization** | `const float DIAGONAL_COST = std::sqrt(2.0f);` ([L22](../../main.cpp#L22)) relies on runtime dynamic initialization (not standard `constexpr` in C++17/20). | Low |
| **Signed/Unsigned Warnings** | `currentDijkstraAnimFrame < dijkstraAnimationSteps.size()` ([L427](../../main.cpp#L427), [L447](../../main.cpp#L447)) compares `int` with `std::size_t`. | Low |
| **Silent Asset Failure** | `if (!font.openFromFile("arial.ttf")) return -1;` ([L45-L49](../../main.cpp#L45-L49)) exits silently with no diagnostic if launched outside the repo root. | Medium |

---

## 4. SFML Dependencies, UI & Rendering Architecture Audit

### 4.1 SFML 3.0 Dependency Findings
- Verified SFML 3.0 API usage: `sf::VideoMode({w, h})` ([L40](../../main.cpp#L40)), `font.openFromFile(...)` ([L45](../../main.cpp#L45)), `std::optional<sf::Event> window.pollEvent()` ([L148](../../main.cpp#L148)), `event->getIf<...>()` ([L154](../../main.cpp#L154)), `sf::Text(font)` constructor ([L69](../../main.cpp#L69)), and `Rect::size` ([L95](../../main.cpp#L95)).
- **Environment Compatibility Finding (Verified)**: Ubuntu 24.04 LTS (`noble`) apt repositories only provide `libsfml-dev` `2.6.1+dfsg-2build2`, which **cannot compile** SFML 3.0 code. Building the optional P2 native SFML target on Linux/CI requires CMake `FetchContent` pulling SFML 3.x from source.

### 4.2 Rendering & UI Defects (Verified)
1. **Per-Cell Draw Call Overhead**: Renders `GRID_SIZE * GRID_SIZE` (400) separate `sf::RectangleShape` draw calls every frame ([L473-L481](../../main.cpp#L473-L481)) instead of a batched `sf::VertexArray`.
2. **Start and End Visual Ambiguity**: Both Start and End render as identical solid `sf::Color::Blue` squares ([L139-L140](../../main.cpp#L139-L140), [L485-L493](../../main.cpp#L485-L493)) with no labels or icons.
3. **Layout / Margin Mismatch**: `windowHeight = GRID_SIZE * CELL_SIZE + 2 * MARGIN` (`520px`), yet grid cells render starting at `(0, 0)` ([L478](../../main.cpp#L478)), leaving a 20 px black strip at the bottom and 0 px margin on top/left. Also note PR #1 changed button width calculation to `std::max(diBounds.size.x, clBounds.size.x)` ([L95](../../main.cpp#L95)), omitting `aBounds.size.x`.
4. **Text Overflow / Clipping**: `messageText` at `x = 510` in a `700px` window has only `190px` available; `"Dijkstra: No Path Found!"` at `24px` clips off the right border.
5. **Inaccessible Palette**: Red outlines on bright orange cells with green/magenta paths and white walls fail WCAG contrast and color-vision-deficiency (CVD) usability.
6. **Interaction Limits**: Single-click wall toggle plus PR #1's "Clear" button ([L399-L419](../../main.cpp#L399-L419)), but still no drag painting, erasing tool, movable start/end, weighted terrain, or playback controls (pause/step/speed/scrub).

---

## 5. Performance Limitations Audit

| Bottleneck | Verified Location | Scaling Impact |
|---|---|---|
| **Nested 2D `std::vector<std::vector<T>>`** | `wall` ([L52](../../main.cpp#L52)), `gridColors` ([L54](../../main.cpp#L54)), `dist`/`g_cost`/`prev` ([L196-L197](../../main.cpp#L196-L197), [L300-L301](../../main.cpp#L300-L301)) | Poor cache locality, `O(H)` heap allocations per run, plus `std::vector<bool>` proxy overhead. |
| **Synchronous Search on UI Thread** | Inside `window.pollEvent()` ([L195-L398](../../main.cpp#L195-L398)) | Freezes window event loop on large grids; no cancellation possible. |
| **1-Event-Per-20ms Animation Cap** | [L66](../../main.cpp#L66), [L425-L462](../../main.cpp#L425-L462) | Hard-capped at 50 events/sec; a 10,000-event search takes >3.3 minutes with no batching or speed control. |
| **Color-Coupled Event Recording** | `AnimationStep{sf::Vector2i, sf::Color}` ([L30-L34](../../main.cpp#L30-L34)) | Records UI colors instead of semantic search events; impossible to inspect `g/h/f`, compute metrics, or re-theme. |

---

## 6. Documentation vs. Implementation Discrepancies

| Claim in [README.md](../../README.md) | Verified Reality in [main.cpp](../../main.cpp) (`7d831f0`) |
|---|---|
| *"A\* Search Algorithm: Informed search using **Octile distance heuristic**"* ([L11](../../README.md#L11), [L36](../../README.md#L36)) | Implements **Chebyshev distance** (`std::max(dx, dy)`), not Octile distance ([L314-L319](../../main.cpp#L314-L319)). |
| *"geometrically accurate shortest path"* ([L3](../../README.md#L3), [L37](../../README.md#L37)) | Computes geometric step costs (`1.0` / $\sqrt{2}$), **but** allows diagonal corner-cutting through solid wall junctions and never displays numeric path cost. |
| Usage lists only Toggle Walls, Dijkstra, A\*, and *"Toggle any wall to reset visualization"* ([L24-L28](../../README.md#L24-L28)) | PR #1 (`7d831f0`) added a red **"Clear"** button ([L399-L419](../../main.cpp#L399-L419)) that resets all walls and animations, which is not documented in `README.md`. |
| No build/run instructions or SFML version setup steps | Users cannot tell how to compile, link SFML 3.0, or where `arial.ttf` must reside. |

---

## 7. Licensing & Asset Compliance (Approved Resolution)

1. **License**: No `LICENSE` exists on `main`. Per owner approval, an **MIT `LICENSE`** will be added on `v2-development` during Milestone M0.
2. **Proprietary Font (`arial.ttf`)**: Arial is a copyrighted commercial typeface owned by Monotype. It will **not** be used in v2; `v2-development` will use OFL-licensed fonts (**Inter** and **JetBrains Mono**) with `THIRD_PARTY_LICENSES.md`, while leaving `main` completely untouched.

---

## 8. Reusability Assessment

| Component | Verdict | Rationale |
|---|---|---|
| **Core Concept: Decoupled Search-Trace Recording** | **Reuse & Generalize** | Recording search steps into a linear buffer and replaying them afterward is the right architecture—upgraded to semantic, color-free, compact 16-byte binary events. |
| **Geometric Movement Costs (`1.0` / $\sqrt{2}$)** | **Reuse & Fix** | Keep geometric costs, upgrade to `double` / `std::numbers::sqrt2`, add configurable 4/8-dir and corner-cutting policies. |
| **Dijkstra & A\* Implementations** | **Rewrite in `packages/core`** | Too tightly coupled to SFML and nested 2D vectors; clean C++20 implementations on flat 1D grids are shorter, faster, deterministic, and testable. |
| **SFML Rendering & Event Loop** | **Preserve on `main`; Defer Thin Adapter to P2** | Keep `main` untouched; defer optional `apps/native-sfml` adapter consuming `packages/core` to P2 so P0 browser platform ships first. |
| **`arial.ttf`** | **Do Not Reuse in v2** | Replace with open-source OFL fonts in v2. |

---

## 9. Verified Findings vs. Assumptions

- **Verified**: All code lines, defects, SFML 3.0 API usage, missing build/test/license files on `main`, and Ubuntu 24.04 `libsfml-dev` `2.6.1` version.
- **Assumed**: Original v1 development occurred on Windows (inferred from `.gitignore` Visual Studio rules and bundled `arial.ttf`).
