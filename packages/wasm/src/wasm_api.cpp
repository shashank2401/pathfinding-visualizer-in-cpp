#include "pf/search.hpp"
#include <cstdlib>
#include <emscripten.h>
using namespace pf;
struct Context {
  Grid grid{};
  SearchConfig cfg;
  Result result;
  double report[16]{};
};
extern "C" {
EMSCRIPTEN_KEEPALIVE Context *pf_create_context() { return new Context; }
EMSCRIPTEN_KEEPALIVE void pf_destroy_context(Context *p) { delete p; }
EMSCRIPTEN_KEEPALIVE void *pf_alloc(size_t n) { return malloc(n); }
EMSCRIPTEN_KEEPALIVE void pf_free(void *p) { free(p); }
EMSCRIPTEN_KEEPALIVE uint8_t *pf_configure(Context *p, int w, int h, Index s,
                                           Index t, int alg, int heuristic,
                                           int movement, int corner, int tie,
                                           double alpha, double beta,
                                           double weight) {
  if (w < 5 || h < 5 || w > 256 || h > 256)
    return nullptr;
  p->grid = {w, h, s, t, std::vector<uint8_t>(w * h)};
  p->cfg = {alg, heuristic, movement, corner, tie, alpha, beta, weight};
  return p->grid.cells.data();
}
EMSCRIPTEN_KEEPALIVE Index *pf_stops(Context *p, int n, int nearest) {
  if (n < 1 || n > 8)
    return nullptr;
  p->grid.stops.resize(n);
  p->grid.nearest = nearest;
  return p->grid.stops.data();
}
EMSCRIPTEN_KEEPALIVE double *pf_run_search(Context *p) {
  auto &r = p->result;
  r = search(p->grid, p->cfg);
  auto a = p->report;
  a[0] = r.status;
  a[1] = r.cost;
  a[2] = r.expanded;
  a[3] = r.discovered;
  a[4] = r.peak;
  a[5] = r.truncated;
  a[6] = r.path.size();
  a[7] = uintptr_t(r.path.data());
  a[8] = r.events.size();
  a[9] = uintptr_t(r.events.data());
  a[10] = r.optimality.reason;
  a[11] = uintptr_t(r.estimates.data());
  a[12] = r.estimates.size();
  a[13] = uintptr_t(r.legs.data());
  a[14] = r.legs.size();
  return a;
}

EMSCRIPTEN_KEEPALIVE int pf_optimality(Context *p) {
  return evaluateOptimality(p->grid, p->cfg).reason;
}
EMSCRIPTEN_KEEPALIVE double *pf_run_benchmark(Context *p) {
  auto t = benchmark(p->grid, p->cfg);
  p->report[0] = t.median;
  p->report[1] = t.iqr;
  return p->report;
}
EMSCRIPTEN_KEEPALIVE uint8_t *pf_generate_map(Context *p, int kind,
                                              uint32_t low, uint32_t high,
                                              int density, int braid, int ridge,
                                              int solvable) {
  if (!generate(p->grid, p->cfg, kind, (uint64_t(high) << 32) | low, density,
                braid, ridge, solvable))
    return nullptr;
  return p->grid.cells.data();
}
}
