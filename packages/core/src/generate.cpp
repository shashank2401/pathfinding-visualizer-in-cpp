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
  // Endpoints and stops on odd cells must connect to the lattice too.
  auto connect = [&](int v) {
    if (v % w % 2 && v / w % 2)
      a[v - 1] = 1;
    a[v] = 1;
  };
  connect(int(g.start));
  connect(int(g.goal));
  for (Index s : g.stops)
    connect(int(s));
  for (int y = 0; y < h - 1; y++)
    for (int x = 0; x < w - 1; x++)
      if ((x + y) % 2 && rng.next(100) < braid)
        a[y * w + x] = 1;
}
struct Edge {
  int a, b;
};
void tree(Grid &g, SplitMix64 &rng, bool prim) {
  const int w = g.width, h = g.height;
  auto &cells = g.cells;
  std::fill(cells.begin(), cells.end(), 0);
  std::vector<Edge> edges;
  auto add = [&](int v) {
    int x = v % w, y = v / w;
    if (x + 2 < w)
      edges.push_back({v, v + 2});
    if (y + 2 < h)
      edges.push_back({v, v + 2 * w});
    if (prim && x >= 2)
      edges.push_back({v, v - 2});
    if (prim && y >= 2)
      edges.push_back({v, v - 2 * w});
  };
  std::vector<int> parent;
  if (prim) {
    int seed = 2 * rng.next((w + 1) / 2);
    seed += 2 * w * rng.next((h + 1) / 2);
    cells[seed] = 1;
    add(seed);
  } else {
    parent.resize(cells.size(), -1);
    for (int y = 0; y < h; y += 2)
      for (int x = 0; x < w; x += 2)
        add(y * w + x);
  }
  auto root = [&](int v) {
    while (parent[v] >= 0) {
      if (parent[parent[v]] >= 0)
        parent[v] = parent[parent[v]];
      v = parent[v];
    }
    return v;
  };
  while (!edges.empty()) {
    auto &chosen = edges[rng.next(edges.size())];
    auto [a, b] = chosen;
    chosen = edges.back();
    edges.pop_back();
    if (prim) {
      if (cells[b])
        continue;
      add(b);
    } else {
      auto i = root(a), j = root(b);
      if (i == j)
        continue;
      if (parent[i] > parent[j])
        std::swap(i, j);
      parent[i] += parent[j];
      parent[j] = i;
    }
    cells[a] = cells[b] = cells[(a + b) / 2] = 1;
  }
  // Join pins that fall between lattice nodes on even-sized boards.
  auto connect = [&](int v) {
    if (v % w % 2 && v / w % 2)
      cells[v - 1] = 1;
    cells[v] = 1;
  };
  connect(int(g.start));
  connect(int(g.goal));
  for (Index s : g.stops)
    connect(int(s));
}

void caves(Grid &g, SplitMix64 &rng) {
  auto &a = g.cells;
  int n = a.size(), w = g.width, h = g.height;
  for (auto &cell : a)
    cell = rng.next(100) >= 45;
  // B5678/S45678 on walls. Outside the board counts as solid.
  auto next = a;
  for (int round = 0; round < 5; ++round) {
    for (int u = 0; u < n; ++u) {
      int walls = 0;
      for (int dy = -1; dy <= 1; dy++)
        for (int dx = -1; dx <= 1; dx++) {
          if (!dx && !dy)
            continue;
          int x = u % w + dx, y = u / w + dy;
          if (x < 0 || x >= w || y < 0 || y >= h || !a[y * w + x])
            ++walls;
        }
      next[u] = walls < (a[u] ? 5 : 4);
    }
    next.swap(a);
  }
  std::vector<int> largest;
  for (int u = 0; u < n; ++u) {
    if (!a[u])
      continue;
    std::vector<int> room{u};
    a[u] = 0;
    for (size_t i = 0; i < room.size(); ++i) {
      int v = room[i];
      for (int j : {v - w, v + w, v - 1, v + 1}) {
        if (j < 0 || j >= n || !a[j] || std::abs(j % w - v % w) > 1)
          continue;
        a[j] = 0;
        room.push_back(j);
      }
    }
    if (room.size() > largest.size())
      largest.swap(room);
  }
  if (largest.empty())
    largest.push_back(g.start);
  for (int u : largest)
    a[u] = 1;
  auto connect = [&](int v) {
    auto distance = [&](int t) {
      return std::abs(t % w - v % w) + std::abs(t / w - v / w);
    };
    int target =
        *std::min_element(largest.begin(), largest.end(), [&](int i, int j) {
          return distance(i) < distance(j);
        });
    while (!a[v]) {
      a[v] = 1;
      if (v % w != target % w)
        v += v % w < target % w ? 1 : -1;
      else
        v += v < target ? w : -w;
    }
  };
  connect(int(g.start));
  connect(int(g.goal));
  for (Index s : g.stops)
    connect(int(s));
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
  if (g.width < 5 || g.width > 256 || g.height < 5 || g.height > 256 ||
      g.cells.size() != size_t(g.width * g.height) ||
      g.start >= g.cells.size() || g.goal >= g.cells.size() ||
      g.stops.size() > 8 || (c.movement != 4 && c.movement != 8) ||
      c.corner < Never || c.corner > Always || kind < 0 || kind > 6 ||
      density < 0 || density > 60 || braid < 0 || braid > 30)
    return false;
  for (auto i = g.stops.begin(); i != g.stops.end(); ++i) {
    if (*i >= g.cells.size() || *i == g.start || *i == g.goal ||
        std::find(g.stops.begin(), i, *i) != i)
      return false;
  }
  SplitMix64 rng{seed};
  SearchConfig check{};
  check.algorithm = BFS;
  check.movement = c.movement;
  check.corner = c.corner;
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
    case 4:
    case 5:
      tree(g, rng, kind == 4);
      break;
    case 6:
      caves(g, rng);
      break;
    case 3:
      noise(g, rng, ridges);
      break;
    }
    g.cells[g.start] = g.cells[g.goal] = 1;
    for (Index stop : g.stops)
      g.cells[stop] = 1;
    if (!solvable || !search(g, check).path.empty())
      return true;
  }
  // Deterministic fallback for near-impossible densities.
  auto carve = [&](int v, int t) {
    g.cells[v] = 1;
    while (v != t) {
      int step = v % g.width == t % g.width ? g.width : 1;
      if (step == 1 ? v % g.width > t % g.width : v > t)
        step = -step;
      v += step;
      g.cells[v] = 1;
    }
  };
  if (!g.nearest && !g.stops.empty()) {
    int prev = int(g.start);
    for (Index stop : g.stops) {
      carve(prev, int(stop));
      prev = int(stop);
    }
    carve(prev, int(g.goal));
  } else {
    carve(int(g.start), int(g.goal));
  }
  return true;
}
} // namespace pf
