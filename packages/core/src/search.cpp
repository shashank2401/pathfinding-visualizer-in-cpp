#include "pf/search.hpp"
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <queue>
#include <tuple>
namespace pf {
Status validate(const Grid &g, const SearchConfig &c) {
  if (g.width < 5 || g.width > 256 || g.height < 5 || g.height > 256 ||
      g.cells.size() != size_t(g.width * g.height) ||
      g.start >= g.cells.size() || g.goal >= g.cells.size())
    return InvalidGrid;
  if (!g.cells[g.start])
    return StartBlocked;
  if (!g.cells[g.goal])
    return GoalBlocked;
  if (g.stops.size() > 8 ||
      (g.nearest && !g.stops.empty() && c.algorithm >= BiBFS))
    return IncompatibleConfig;
  for (auto i = g.stops.begin(); i != g.stops.end(); ++i) {
    if (*i >= g.cells.size() || !g.cells[*i] || *i == g.goal || *i == g.start ||
        std::find(g.stops.begin(), i, *i) != i)
      return InvalidGrid;
  }
  if (c.algorithm == JPS &&
      (c.movement != 8 || c.corner != Never || !g.stops.empty() ||
       c.beta < c.alpha || c.beta > 2 * c.alpha ||
       (c.heuristic != Octile &&
        (c.heuristic != Euclidean || c.beta < std::numbers::sqrt2 * c.alpha)) ||
       std::any_of(g.cells.begin(), g.cells.end(),
                   [](auto v) { return v > 1; })))
    return IncompatibleConfig;
  if (c.algorithm < BFS || c.algorithm > JPS || c.heuristic < Octile ||
      c.heuristic > Zero || c.tie < None || c.tie > CrossProduct ||
      !(c.weight >= 1 && c.weight <= 5) ||
      (c.movement != 4 && c.movement != 8) || c.corner < 0 ||
      c.corner > Always ||
      !(c.alpha > 0 && c.alpha <= 1e20 && c.beta > 0 && c.beta <= 1e20))
    return IncompatibleConfig;
  return Ok;
}
template <class F>
void neighbors(const Grid &g, const SearchConfig &c, Index u, F visit,
               bool reverse = false) {
  constexpr int dx[] = {0, 1, 0, -1, 1, 1, -1, -1},
                dy[] = {-1, 0, 1, 0, -1, 1, 1, -1};
  int x = u % g.width, y = u / g.width;
  for (int i = 0; i < c.movement; ++i) {
    int a = x + dx[i], b = y + dy[i];
    if (a < 0 || a >= g.width || b < 0 || b >= g.height)
      continue;
    Index v = b * g.width + a;
    if (!g.cells[v])
      continue;
    if (i >= 4 &&
        (!g.cells[y * g.width + a] + !g.cells[b * g.width + x]) > c.corner)
      continue;
    // Backward traversal v <- u charges the original destination u.
    visit(v, (i >= 4 ? c.beta : c.alpha) * g.cells[reverse ? u : v]);
  }
}
OptimalityCheck evaluateOptimality(const Grid &g, const SearchConfig &c) {
  if (validate(g, c) != Ok)
    return {false, IncompatibleConfiguration};
  if (c.algorithm == DFS || c.algorithm == Greedy)
    return {false, AlgorithmNonOptimal};
  if (c.algorithm == BFS || c.algorithm == BiBFS) {
    if ((c.movement == 8 && c.alpha != c.beta) ||
        std::any_of(g.cells.begin(), g.cells.end(),
                    [&](int v) { return v && v != g.cells[g.start]; }))
      return {false, NonUniform};
  }
  if (c.algorithm == AStar || c.algorithm == Weighted) {
    if (c.movement == 8) {
      if ((c.heuristic == Manhattan && c.beta < 2 * c.alpha) ||
          (c.heuristic == Euclidean &&
           c.beta < std::numbers::sqrt2 * c.alpha) ||
          (c.heuristic == Octile && c.beta < c.alpha))
        return {false, InadmissibleHeuristic};
    }
    if (c.algorithm == Weighted && c.weight > 1)
      return {false, WeightedHeuristicInflation};
  }
  return {true, Guaranteed};
}

// Stable teaching steps shared with the playback panel.
static uint16_t lineFor(EventType type, Index parent) {
  if (type == PathNode)
    return 5;
  if (type == Expand)
    return 2;
  if (type == Relax)
    return 4;
  return parent == none ? 1 : 3;
}
// Iterative JPS+ sweep for strict no-corner-cutting. Process each ray
// back-to-front, then let diagonal rays consult the two axial sweeps.
using Rays = std::array<Index, 8>;
static std::vector<Rays> buildRays(const Grid &g) {
  int w = g.width, h = g.height, n = w * h;
  auto free = [&](int x, int y) {
    return x >= 0 && x < w && y >= 0 && y < h && g.cells[y * w + x];
  };
  std::vector<Rays> rays(n);
  for (auto &r : rays)
    r.fill(none);
  constexpr int dx[] = {0, 1, 0, -1, 1, 1, -1, -1},
                dy[] = {-1, 0, 1, 0, -1, 1, 1, -1};
  for (int d = 0; d < 8; ++d) {
    int a = dx[d], b = dy[d], stride = a + b * w;
    for (int k = 0; k < n; k++) {
      int u = stride > 0 ? n - 1 - k : k;
      int x = u % w, y = u / w;
      if (!g.cells[u] || !free(x + a, y + b))
        continue;
      const Index v = u + stride;
      bool jump = v == g.goal;
      if (a && b) {
        if (!free(x + a, y) || !free(x, y + b))
          continue;
        jump |=
            rays[v][a > 0 ? 1 : 3] != none || rays[v][b > 0 ? 2 : 0] != none;
      } else {
        for (int sign : {-1, 1}) {
          int sx = x + sign * b, sy = y + sign * a;
          // A newly opened side passage forces a turn at v.
          jump |= !free(sx, sy) && free(sx + a, sy + b);
        }
      }
      rays[u][d] = jump ? v : rays[v][d];
    }
  }
  return rays;
}

template <bool Record> Result solve(const Grid &g, const SearchConfig &c) {
  Result r;
  r.status = validate(g, c);
  if (r.status != Ok)
    return r;
  r.optimality = evaluateOptimality(g, c);
  auto n = g.cells.size();
  const auto rays = c.algorithm == JPS ? buildRays(g) : std::vector<Rays>{};
  int w = g.width, tx = g.goal % w, ty = g.goal / w, sx = g.start % w,
      sy = g.start / w;
  int minimum = 255;
  for (int v : g.cells)
    if (v)
      minimum = std::min(minimum, v);
  auto distance = [&](Index id, Index target) -> double {
    int tx = target % w, ty = target / w;
    if (c.algorithm <= Dijkstra)
      return 0;
    int dx = std::abs(int(id) % w - tx), dy = std::abs(int(id) / w - ty);
    auto [lo, hi] = std::minmax(dx, dy);
    switch (c.heuristic) {
    case Octile:
      return minimum *
             (c.alpha * (hi - lo) + std::min(c.beta, 2 * c.alpha) * lo);
    case Manhattan:
      return minimum * c.alpha * (hi + lo);
    case Chebyshev:
      return minimum * std::min(c.alpha, c.beta) * hi;
    case Euclidean:
      return minimum * c.alpha * std::sqrt(dx * dx + dy * dy);
    default:
      return 0;
    }
  };
  auto heuristic = [&](Index id) {
    auto value = distance(id, g.goal);
    for (auto target : g.stops)
      value = std::min(value, distance(id, target));
    return value;
  };
  if constexpr (Record) {
    if ((c.algorithm >= AStar && c.algorithm <= Weighted) ||
        c.algorithm == JPS) {
      r.estimates.reserve(n);
      for (Index i = 0; i < n; ++i)
        r.estimates.push_back(g.cells[i] ? float(heuristic(i)) : 0);
    }
  }
  std::vector<double> dist(n, INFINITY);
  std::vector<Index> parent(n, none);
  std::vector<uint8_t> closed(n);
  // Lexicographic ordering. Secondary keys never affect distinct priorities.
  using Entry = std::tuple<double, double, Index, double>;
  std::priority_queue<Entry, std::vector<Entry>, std::greater<>> heap;
  std::vector<Index> linear;
  size_t head = 0;
  auto emit = [&](Index v, EventType type) {
    if constexpr (Record) {
      if (r.events.size() >= std::min(c.maxEvents, 1000000u)) {
        r.truncated = true;
        return;
      }
      int dir = 0;
      if (parent[v] != none)
        dir = 5 + std::clamp(int(parent[v]) % w - int(v) % w, -1, 1) +
              3 * std::clamp(int(parent[v]) / w - int(v) / w, -1, 1);
      r.events.push_back({v, type, uint8_t(dir << 1), lineFor(type, parent[v]),
                          float(dist[v]), float(heuristic(v))});
    }
  };
  Index open = 0;
  auto push = [&](Index v, Index p, double d) {
    bool fresh = std::isinf(dist[v]);
    if (fresh)
      ++r.discovered;
    if (fresh || closed[v])
      r.peak = std::max(r.peak, ++open);
    closed[v] = 0;
    parent[v] = p;
    dist[v] = d;
    if (c.algorithm <= DFS)
      linear.push_back(v);
    else {
      double h = heuristic(v),
             f = c.algorithm == Greedy
                     ? h
                     : d + (c.algorithm == Weighted ? c.weight : 1) * h;
      double tie = 0;
      if (c.algorithm == AStar || c.algorithm == Weighted) {
        if (c.tie == HigherG)
          tie = -d;
        if (c.tie == CrossProduct)
          tie = std::abs((int(v) % w - tx) * (sy - ty) -
                         (int(v) / w - ty) * (sx - tx));
      }
      heap.emplace(f, tie, v, d);
    }
    emit(v, fresh ? Discover : Relax);
  };
  push(g.start, none, 0);
  while (open) {
    Index u;
    if (c.algorithm == BFS)
      u = linear[head++];
    else if (c.algorithm == DFS) {
      u = linear.back();
      linear.pop_back();
    } else {
      auto [priority, tie, v, d] = heap.top();
      heap.pop();
      if (closed[v] || d != dist[v])
        continue;
      u = v;
    }
    if (r.expanded >= c.maxExpansions) {
      r.status = ExpansionLimitExceeded;
      r.optimality = {false, BudgetExceeded};
      break;
    }
    --open;
    closed[u] = 1;
    ++r.expanded;
    emit(u, Expand);
    if (u == g.goal ||
        std::find(g.stops.begin(), g.stops.end(), u) != g.stops.end()) {
      for (Index v = u;; v = parent[v]) {
        if (v == none || r.path.size() >= n) {
          r.status = InternalError;
          r.optimality = {false, IncompatibleConfiguration};
          r.path.clear();
          return r;
        }
        r.path.push_back(v);
        if (v == g.start)
          break;
      }
      std::reverse(r.path.begin(), r.path.end());
      if (c.algorithm == JPS) {
        auto points = std::move(r.path);
        r.path.clear();
        r.path.push_back(g.start);
        for (Index point : points) {
          int u = r.path.back(), target = point;
          const int step = std::clamp(target % w - u % w, -1, 1) +
                           w * std::clamp(target / w - u / w, -1, 1);
          while (u != target) {
            parent[u + step] = u;
            u += step;
            r.path.push_back(u);
          }
        }
      }
      // Recompute on the final chain in case an inadmissible search reopened an
      // ancestor.
      Index prev = g.start;
      for (auto v : r.path) {
        if (v != prev)
          r.cost +=
              (prev % w != v % w && prev / w != v / w ? c.beta : c.alpha) *
              g.cells[v];
        if (c.algorithm == JPS)
          dist[v] = r.cost;
        prev = v;
        emit(v, PathNode);
      }
      break;
    }
    if (c.algorithm == JPS) {
      for (Index v : rays[u]) {
        if (v == none || closed[v])
          continue;
        int dx = int(v) % w - int(u) % w, dy = int(v) / w - int(u) / w;
        int length = std::max(std::abs(dx), std::abs(dy));
        const double step = dx && dy ? c.beta : c.alpha;
        if (dist[u] + step * length >= dist[v])
          continue;
        if constexpr (Record) {
          int stride = (dx + dy * w) / length;
          for (int j = 1; j < length; j++) {
            if (r.events.size() >= std::min(1000000u, c.maxEvents)) {
              r.truncated = true;
              break;
            }
            Index cell = u + j * stride;
            r.events.push_back({cell, JumpRay, 0, 6, float(dist[u] + j * step),
                                float(heuristic(cell))});
          }
        }
        push(v, u, dist[u] + step * length);
      }
      continue;
    }
    neighbors(g, c, u, [&](Index v, double cost) {
      if (closed[v] && c.algorithm != AStar)
        return;
      if ((c.algorithm <= DFS || c.algorithm == Greedy) && !std::isinf(dist[v]))
        return;
      if (dist[u] + cost < dist[v])
        push(v, u, dist[u] + cost);
    });
  }
  return r;
}
// Both searches keep independent parents and distances in each direction.
// The BFS key counts hops. Event g always records actual traversal cost.
template <bool Record>
Result bidirectional(const Grid &g, const SearchConfig &c) {
  Result r;
  r.status = validate(g, c);
  if (r.status != Ok)
    return r;
  r.optimality = evaluateOptimality(g, c);
  const bool bfs = c.algorithm == BiBFS;
  const int w = g.width;
  using Key = std::pair<double, Index>;
  struct Side {
    explicit Side(size_t n)
        : dist(n, INFINITY), cost(n), parent(n, none), closed(n) {}
    std::vector<double> dist, cost;
    std::vector<Index> parent;
    std::vector<uint8_t> closed;
    std::queue<Index> level;
    std::priority_queue<Key, std::vector<Key>, std::greater<>> heap;
    double minimum(bool bfs) {
      if (bfs)
        return level.empty() ? INFINITY : dist[level.front()];
      while (!heap.empty() && closed[heap.top().second])
        heap.pop();
      return heap.empty() ? INFINITY : heap.top().first;
    }
  };
  Side sides[]{Side(g.cells.size()), Side(g.cells.size())};
  Index open = 0, meet = none;
  double best = INFINITY;
  auto emit = [&](int side, Index u, Index parent, EventType type,
                  double cost) {
    if constexpr (Record) {
      if (r.events.size() >= std::min(c.maxEvents, 1000000u)) {
        r.truncated = true;
        return;
      }
      int dir = parent == none ? 0
                               : 5 + (int(parent) % w - int(u) % w) +
                                     3 * (int(parent) / w - int(u) / w);
      int flags = side | (dir << 1);
      if (type == PathNode && u == meet)
        flags |= 128;
      r.events.push_back(
          {u, type, uint8_t(flags), lineFor(type, parent), float(cost), 0});
    }
  };
  auto push = [&](int d, Index v, Index parent, double key, double cost) {
    Side &s = sides[d];
    const auto &other = sides[1 - d];
    bool fresh = std::isinf(s.dist[v]);
    if (fresh) {
      if (std::isinf(other.dist[v]))
        ++r.discovered;
      r.peak = std::max(r.peak, ++open);
    }
    s.dist[v] = key;
    s.cost[v] = cost;
    s.parent[v] = parent;
    if (bfs)
      s.level.push(v);
    else
      s.heap.emplace(key, v);
    emit(d, v, parent, fresh ? Discover : Relax, cost);
    if (key + other.dist[v] < best) {
      best = key + other.dist[v];
      meet = v;
    }
  };
  push(0, g.start, none, 0, 0);
  push(1, g.goal, none, 0, 0);
  for (;;) {
    double a = sides[0].minimum(bfs), b = sides[1].minimum(bfs);
    // Tentative intersections are upper bounds, never a first-touch exit.
    if (a + b >= best)
      break;
    auto left = sides[0].level.size(), right = sides[1].level.size();
    int d = bfs && left != right ? left > right : a > b;
    Side &s = sides[d];
    // Freeze the current level before adding any children.
    size_t batch = bfs ? s.level.size() : 1;
    while (batch--) {
      if (r.expanded >= c.maxExpansions) {
        r.status = ExpansionLimitExceeded;
        r.optimality = {false, BudgetExceeded};
        return r;
      }
      Index u;
      if (bfs) {
        u = s.level.front();
        s.level.pop();
      } else {
        u = s.heap.top().second;
        s.heap.pop();
      }
      --open;
      ++r.expanded;
      s.closed[u] = 1;
      emit(d, u, s.parent[u], Expand, s.cost[u]);
      neighbors(
          g, c, u,
          [&](Index v, double step) {
            const double next = s.dist[u] + (bfs ? 1 : step);
            if (!s.closed[v] && next < s.dist[v])
              push(d, v, u, next, s.cost[u] + step);
          },
          d == 1);
    }
  }
  if (meet == none)
    return r;
  for (Index v = meet; v != none; v = sides[0].parent[v])
    r.path.push_back(v);
  std::reverse(r.path.begin(), r.path.end());
  for (Index v = sides[1].parent[meet]; v != none; v = sides[1].parent[v])
    r.path.push_back(v);
  Index prev = none;
  for (Index v : r.path) {
    if (prev != none)
      r.cost += (prev % w != v % w && prev / w != v / w ? c.beta : c.alpha) *
                g.cells[v];
    emit(0, v, prev, PathNode, r.cost);
    prev = v;
  }
  return r;
}
// Each leg is solved by the same engine. Share budgets across all legs and
// delay route events until the entire chain succeeds.
static Result ordered(const Grid &g, SearchConfig c) {
  Result total;
  total.status = validate(g, c);
  if (total.status != Ok)
    return total;
  total.optimality = evaluateOptimality(g, c);
  Grid leg = g;
  leg.stops.clear();
  std::vector<SearchEvent> finalPath;
  for (size_t k = 0; k <= g.stops.size(); ++k) {
    leg.goal = k < g.stops.size() ? g.stops[k] : g.goal;
    auto r = search(leg, c);
    total.expanded += r.expanded;
    total.discovered += r.discovered;
    total.peak = std::max(total.peak, r.peak);
    total.truncated |= r.truncated;
    total.status = r.status;
    c.maxExpansions -= r.expanded;
    c.maxEvents -= r.events.size();
    size_t inPath = 0;
    for (auto e : r.events) {
      if (e.type != PathNode) {
        total.events.push_back(e);
        continue;
      }
      if (inPath++ == 0 && k)
        continue;
      e.g += float(total.cost);
      finalPath.push_back(e);
    }
    if (r.status != Ok || r.path.empty()) {
      if (r.status != Ok)
        total.optimality = r.optimality;
      total.path.clear();
      total.cost = 0;
      total.legs.clear();
      return total;
    }
    total.legs.push_back(r.cost);
    total.cost += r.cost;
    total.path.insert(total.path.end(), r.path.begin() + (k ? 1 : 0),
                      r.path.end());
    leg.start = leg.goal;
  }
  total.events.insert(total.events.end(), finalPath.begin(), finalPath.end());
  return total;
}
Result search(const Grid &g, const SearchConfig &c) {
  if (!g.nearest && !g.stops.empty())
    return ordered(g, c);
  if (c.algorithm == BiBFS || c.algorithm == BiDijkstra)
    return c.recordEvents ? bidirectional<true>(g, c)
                          : bidirectional<false>(g, c);
  return c.recordEvents ? solve<true>(g, c) : solve<false>(g, c);
}
Timing benchmark(const Grid &g, SearchConfig c) {
  c.recordEvents = false;
  search(g, c);
  double samples[7];
  using Clock = std::chrono::steady_clock;
  for (auto &t : samples) {
    auto start = Clock::now();
    // Amortize low-resolution browser clocks for very short searches.
    int runs = 0;
    do {
      if (search(g, c).status != Ok)
        return {};
      ++runs;
      t = std::chrono::duration<double, std::milli>(Clock::now() - start)
              .count();
    } while (t < .5 && runs < 128);
    t /= runs;
  }
  std::sort(samples, samples + 7);
  return {samples[3], samples[5] - samples[1]};
}
} // namespace pf
