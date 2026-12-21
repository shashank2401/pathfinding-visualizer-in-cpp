# Algorithm Specification: Pathfinding Visualizer v2

## 1. Shared Mathematical & Grid Model

### 1.1 Grid Graph Definition
A grid $G = (V, E, w)$ has dimensions $W \times H$ (`5 <= W, H <= 256`, $|V| \le 65{,}536$).
- Each cell $v = (x, y)$ maps to flat index $\text{id}(v) = y \cdot W + x$.
- Cell terrain cost $c(v) \in \{0\} \cup [1, 255]$:
  - $c(v) = 0$: impassable wall ($v \notin V_{\text{walkable}}$).
  - $c(v) \ge 1$: traversable cell with terrain multiplier $c(v)$ (default $1$).
- **Minimum positive terrain cost on the active grid**:
  $$c_{\min} = \min_{v \in V_{\text{walkable}}} c(v) \ge 1$$
  (If the entire grid has walls only, `SearchStatus::InvalidGrid` / `StartBlocked` is returned before search.)

### 1.2 Movement Neighborhood, Edge Costs & Corner-Cutting
Let `cardinalCost` $= \alpha > 0$ (default $1.0$) and `diagonalCost` $= \beta > 0$ (default $\sqrt{2}$).

- **4-Directional (`FourDir`)**: Canonical order `N (0,-1)`, `E (1,0)`, `S (0,1)`, `W (-1,0)`.
- **8-Directional (`EightDir`)**: Cardinals above followed by `NE (1,-1)`, `SE (1,1)`, `SW (-1,1)`, `NW (-1,-1)`.
- **Diagonal Legality (`CornerPolicy`)** for move $(x, y) \to (x+dx, y+dy)$ with $|dx|=|dy|=1$:
  - **`Never` (default)**: Valid iff target $(x+dx, y+dy)$, $(x+dx, y)$, AND $(x, y+dy)$ are all walkable.
  - **`AtMostOneObstacle`**: Valid iff target is walkable AND at least one of $(x+dx, y)$ or $(x, y+dy)$ is walkable.
  - **`Always`**: Valid iff target is walkable (matches legacy v1).
- **Edge Cost**:
  $$w(u, v) = \text{step}(u, v) \cdot c(v), \qquad \text{step}(u, v) = \begin{cases} \alpha & \text{cardinal} \\ \beta & \text{diagonal} \end{cases}$$
- **Uniform-Step & Uniform-Terrain Definitions**:
  - **Uniform Terrain**: $c(v) = c_0$ (identical constant, typically `1`) for every walkable cell.
  - **Uniform Step Cost**: `FourDir` (only $\alpha$ exists) OR (`EightDir` with $|\alpha - \beta| \le 10^{-12}$).

### 1.3 Heuristics — Exact Formulas & Admissibility Conditions

Let $\Delta x = |x - x_g|$, $\Delta y = |y - y_g|$, $d_{\max} = \max(\Delta x, \Delta y)$, $d_{\min} = \min(\Delta x, \Delta y)$.

To ensure heuristics behave transparently for both engineering and educational inspection (including intentional inadmissible experiments in Learning Mode), every heuristic uses its **canonical textbook definition scaled by $c_{\min}$ and $\alpha$ (and $\beta$ for Octile)**, paired with an **exact mathematical admissibility verifier** rather than silently distorting formulas:

