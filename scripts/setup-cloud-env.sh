#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${EMSDK_DIR:-$HOME/.emsdk}"
if [[ ! -d "$sdk" ]]; then git clone --depth 1 https://github.com/emscripten-core/emsdk.git "$sdk"; fi
"$sdk/emsdk" install 5.0.1
"$sdk/emsdk" activate 5.0.1
cd packages/web
npm ci
npx playwright install chromium firefox webkit
echo "Run source $sdk/emsdk_env.sh"
