#include "pf/search.hpp"
#include "reference_oracle.hpp"
#include <catch2/catch_test_macros.hpp>
using namespace pf;
TEST_CASE("geometric Dijkstra vs independent Bellman-Ford") {
  Grid g{10, 10, 0, 99, std::vector<uint8_t>(100, 1)};
  g.cells[11] = 0;
  g.cells[12] = 9;
  for (int p = 0; p < 3; p++) {
    SearchConfig c;
    c.corner = p;
    Oracle o{g.cells.data(), 10, 10, 0, 99, 8, p, 1, std::sqrt(2.)};
    auto r = search(g, c);
    REQUIRE(std::abs(r.cost - o.oracleBellmanFord()) < 1e-9);
    REQUIRE(r.path.front() == 0);
    REQUIRE(r.path.back() == 99);
  }
}
#include <cstring>
#include <random>
TEST_CASE("differential verification on 300 small and 700 medium grids") {
  std::mt19937 rng(2401);
  for (int i = 0; i < 1000; i++) {
    int w = i < 300 ? 5 + rng() % 11 : 16 + rng() % 49;
    int h = i < 300 ? 5 + rng() % 11 : 16 + rng() % 49;
    Grid g{w, h, Index(rng() % (w * h)), Index(rng() % (w * h)),
           std::vector<uint8_t>(w * h, 1)};
    SearchConfig c;
    c.corner = rng() % 3;
    c.movement = rng() % 2 ? 4 : 8;
    double costs[] = {1, std::sqrt(2.), 2, .45, 1.4, 3};
    c.alpha = i % 7 ? 1 : 1.3;
    c.beta = costs[rng() % 6];
    if (i % 3 == 0)
      REQUIRE(generate(g, c, i % 4, rng(), 25, 10, true, false));
    else
      for (auto &v : g.cells)
        v = rng() % 5 ? i % 2 ? 1 : 1 + rng() % 20 : 0;
    g.cells[g.start] = g.cells[g.goal] = 1;
    Oracle o{g.cells.data(), w,        h,       int(g.start), int(g.goal),
             c.movement,     c.corner, c.alpha, c.beta};
    auto best = o.oracleDijkstra();
    auto hops = o.oracleUnweightedBfs();
    if (i < 300) {
      auto bf = o.oracleBellmanFord();
      REQUIRE((bf == best || std::abs(bf - best) < 1e-9));
    }
    CAPTURE(i, w, h, best);
    for (int a :
         {Dijkstra, BFS, DFS, AStar, Greedy, Weighted, BiBFS, BiDijkstra}) {
      c.algorithm = a;
      c.heuristic = rng() % 5;
      c.weight = a == Weighted ? 2.5 : 1;
      for (int tie = 0; tie < (a == AStar ? 3 : 1); tie++) {
        c.tie = tie;
        auto r = search(g, c);
        REQUIRE(r.status == Ok);
        REQUIRE(r.path.empty() == std::isinf(best));
        REQUIRE(std::all_of(r.events.begin(), r.events.end(), [&](auto e) {
          return e.cell < g.cells.size() && e.type <= PathNode && e.line >= 1 &&
                 e.line <= 5 && std::isfinite(e.g) && std::isfinite(e.h);
        }));
        if (a == BFS || a == BiBFS)
          REQUIRE(int(r.path.size()) - 1 == hops);
        if (!r.path.empty()) {
          REQUIRE(o.validatePathIndependent(r.path, r.cost));
          REQUIRE(r.cost >= best - 1e-9);
          if (a == Dijkstra || r.optimality.guaranteedOptimal)
            REQUIRE(std::abs(best - r.cost) <= 1e-9);
          if (r.optimality.reason == WeightedHeuristicInflation)
            REQUIRE(r.cost <= c.weight * best + 1e-9);
        }
        auto copy = c;
        copy.recordEvents = false;
        auto b = search(g, copy);
        REQUIRE((b.events.empty() && b.estimates.empty() && b.path == r.path &&
                 b.cost == r.cost && b.expanded == r.expanded &&
                 b.discovered == r.discovered && b.peak == r.peak));
        if (i < 50) {
          auto again = search(g, c);
          REQUIRE(again.events.size() == r.events.size());
          REQUIRE(std::memcmp(again.events.data(), r.events.data(),
                              r.events.size() * 16) == 0);
        }
      }
    }
  }
}
TEST_CASE("optimality truth table") {
  for (int a = 0; a <= BiDijkstra; a++)
    for (int h = 0; h <= Zero; h++)
      for (int d : {4, 8})
        for (double alpha : {1., 2.})
          for (double ratio : {0.5, 1., 1.4, std::numbers::sqrt2, 2., 3.})
            for (double weight : {1., 1.1, 5.})
              for (int terrain : {1, 2}) {
                Grid g{5, 5, 0, 24, std::vector<uint8_t>(25, 1)};
                g.cells[4] = terrain;
                SearchConfig c{a,     h, d, Never, None, alpha, alpha * ratio,
                               weight};
                double threshold[] = {1, std::numbers::sqrt2, 2, 0, 0};
                bool admissible = d == 4 || ratio >= threshold[h];
                bool yes = a == Dijkstra || a == BiDijkstra ||
                           ((a == BFS || a == BiBFS) && terrain == 1 &&
                            (d == 4 || ratio == 1)) ||
                           ((a == AStar || (a == Weighted && weight == 1)) &&
                            admissible);
                auto check = evaluateOptimality(g, c);
                REQUIRE(check.guaranteedOptimal == yes);
                REQUIRE((check.reason == Guaranteed) == yes);
              }
}
TEST_CASE("boundaries, pins, walls, and budgets") {
  Grid g{5, 5, 0, 0, std::vector<uint8_t>(25, 1)};
  SearchConfig c;
  REQUIRE(search(g, c).path == std::vector<Index>{0});
  g.goal = 25;
  REQUIRE(search(g, c).status == InvalidGrid);
  g.goal = 24;
  g.cells[0] = 0;
  REQUIRE(search(g, c).status == StartBlocked);
  g.cells[0] = 1;
  g.cells[24] = 0;
  REQUIRE(search(g, c).status == GoalBlocked);
  g.cells[24] = 1;
  g.cells[1] = g.cells[5] = 0;
  for (int a : {BFS, AStar, Dijkstra, BiBFS, BiDijkstra}) {
    c.algorithm = a;
    for (int p = 0; p <= 2; p++) {
      c.corner = p;
      REQUIRE(search(g, c).path.empty() == (p < 2));
    }
  }
  c.maxEvents = 1;
  auto r = search(g, c);
  REQUIRE((r.truncated && r.events.size() == 1 && !r.path.empty()));
  c.maxExpansions = 1;
  REQUIRE(search(g, c).optimality.reason == BudgetExceeded);
}
TEST_CASE("large traversal and secondary ties") {
  Grid g{256, 256, 0, 65535, std::vector<uint8_t>(65536, 1)};
  SearchConfig c;
  c.algorithm = DFS;
  c.movement = 4;
  REQUIRE(!search(g, c).path.empty());
  for (int y = 1; y < 255; y += 2)
    for (int x = 0; x < 256; x++)
      g.cells[y * 256 + x] = x == (y % 4 == 1 ? 255 : 0);
  REQUIRE(search(g, c).path.size() > 32000);
  g = {50, 50, 0, 2499, std::vector<uint8_t>(2500, 1)};
  c.algorithm = AStar;
  c.heuristic = Manhattan;
  c.tie = None;
  auto flat = search(g, c);
  c.tie = HigherG;
  auto guided = search(g, c);
  REQUIRE(guided.cost == flat.cost);
  REQUIRE(guided.expanded * 10 < flat.expanded);
}

