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
