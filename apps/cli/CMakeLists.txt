add_executable(pf_cli main.cpp)
target_link_libraries(pf_cli PRIVATE pf_core nlohmann_json::nlohmann_json)