TEST_CASE(
    "two-ended searches handle asymmetric weights, empty paths and budgets") {
  std::mt19937 rng(7831);
  for (int i = 0; i < 1000; ++i) {
    Grid g{13, 11, 0, 142, std::vector<uint8_t>(143)};
    for (auto &v : g.cells)
      v = rng() % 6 ? 1 + rng() % 99 : 0;
    g.cells[0] = 2;
    g.cells[142] = 98;
    SearchConfig c;
    c.movement = i % 2 ? 4 : 8;
    c.corner = i % 3;
    c.alpha = 1.3;
    c.beta = i % 5 ? std::sqrt(2.) : 0.6;
    Oracle o{g.cells.data(), 13,       11,      0,     142,
             c.movement,     c.corner, c.alpha, c.beta};
    auto best = o.oracleDijkstra();
    for (int a : {BiBFS, BiDijkstra}) {
      c.algorithm = a;
      auto r = search(g, c);
      REQUIRE(r.status == Ok);
      REQUIRE(r.path.empty() == std::isinf(best));
      REQUIRE(r.discovered <= g.cells.size());
      REQUIRE(std::count_if(r.events.begin(), r.events.end(), [](auto e) {
                return e.flags & 128;
              }) == int(!r.path.empty()));
      if (r.path.empty())
        continue;
      REQUIRE(o.validatePathIndependent(r.path, r.cost));
      if (a == BiBFS)
        REQUIRE(int(r.path.size()) - 1 == o.oracleUnweightedBfs());
      else
        REQUIRE(std::abs(r.cost - best) < 1e-9);
    }
  }
  for (int a : {BiBFS, BiDijkstra}) {
    SearchConfig c;
    c.algorithm = a;
    Grid g{7, 7, 0, 0, std::vector<uint8_t>(49, 1)};
    REQUIRE(search(g, c).path == std::vector<Index>{0});
    g.goal = 48;
    c.maxExpansions = 1;
    REQUIRE(search(g, c).status == ExpansionLimitExceeded);
  }
}

