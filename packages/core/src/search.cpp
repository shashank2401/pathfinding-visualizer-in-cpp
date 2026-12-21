#include "pf/search.hpp"
#include <algorithm>
#include <cmath>
#include <queue>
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
  if (c.algorithm != Dijkstra || (c.movement != 4 && c.movement != 8) ||
      c.corner < 0 || c.corner > Always ||
      !(c.alpha > 0 && c.alpha <= 1e20 && c.beta > 0 && c.beta <= 1e20))
    return IncompatibleConfig;
  return Ok;
}
template <class F>
void neighbors(const Grid &g, const SearchConfig &c, Index u, F visit) {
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
    visit(v, (i >= 4 ? c.beta : c.alpha) * g.cells[v]);
  }
}
Result search(const Grid &g, const SearchConfig &c) {
  Result r;
  r.status = validate(g, c);
  if (r.status != Ok)
    return r;
  auto n = g.cells.size();
  std::vector<double> dist(n, INFINITY);
  std::vector<Index> parent(n, none);
  using Entry = std::pair<double, Index>;
  std::priority_queue<Entry, std::vector<Entry>, std::greater<>> heap;
  auto emit = [&](Index v, EventType type) {
    if (!c.recordEvents)
      return;
    if (r.events.size() >= c.maxEvents) {
      r.truncated = true;
      return;
    }
    r.events.push_back({v, type, 0, 0, float(dist[v]), 0});
  };
  Index open = 0;
  auto push = [&](Index v, Index p, double d) {
    bool fresh = std::isinf(dist[v]);
    if (fresh) {
      ++r.discovered;
      r.peak = std::max(r.peak, ++open);
    }
    parent[v] = p;
    dist[v] = d;
    heap.emplace(d, v);
    emit(v, fresh ? Discover : Relax);
  };
  push(g.start, none, 0);
  while (!heap.empty()) {
    auto [d, u] = heap.top();
    heap.pop();
    if (d != dist[u])
      continue;
    --open;
    ++r.expanded;
    emit(u, Expand);
    if (u == g.goal) {
      r.cost = d;
      for (Index v = u;; v = parent[v]) {
        if (v == none || r.path.size() >= n) {
          r.status = InternalError;
          r.path.clear();
          return r;
        }
        r.path.push_back(v);
        if (v == g.start)
          break;
      }
      std::reverse(r.path.begin(), r.path.end());
      for (auto v : r.path)
        emit(v, PathNode);
      break;
    }
    neighbors(g, c, u, [&](Index v, double cost) {
      if (d + cost < dist[v])
        push(v, u, d + cost);
    });
  }
  return r;
}
} // namespace pf