| Heuristic | Exact Formula $h(\Delta x, \Delta y)$ | Strictly Admissible & Consistent Iff (for $w = 1$) | Notes & Traps |
|---|---|---|---|
| **Zero** | $0$ | **Always** | Reduces A\* to Dijkstra. |
| **Manhattan** | $c_{\min} \cdot \alpha \cdot (\Delta x + \Delta y)$ | `FourDir`, OR (`EightDir` AND $\beta \ge 2\alpha$) | **INADMISSIBLE** on standard 8-dir ($\alpha = 1, \beta = \sqrt{2}$ or $\beta = 1$) because $2\alpha > \beta$! Flagged `InadmissibleHeuristic`. |
| **Octile** | $c_{\min} \cdot \big(\alpha \cdot d_{\max} + (\beta - \alpha) \cdot d_{\min}\big)$ (if $\beta \le 2\alpha$, else $c_{\min} \cdot \alpha \cdot (\Delta x + \Delta y)$) | (`EightDir` AND $\alpha \le \beta \le 2\alpha$), OR (`FourDir` AND $\alpha \le \beta \le 2\alpha$ — looser than Manhattan) | **Exact** grid-tight heuristic for 8-dir geometric $(1, \sqrt{2})$! If user sets custom $\beta < \alpha$ on 8-dir, $\alpha d_{\max} + (\beta - \alpha) d_{\min}$ can **overestimate** a zig-zag diagonal path (e.g., $\Delta x = 2, \Delta y = 0$ via 2 diagonals costs $2\beta < 2\alpha$!) → **INADMISSIBLE** when $\beta < \alpha$! |
| **Euclidean** | $c_{\min} \cdot \alpha \cdot \sqrt{\Delta x^2 + \Delta y^2}$ | `FourDir`, OR (`EightDir` AND $\beta \ge \sqrt{2}\alpha$) | **INADMISSIBLE** on uniform 8-dir ($\alpha = 1, \beta = 1$, where $\sqrt{2} > 1$) or custom $\beta < \sqrt{2}\alpha$! |
| **Chebyshev** | $c_{\min} \cdot \min(\alpha, \beta) \cdot d_{\max}$ | `FourDir`, OR (`EightDir` AND $\beta \ge \alpha$) | Admissible on standard 8-dir $(1, \sqrt{2})$ (preserves v1 comparison against Octile); if $\beta < \alpha$ with $\Delta x=2, \Delta y=0$, $2\beta$ is reachable by 2 diagonals so $\min(\alpha, \beta)\cdot d_{\max} = 2\beta$ remains admissible! |

> [!WARNING]
> **Critical Custom-Cost Admissibility Check ($\beta < \alpha$)**: When a user enters custom movement costs where diagonal steps are *cheaper* than cardinal steps ($\beta < \alpha$), moving `(0,0) → (1,1) → (2,0)` takes 2 diagonals costing $2\beta < 2\alpha$! Therefore, on `EightDir` with $\beta < \alpha$:
> - `Manhattan`, `Octile`, and `Euclidean` (scaled by $\alpha$) are **ALL INADMISSIBLE**!
> - Only `Zero` and `Chebyshev` (scaled by $\min(\alpha, \beta)$) remain provably admissible!
> Our C++ admissibility verifier explicitly encodes these exact inequalities so the platform can **never** claim `Guaranteed Optimal` when a custom cost breaks admissibility.

- **Multi-Goal Heuristic (P1)**: With goal set $\mathcal{G} = \{g_1, \dots, g_k\}$, define $h(n) = \min_{g \in \mathcal{G}} h(n, g)$. The point-wise minimum of admissible/consistent heuristics remains admissible and consistent.

### 1.4 Authoritative Optimality Verification (Single Source of Truth)

To eliminate any possibility of misleading UI badges or false optimality claims, `packages/core` exposes one authoritative function used by **both** the engine (`SearchMetrics`) and the UI:

```cpp
enum class OptimalityReason : uint8_t {
    Guaranteed                 = 0, // Mathematically proven optimal for this exact config
    AlgorithmNonOptimal        = 1, // DFS, Greedy Best-First
    WeightedHeuristicInflation = 2, // Weighted A* with heuristicWeight > 1.0 (bounded <= w * C*)
    UnweightedAlgorithmOnWeightedOrNonUniformGrid = 3, // BFS / Bi-BFS when terrain varies or 8-dir alpha != beta
    InadmissibleHeuristic      = 4, // Selected heuristic can overestimate h* for (movement, alpha, beta)
    BudgetExceeded             = 5, // IDA* or search hit maxExpansions before completion
    IncompatibleConfiguration  = 6  // Blocked before execution (e.g., JPS on weighted/4-dir)
};

OptimalityCheck evaluateOptimality(const Grid& grid, const SearchConfig& cfg);
```