TEST_CASE("Prim, Kruskal and caves produce connected, deterministic terrain") {
  for (int kind : {4, 5, 6}) {
    for (int seed = 0; seed < 45; ++seed) {
      int w = seed == 44 ? 256 : 5 + seed,
          h = seed == 44 ? 256 : 5 + (seed * 7) % 53;
      Grid g{w, h, Index(w + 1), Index(w * h - 1),
             std::vector<uint8_t>(w * h, 1)};
      SearchConfig c;
      c.movement = 4;
      auto duplicate = g;
      REQUIRE(generate(g, c, kind, seed, 25, 0, false, false));
      REQUIRE(generate(duplicate, c, kind, seed, 25, 0, false, false));
      REQUIRE(g.cells == duplicate.cells);
      Oracle o{g.cells.data(), w, h, int(g.start), int(g.goal), 4, 0, 1, 1};
      REQUIRE(o.oracleUnweightedBfs() >= 0);
      std::vector<Index> todo{g.start};
      auto left = g.cells;
      left[g.start] = 0;
      for (size_t i = 0; i < todo.size(); ++i) {
        int u = todo[i];
        for (int j : {u - w, u + w, u - 1, u + 1})
          if (j >= 0 && j < w * h && std::abs(j % w - u % w) <= 1 && left[j]) {
            left[j] = 0;
            todo.push_back(j);
          }
      }
      REQUIRE(std::count(left.begin(), left.end(), 1) == 0);
    }
  }
}

TEST_CASE("teaching line IDs and heatmap agree with the search trace") {
  Grid g{10, 10, 0, 99, std::vector<uint8_t>(100, 2)};
  for (int h = 0; h <= Zero; ++h) {
    SearchConfig c;
    c.algorithm = AStar;
    c.heuristic = h;
    auto r = search(g, c);
    REQUIRE(r.estimates.size() == g.cells.size());
    REQUIRE(r.estimates[g.goal] == 0);
    REQUIRE(r.events.front().line == 1);
    REQUIRE(r.events.back().line == 5);
    for (auto e : r.events)
      REQUIRE(e.h == r.estimates[e.cell]);
  }
}
TEST_CASE("ordered legs and nearest goal use independent weighted distances") {
  std::mt19937 rng(187);
  for (int i = 0; i < 1000; ++i) {
    Grid g{11, 11, 0, 120, std::vector<uint8_t>(121, 1)};
    for (auto &v : g.cells)
      v = rng() % 6 ? 1 + rng() % 12 : 0;
    g.stops = {25, 104};
    g.cells[0] = g.cells[25] = g.cells[104] = g.cells[120] = 1;
    SearchConfig c;
    c.algorithm = i % 2 ? AStar : Dijkstra;
    c.movement = i % 3 ? 8 : 4;
    c.corner = i % 3;
    auto distance = [&](int s, int t) {
      Oracle o{g.cells.data(), 11,       11,      s,     t,
               c.movement,     c.corner, c.alpha, c.beta};
      return o.oracleDijkstra();
    };
    auto best = distance(0, 25) + distance(25, 104) + distance(104, 120);
    auto r = search(g, c);
    REQUIRE(r.status == Ok);
    REQUIRE(r.path.empty() == std::isinf(best));
    if (!r.path.empty()) {
      REQUIRE(r.legs.size() == 3);
      REQUIRE(std::abs(r.cost - best) < 1e-9);
      REQUIRE(std::abs(r.legs[1] - distance(25, 104)) < 1e-9);
    }
    g.nearest = true;
    best = std::min({distance(0, 25), distance(0, 104), distance(0, 120)});
    r = search(g, c);
    REQUIRE(r.status == Ok);
    REQUIRE(r.path.empty() == std::isinf(best));
    if (!r.path.empty())
      REQUIRE(std::abs(r.cost - best) < 1e-9);
    c.algorithm = BiDijkstra;
    REQUIRE(search(g, c).status == IncompatibleConfig);
  }
}
TEST_CASE("JPS rays and reconstructed paths against independent Dijkstra") {
  std::mt19937 rng(18573);
  for (int i = 0; i < 1500; ++i) {
    int w = 5 + rng() % 42, h = 5 + rng() % 42;
    Grid g{w, h, Index(rng() % (w * h)), Index(rng() % (w * h)),
           std::vector<uint8_t>(w * h, 1)};
    SearchConfig c;
    if (i % 4 == 0)
      REQUIRE(
          generate(g, c, (i % 3 == 2 ? 5 : i % 3 + 1), i, 25, 0, false, false));
    else
      for (auto &cell : g.cells)
        cell = rng() % 100 >= unsigned(i % 45);
    g.cells[g.start] = g.cells[g.goal] = 1;
    c.algorithm = JPS;
    double costs[] = {1, 1.1, std::sqrt(2.), 1.75, 2};
    c.beta = costs[i % 5];
    c.heuristic = (c.beta >= std::sqrt(2.) && i % 2) ? Euclidean : Octile;
    Oracle o{g.cells.data(), w, h, int(g.start), int(g.goal), 8, 0, 1, c.beta};
    auto best = o.oracleDijkstra();
    CAPTURE(i, w, h, c.beta, g.start, g.goal, best);
    auto r = search(g, c);
    REQUIRE(r.optimality.guaranteedOptimal);
    REQUIRE(r.path.empty() == std::isinf(best));
    if (!r.path.empty()) {
      REQUIRE(std::abs(r.cost - best) < 1e-9);
      REQUIRE(o.validatePathIndependent(r.path, r.cost));
    }
    c.recordEvents = false;
    auto silent = search(g, c);
    REQUIRE((silent.path == r.path && silent.events.empty() &&
             silent.expanded == r.expanded));
  }
  Grid g{256, 256, 0, 65535, std::vector<uint8_t>(65536, 1)};
  SearchConfig c;
  c.algorithm = JPS;
  auto open = search(g, c);
  REQUIRE(open.expanded == 2);
  REQUIRE(open.path.size() == 256);
  REQUIRE(open.events[2].type == JumpRay);
  for (int i = 0; i < 7; ++i) {
    auto bad = c;
    auto grid = g;
    switch (i) {
    case 0:
      bad.corner = Always;
      break;
    case 1:
      bad.movement = 4;
      break;
    case 2:
      bad.beta = 2.1;
      break;
    case 3:
      bad.beta = .9;
      break;
    case 4:
      grid.cells[3] = 2;
      break;
    case 5:
      bad.heuristic = Manhattan;
      break;
    case 6:
      grid.stops = {30};
      break;
    }
    REQUIRE(search(grid, bad).status == IncompatibleConfig);
  }
}

