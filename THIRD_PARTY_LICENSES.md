# Third-Party Software & Licenses

## Web Application & Bundled Assets

- **React & React DOM** — MIT License
- **Radix UI (`@radix-ui/react-dialog`)** — MIT License
- **Zustand** — MIT License
- **Tailwind CSS** — MIT License
- **Zod** — MIT License
- **Lucide (`lucide-react`)** — ISC License (portions MIT)
- **Inter (`@fontsource-variable/inter`)** — SIL Open Font License 1.1 (license included in [packages/web/public/inter-LICENSE.txt](packages/web/public/inter-LICENSE.txt))
- **JetBrains Mono (`@fontsource-variable/jetbrains-mono`)** — SIL Open Font License 1.1 (license included in [packages/web/public/jetbrains-mono-LICENSE.txt](packages/web/public/jetbrains-mono-LICENSE.txt))

See [packages/web/package-lock.json](packages/web/package-lock.json) for exact versions and package license metadata. Vite also emits `licenses.md` alongside the production build.

## C++20 Engine, WebAssembly & Native Test Tooling

- **Emscripten** — MIT License and University of Illinois/NCSA Open Source License
- **LLVM `libc++`** — Apache License 2.0 with LLVM Exceptions
- **Catch2** (native C++ test suite, fetched via CMake `FetchContent`) — Boost Software License 1.0
- **nlohmann/json** (native CLI parity runner, fetched via CMake `FetchContent`) — MIT License
