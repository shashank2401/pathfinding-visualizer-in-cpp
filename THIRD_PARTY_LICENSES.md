# Third-party software

The web build uses React, Radix UI, Zustand, Tailwind CSS and Zod (MIT), Lucide (ISC and MIT), and Inter and JetBrains Mono (SIL Open Font License 1.1) via Fontsource. Font licenses accompany the web build. See packages/web/package-lock.json for exact versions and package licenses. No v1 Arial font is shipped on the web.

Emscripten (MIT and University of Illinois/NCSA) compiles the C++ engine with LLVM libc++ (Apache 2.0 with LLVM exceptions). Native-only tools use nlohmann/json (MIT) and Catch2 (BSL-1.0). See their respective license files in the CMake build's _deps source directories. The original desktop app uses SFML (zlib/png).
