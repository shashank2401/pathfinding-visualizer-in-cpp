#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <queue>
#include <vector>

// Intentionally accepts only raw cells, dimensions and scalar rules.
struct Oracle {
  const uint8_t *cells;
  int w, h, start, goal, dirs, policy;
  double straight, diagonal;
  template <class F> void edges(int id, F f) const {
    int x = id % w, y = id / w;
    for (int b = std::max(0, y - 1); b <= std::min(y + 1, h - 1); ++b)
      for (int a = std::max(0, x - 1); a <= std::min(x + 1, w - 1); ++a) {
        int next = b * w + a;
        if (next == id || !cells[next])
          continue;
        bool diag = x != a && y != b;
        if (diag) {
          bool hor = cells[y * w + a], vert = cells[b * w + x];
          if (dirs == 4 || (policy == 0 && !(hor && vert)) ||
              (policy == 1 && !hor && !vert))
            continue;
        }
        f(next, (diag ? diagonal : straight) * cells[next]);
      }
  }
  double oracleBellmanFord() const {
    std::vector<std::vector<double>> d(h, std::vector<double>(w, INFINITY));
    d[start / w][start % w] = 0;
    for (int k = 1; k < w * h; k++) {
      bool changed = false;
      for (int i = 0; i < w * h; i++)
        if (std::isfinite(d[i / w][i % w]))
          edges(i, [&](int j, double cost) {
            double &v = d[j / w][j % w];
            double via = d[i / w][i % w] + cost;
            if (via < v) {
              v = via;
              changed = true;
            }
          });
      if (!changed)
        break;
    }
    return d[goal / w][goal % w];
  }
  double oracleDijkstra() const {
    std::vector<double> d(w * h, INFINITY);
    using Entry = std::pair<double, int>;
    std::priority_queue<Entry, std::vector<Entry>, std::greater<Entry>> q;
    d[start] = 0;
    q.emplace(0, start);
    while (!q.empty()) {
      auto [dist, i] = q.top();
      q.pop();
      if (dist > d[i])
        continue;
      edges(i, [&](int j, double c) {
        if (dist + c < d[j]) {
          d[j] = dist + c;
          q.emplace(d[j], j);
        }
      });
    }
    return d[goal];
  }
  int oracleUnweightedBfs() const {
    std::vector<int> depth(w * h, -1);
    std::queue<int> q;
    q.push(start);
    depth[start] = 0;
    while (!q.empty()) {
      int u = q.front();
      q.pop();
      edges(u, [&](int v, double) {
        if (depth[v] < 0) {
          depth[v] = depth[u] + 1;
          q.push(v);
        }
      });
    }
    return depth[goal];
  }
  bool validatePathIndependent(const std::vector<uint32_t> &path,
                               double cost) const {
    if (path.empty() || int(path.front()) != start || int(path.back()) != goal)
      return false;
    std::vector<bool> seen(w * h);
    double sum = 0;
    int prev = -1;
    for (auto v : path) {
      if (v >= seen.size() || seen[v] || !cells[v])
        return false;
      seen[v] = true;
      if (prev >= 0) {
        bool ok = false;
        edges(prev, [&](int j, double c) {
          if (j == int(v)) {
            ok = true;
            sum += c;
          }
        });
        if (!ok)
          return false;
      }
      prev = v;
    }
    return std::abs(sum - cost) <= 1e-9;
  }
};
