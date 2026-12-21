#pragma once
#include <cstdint>
#include <numbers>
#include <vector>
namespace pf {
using Index = uint32_t;
constexpr Index none = UINT32_MAX;
enum Algorithm {
  BFS,
  DFS,
  Dijkstra,
  AStar,
  Greedy,
  Weighted,
  BiBFS,
  BiDijkstra,
  JPS
};
enum Heuristic { Octile, Euclidean, Manhattan, Chebyshev, Zero };
enum CornerPolicy { Never, AtMostOneObstacle, Always };
enum Tie { None, HigherG, CrossProduct };
enum Status {
  Ok,
  InvalidGrid,
  StartBlocked,
  GoalBlocked,
  IncompatibleConfig,
  ExpansionLimitExceeded,
  MemoryLimitExceeded,
  InternalError
};
enum EventType : uint8_t { Discover, Relax, Expand, PathNode, JumpRay };
struct SearchEvent {
  Index cell;
  EventType type;
  uint8_t
      flags; // bit 0 backward, bits 1–4 parent direction, bit 7 meeting point
  uint16_t line;
  float g, h;
};
static_assert(sizeof(SearchEvent) == 16);
struct Grid {
  int width, height;
  Index start, goal;
  std::vector<uint8_t> cells;
  std::vector<Index> stops{};
  bool nearest = false;
};
struct SearchConfig {
  int algorithm = Dijkstra, heuristic = Octile, movement = 8, corner = Never,
      tie = HigherG;
  double alpha = 1, beta = std::numbers::sqrt2, weight = 1;
  Index maxEvents = 1000000, maxExpansions = 2000000;
  bool recordEvents = true;
};
enum OptimalityReason {
  Guaranteed,
  AlgorithmNonOptimal,
  WeightedHeuristicInflation,
  NonUniform,
  InadmissibleHeuristic,
  BudgetExceeded,
  IncompatibleConfiguration
};
struct OptimalityCheck {
  bool guaranteedOptimal;
  OptimalityReason reason;
};
OptimalityCheck evaluateOptimality(const Grid &, const SearchConfig &);
struct Timing {
  double median, iqr;
};
Timing benchmark(const Grid &, SearchConfig);
bool generate(Grid &, const SearchConfig &, int kind, uint64_t seed,
              int density, int braid, bool ridges, bool solvable);
struct Result {
  Status status = Ok;
  OptimalityCheck optimality{false, IncompatibleConfiguration};
  double cost = 0;
  Index expanded = 0, discovered = 0, peak = 0;
  bool truncated = false;
  std::vector<Index> path;
  std::vector<SearchEvent> events;
  std::vector<float> estimates;
  std::vector<double> legs;
};
Status validate(const Grid &, const SearchConfig &);
Result search(const Grid &, const SearchConfig &);
} // namespace pf
