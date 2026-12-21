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
    auto a = j.at("config");
    SearchConfig c{a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7]};
    auto r = search(g, c);
    std::cout << json{{"status", r.status},     {"cost", r.cost},
                      {"expanded", r.expanded}, {"discovered", r.discovered},
                      {"peak", r.peak},         {"truncated", r.truncated},
                      {"path", r.path},         {"count", r.events.size()}}
              << '\n';
  } catch (const std::exception &e) {
    std::cerr << e.what() << '\n';
    return 1;
  }
}