**Exact Rules for `guaranteedOptimal == true` (ALL must hold):**
1. Algorithm is an exact optimal algorithm (`Dijkstra`, `AStar`, `WeightedAStar` with `w == 1.0`, `BidirectionalDijkstra`, `JPS` on valid uniform 8-dir, `IDAStar` within budget, `DStarLite`, OR `BFS`/`BidirectionalBFS` **only when** grid has uniform terrain AND uniform step cost).
2. If heuristic-guided (`AStar`, `WeightedAStar`, `IDAStar`, `DStarLite`), `isHeuristicAdmissible(cfg.heuristic, cfg.movement, cfg.cardinalCost, cfg.diagonalCost)` is `true` AND `cfg.heuristicWeight == 1.0`.
3. `status == SearchStatus::Ok` (did not abort due to expansion/memory limit).

### 1.5 Floating-Point Determinism & Strict Secondary Tie-Breaking
- All internal `g`, `h`, `f` arithmetic uses IEEE 754 **`double`** compiled with `-ffp-contract=off` (prevents x86_64 FMA vs. Wasm32 divergence).
- **Critical Optimality Rule for Tie-Breakers**: **NO tie-breaker is allowed to add a perturbation to `f`!** Every tie-breaker (`None`, `HigherG`, `CrossProduct`) acts **strictly as a secondary comparator on exact `f`-ties** (within relative tolerance $|f_a - f_b| \le 10^{-12} \cdot \max(1.0, |f_a|, |f_b|)$), followed by `cellIndex` as a final deterministic total order. This guarantees that changing tie-breaking mode can **never** violate A\* optimality!

---

## 2. Algorithm Compatibility Matrix

| Algorithm | Priority | Weighted Terrain | 4-Dir | 8-Dir Geometric ($1, \sqrt{2}$) | Corner Policy | Heuristic | Multi-Goal (P1) |
|---|---|---|---|---|---|---|---|
| **BFS** | P0 | Runs; `Not Optimal` badge | **Optimal** (uniform) | Runs; `Not Optimal` (min-hop only) | All | None | Yes |
| **DFS** | P0 | Runs; `Not Optimal` | Non-opt | Non-opt | All | None | Yes |
| **Dijkstra** | P0 | **Optimal** | **Optimal** | **Optimal** | All | None ($h=0$) | Yes |
| **A\*** | P0 | **Optimal** iff $h$ admissible | **Optimal** iff $h$ admissible | **Optimal** iff $h$ admissible | All | Selectable (verified!) | Yes |
| **Greedy Best-First** | P0 | Runs; `Not Optimal` | Non-opt | Non-opt | All | Selectable | Yes |
| **Weighted A\*** | P0 | Bounded ($\le w C^*$ iff $h$ admissible) | Bounded | Bounded | All | Selectable ($w \in [1, 5]$) | Yes |
| **Bidirectional BFS** | P1 | Runs; `Not Optimal` | **Optimal** (uniform) | Runs; `Not Optimal` (min-hop only) | All | None | Single goal |
| **Bidirectional Dijkstra** | P1 | **Optimal** | **Optimal** | **Optimal** | All | None | Single goal |
| **Jump Point Search (JPS)** | P1 | **Blocked** (`IncompatibleConfig`) | **Blocked** (`IncompatibleConfig`) | **Optimal** (uniform terrain + $\alpha \le \beta \le 2\alpha$, default $1, \sqrt{2}$) | `Never` only (enforced) | Octile / Euclidean (admissible) | Single goal |
| **IDA\*** | P2 | Optimal (budget-capped) | Optimal (capped) | Optimal (capped) | All | Admissible only | Single goal |
| **D\* Lite** | P2 | **Optimal** (dynamic replan) | **Optimal** | **Optimal** | All | Admissible only | Single goal |