TEST_CASE(
    "generate stays independent of search algorithm and preserves valid stops") {
  // JPS selected on a prior weighted grid with blocked endpoints must still
  // generate a valid unit-cost maze.
  {
    Grid g{20, 20, 0, 399, std::vector<uint8_t>(400, 5)};
    g.cells[0] = 0;
    g.cells[399] = 0;
    SearchConfig jps;
    jps.algorithm = JPS;
    REQUIRE(generate(g, jps, 1, 42, 25, 0, false, true));
    REQUIRE(validate(g, jps) == Ok);
    auto r = search(g, jps);
    REQUIRE(r.status == Ok);
    REQUIRE(!r.path.empty());
  }

  // Ordered waypoints across all generator kinds must remain walkable and
  // form a valid, solvable multi-leg route when solvable=true.
  for (int kind = 0; kind <= 6; ++kind) {
    Grid g{20, 20, 0, 399, std::vector<uint8_t>(400, 1)};
    g.stops = {21, 185, 317};
    g.nearest = false;
    SearchConfig c;
    c.algorithm = Dijkstra;
    c.movement = 4;
    REQUIRE(generate(g, c, kind, 100 + kind, 60, 0, true, true));
    REQUIRE(validate(g, c) == Ok);
    auto r = search(g, c);
    REQUIRE(r.status == Ok);
    REQUIRE(!r.path.empty());
    REQUIRE(r.legs.size() == 4);
  }

  // Nearest-goal mode with extra goals must keep all goals walkable and
  // guarantee at least one reachable goal when solvable=true.
  for (int kind : {0, 1, 2, 3, 4, 5, 6}) {
    Grid g{20, 20, 0, 399, std::vector<uint8_t>(400, 1)};
    g.stops = {63, 211};
    g.nearest = true;
    SearchConfig c;
    c.algorithm = AStar;
    c.movement = 4;
    REQUIRE(generate(g, c, kind, 200 + kind, 60, 0, true, true));
    REQUIRE(validate(g, c) == Ok);
    auto r = search(g, c);
    REQUIRE(r.status == Ok);
    REQUIRE(!r.path.empty());
  }

  // Invalid stop configurations must be rejected cleanly.
  {
    Grid g{10, 10, 0, 99, std::vector<uint8_t>(100, 1)};
    SearchConfig c;
    g.stops = {10, 10}; // duplicate
    REQUIRE_FALSE(generate(g, c, 0, 1, 25, 0, false, true));
    g.stops = {0}; // matches start
    REQUIRE_FALSE(generate(g, c, 0, 1, 25, 0, false, true));
    g.stops = {100}; // out of bounds
    REQUIRE_FALSE(generate(g, c, 0, 1, 25, 0, false, true));
  }
}
