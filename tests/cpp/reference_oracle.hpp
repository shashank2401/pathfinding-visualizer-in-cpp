#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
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
};
