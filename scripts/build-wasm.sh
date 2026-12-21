#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
emcmake cmake --preset wasm-release
cmake --build --preset wasm-release
