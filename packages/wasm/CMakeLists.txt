add_executable(pf_engine src/wasm_api.cpp)
target_link_libraries(pf_engine PRIVATE pf_core)
set_target_properties(pf_engine PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${CMAKE_SOURCE_DIR}/packages/web/src/wasm")
target_link_options(pf_engine PRIVATE -flto --no-entry -sMODULARIZE=1 -sEXPORT_ES6=1
  -sENVIRONMENT=worker,node -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=16777216
  -sMAXIMUM_MEMORY=268435456 -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAPU32,HEAPF32,HEAPF64)
