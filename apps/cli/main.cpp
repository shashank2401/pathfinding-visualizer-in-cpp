#include "pf/search.hpp"
#include <iostream>
#include <nlohmann/json.hpp>
using namespace pf;
using json = nlohmann::json;
int main() {
  try {
    json j;
    std::cin >> j;
    Grid g{j.at("width"), j.at("height"), j.at("start"), j.at("goal"),
           j.at("cells")};
    g.stops = j.value("stops", std::vector<Index>{});
    g.nearest = j.value("nearest", false);
    auto a = j.at("config");
    SearchConfig c{a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7]};
    if (j.contains("generator")) {
      auto b = j.at("generator");
      if (!generate(g, c, b[0], std::stoull(b.at(1).get<std::string>()), b[2],
                    b[3], b[4], b[5]))
        return 2;
      if (j.value("mapOnly", false)) {
        std::cout << json(g.cells);
        return 0;
      }
    }
    if (j.value("benchmark", false)) {
      auto t = benchmark(g, c);
      std::cout << json{{"median", t.median}, {"iqr", t.iqr}};
      return 0;
    }
    auto r = search(g, c);
    std::cout << json{{"legs", r.legs},
                      {"status", r.status},
                      {"reason", r.optimality.reason},
                      {"cost", r.cost},
                      {"expanded", r.expanded},
                      {"discovered", r.discovered},
                      {"peak", r.peak},
                      {"truncated", r.truncated},
                      {"path", r.path},
                      {"count", r.events.size()}}
              << '\n';
  } catch (const std::exception &e) {
    std::cerr << e.what() << '\n';
    return 1;
  }
}