---

## 3. Detailed Per-Algorithm Contracts

### 3.1 Breadth-First Search (BFS) — P0
- **Appropriate Configurations**: Unweighted uniform-step grids.
- **Guarantees**: Complete on finite grids; **Optimal (minimum cost)** ONLY when terrain is uniform AND step cost is uniform (`FourDir`, or `EightDir` with $\alpha = \beta$). Otherwise returns a minimum-hop path and sets `guaranteedOptimal = false` (`UnweightedAlgorithmOnWeightedOrNonUniformGrid`), reporting its **true** weighted/geometric path cost for honest comparison.
- **Complexity**: Time $O(|V| + |E|) = O(W \cdot H)$, Space $O(|V|)$.
- **Implementation**: Flat ring-buffer queue `std::vector<uint32_t>`, `visited` marked on discovery. Verified against independent BFS hop-count oracle in `tests/cpp/reference_oracle.hpp`.

### 3.2 Depth-First Search (DFS) — P0
- **Appropriate Configurations**: Uninformed traversal contrast baseline.
- **Guarantees**: Complete on finite grids (with `visited`); **Non-optimal** (`AlgorithmNonOptimal`).
- **Complexity**: Time $O(|V| + |E|)$, Space $O(|V|)$.
- **Implementation**: **Iterative** explicit stack (`std::vector<uint32_t>`) — never recursion (eliminates stack overflow on `256×256` corridors).

### 3.3 Dijkstra's Algorithm — P0
- **Appropriate Configurations**: All non-negative weighted and unweighted 4-dir / 8-dir grids.
- **Guarantees**: Complete and **Optimal** on all graphs with $w(u, v) \ge 0$.
- **Complexity**: Time $O((|V| + |E|) \log |V|)$, Space $O(|V|)$.
- **Implementation**: Binary min-heap (`std::vector`-backed), flat `dist[]` (`double`), `closed[]` (`uint8_t`), `parent[]` (`uint32_t`). Verified directly against the **independent** Bellman-Ford / independent Dijkstra test oracle (no shared code with `pf::Grid`!).

### 3.4 A\* Search — P0
- **Appropriate Configurations**: All non-negative weighted and unweighted 4-dir / 8-dir grids.
- **Guarantees**: Complete. **Optimal** iff `isHeuristicAdmissible(...) == true` (`guaranteedOptimal = true`). When a user selects an inadmissible heuristic (e.g., Manhattan on standard 8-dir, or Euclidean with $\beta < \sqrt{2}\alpha$), A\* still runs for educational comparison, explicitly sets `guaranteedOptimal = false` (`InadmissibleHeuristic`), and handles potential node re-opening cleanly (capped by `maxExpansions`).
- **Complexity**: Worst-case Time $O((|V| + |E|) \log |V|)$, Space $O(|V|)$.
- **Implementation**: Exact `double` arithmetic, strict secondary tie-breaking on exact $f$-ties only.

### 3.5 Greedy Best-First Search (GBFS) — P0
- **Appropriate Configurations**: Fast non-optimal heuristic search; concave obstacle trap demos.
- **Guarantees**: Complete on finite grids; **Non-optimal** (`AlgorithmNonOptimal`).
- **Complexity**: Time $O((|V| + |E|) \log |V|)$, Space $O(|V|)$.
- **Implementation**: Priority key $f(n) = h(n)$ with `cellIndex` tie-break; reports true weighted/geometric path cost along returned path.

### 3.6 Weighted A\* — P0
- **Appropriate Configurations**: Any configuration valid for A\*, with $w \in [1.0, 5.0]$.
- **Guarantees**: Complete. When $h$ is admissible and consistent and $w > 1.0$, sets `guaranteedOptimal = false` (`WeightedHeuristicInflation`) with mathematical bound $C \le w \cdot C^*$. When $w == 1.0$ and $h$ is admissible, reduces to optimal A\*.
- **Complexity**: Time $O((|V| + |E|) \log |V|)$, Space $O(|V|)$.
- **Implementation**: $f(n) = g(n) + w \cdot h(n)$, no closed-node re-opening (preserves $w \cdot C^*$ bound for consistent $h$).

