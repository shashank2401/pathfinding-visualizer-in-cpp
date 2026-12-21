#include "pf/search.hpp"
#include <algorithm>
#include <cmath>
namespace pf {
namespace {
struct SplitMix64 {
  uint64_t state;
  int next(int limit) {
    uint64_t z = (state += 0x9e3779b97f4a7c15ULL);
    z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
    z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
    return (z ^ (z >> 31)) % limit;
  }
};
// Carve a spanning tree over the even lattice, without recursion.
void maze(Grid &g, SplitMix64 &rng, int braid) {
  auto &a = g.cells;
  int w = g.width, h = g.height;
  std::fill(a.begin(), a.end(), 0);
  std::vector<int> stack{0};
  a[0] = 1;
  while (!stack.empty()) {
    int u = stack.back(), x = u % w, y = u / w, k = 0, opts[4];
    if (x >= 2 && !a[u - 2])
      opts[k++] = u - 2;
    if (x + 2 < w && !a[u + 2])
      opts[k++] = u + 2;
    if (y >= 2 && !a[u - 2 * w])
      opts[k++] = u - 2 * w;
    if (y + 2 < h && !a[u + 2 * w])
      opts[k++] = u + 2 * w;
    if (!k) {
      stack.pop_back();
      continue;
    }
    int v = opts[rng.next(k)];
    a[v] = a[(u + v) / 2] = 1;
    stack.push_back(v);
  }
  // Endpoints on the last row/column must connect to the lattice too.
  for (int v : {int(g.start), int(g.goal)}) {
    if (v % w % 2 && v / w % 2)
      a[v - 1] = 1;
    a[v] = 1;
  }
  for (int y = 0; y < h - 1; y++)
    for (int x = 0; x < w - 1; x++)
      if ((x + y) % 2 && rng.next(100) < braid)
        a[y * w + x] = 1;
}
void divide(Grid &g, SplitMix64 &rng, int x, int y, int right, int bottom) {
  int w = right - x, h = bottom - y;
  if (w < 2 || h < 2)
    return;
  if (w > h || (w == h && rng.next(2))) {
    int wall = x + 1 + 2 * rng.next(w / 2), pass = y + 2 * rng.next(h / 2 + 1);
    for (int i = y; i <= bottom; i++)
      if (i != pass)
        g.cells[i * g.width + wall] = 0;
    divide(g, rng, x, y, wall - 1, bottom);
    divide(g, rng, wall + 1, y, right, bottom);
  } else {
    int wall = y + 1 + 2 * rng.next(h / 2), pass = x + 2 * rng.next(w / 2 + 1);
    for (int i = x; i <= right; i++)
      if (i != pass)
        g.cells[wall * g.width + i] = 0;
    divide(g, rng, x, y, right, wall - 1);
    divide(g, rng, x, wall + 1, right, bottom);
  }
}
void noise(Grid &g, SplitMix64 &rng, bool ridges) {
  std::vector<double> heights(g.cells.size());
  for (int size : {16, 8, 4, 2}) {
    int stride = g.width / size + 2;
    std::vector<double> lattice(stride * (g.height / size + 2));
    for (auto &h : lattice)
      h = rng.next(10001) * .0001;
    auto smooth = [&](int v) {
      double t = double(v % size) / size;
      return t * t * (3 - 2 * t);
    };
    for (int y = 0; y < g.height; y++)
      for (int x = 0; x < g.width; x++) {
        int i = y / size * stride + x / size;
        auto row = [&](int j) {
          return lattice[j] + smooth(x) * (lattice[j + 1] - lattice[j]);
        };
        heights[y * g.width + x] +=
            size * (row(i) + smooth(y) * (row(i + stride) - row(i)));
      }
  }
  for (size_t i = 0; i < heights.size(); i++)
    g.cells[i] =
        ridges && heights[i] > 20 ? 0 : std::clamp(int(heights[i] - 4), 1, 20);
}
} // namespace
bool generate(Grid &g, const SearchConfig &c, int kind, uint64_t seed,
              int density, int braid, bool ridges, bool solvable) {
  if (validate(g, c) != Ok || kind < 0 || kind > 3 || density < 0 ||
      density > 60 || braid < 0 || braid > 30)
    return false;
  SplitMix64 rng{seed};
  auto check = c;
  check.algorithm = BFS;
  check.recordEvents = false;
  for (int attempt = 0; attempt < 16; attempt++) {
    std::fill(g.cells.begin(), g.cells.end(), 1);
    switch (kind) {
    case 0:
      for (auto &v : g.cells)
        v = rng.next(100) >= density;
      break;
    case 1:
      maze(g, rng, braid);
      break;
    case 2:
      divide(g, rng, 0, 0, g.width - 1, g.height - 1);
      break;
    case 3:
      noise(g, rng, ridges);
      break;
    }
    g.cells[g.start] = g.cells[g.goal] = 1;
    if (!solvable || !search(g, check).path.empty())
      return true;
  }
  // Deterministic fallback for near-impossible densities.
  int v = g.start, t = g.goal;
  while (v != t) {
    int step = v % g.width == t % g.width ? g.width : 1;
    if (step == 1 ? v % g.width > t % g.width : v > t)
      step = -step;
    v += step;
    g.cells[v] = 1;
  }
  return true;
}
} // namespace pf