### 3.7 Bidirectional BFS — P1
- **Appropriate Configurations**: Single-goal unweighted uniform-step grids.
- **Guarantees**: Complete; **Optimal** ONLY on uniform terrain + uniform step cost (otherwise `UnweightedAlgorithmOnWeightedOrNonUniformGrid`).
- **Complexity**: Typical $O(b^{d/2})$, worst-case $O(|V| + |E|)$; Space $O(|V|)$.
- **Implementation**: Strict **level-by-level** expansion of the smaller frontier queue (tracking best meeting length across the entire active level to prevent premature non-optimal stop).

### 3.8 Bidirectional Dijkstra — P1
- **Appropriate Configurations**: Single-goal weighted or unweighted 4-dir / 8-dir grids.
- **Guarantees**: Complete and **Optimal** on all non-negative edge weights.
- **Complexity**: Time $O((|V| + |E|) \log |V|)$, Space $O(|V|)$.
- **Critical Correctness Contract**:
  1. **Reversed Backward Edge Cost**: Because $w(u, v) = \text{step}(u, v) \cdot c(v)$ is asymmetric when $c(u) \ne c(v)$, expanding predecessor $u$ backward from $v$ MUST charge $w(u, v) = \text{step}(u, v) \cdot c(v)$ (NOT $c(u)$!).
  2. **Exact Termination**: Maintain $\mu = \min_x (d_F[x] + d_B[x])$. Terminate ONLY when $\min(pq_F) + \min(pq_B) \ge \mu$ (never on first touch).

### 3.9 Jump Point Search (JPS) — P1
- **Appropriate Configurations**: **Strictly uniform terrain ($c(v) = 1$ for all walkable cells), `EightDir`, `CornerPolicy::Never`, single goal, and $\alpha \le \beta \le 2\alpha$** (default $1, \sqrt{2}$). All other settings are rejected by `validate()` with `IncompatibleConfiguration`.
- **Guarantees**: Complete and **Optimal** on all valid configurations.
- **Complexity**: Worst-case $O(|V| \log |V|)$; substantially fewer heap operations on open/room grids.
- **Implementation**: Iterative `jump()` (no deep recursion), emits `JumpRay` events, expands jump-point parent chain back to cell-by-cell grid path for exact validation and rendering.

### 3.10 IDA\* (Iterative Deepening A\*) — P2
- **Appropriate Configurations**: Small-to-medium grids illustrating $O(d)$ memory vs. re-expansion cost.
- **Guarantees**: Optimal with admissible $h$ **only if completed within `maxExpansions`** (if cap hit, returns `SearchStatus::ExpansionLimitExceeded` with `guaranteedOptimal = false`).
- **Complexity**: Space $O(d)$, Time exponential $O(b^d)$ on cyclic grids without transposition tables.

### 3.11 D\* Lite (Dynamic Replanning) — P2
- **Appropriate Configurations**: Single-goal weighted/unweighted 4/8-dir grids inside interactive **Dynamic Replanning Mode**.
- **Guarantees**: Complete and **Optimal** after any sequence of dynamic obstacle/cost edits; verified against independent oracle at every agent step.

---

## 4. Path Reconstruction & Validation Invariants
Every returned path satisfies:
1. `path.front() == start`, `path.back() ∈ goals` (`start == goal` → `path = [start]`, `pathCost = 0`, `pathLength = 0`).
2. Every vertex is in bounds and walkable (`c(v) > 0`), with no duplicate vertices in single-leg paths.
3. Every consecutive step `(path[i], path[i+1])` satisfies `MovementMode` and `CornerPolicy`.
4. Exact `double` edge-cost sum matches `metrics.pathCost` within $10^{-9}$.
5. Hard cycle guard (`steps <= W * H`) and `kInvalidIndex` parent check prevent infinite loops.
