# Cpp Language Server

**C, C++, CUDA and Ascend C support for VS Code**, powered by [`cpp_ls`](https://github.com/CppCXY/cpp_ls). The
language server is written in Rust and bundled with the extension for each platform, so there is no clangd, libclang or
separate compiler daemon to install.

[![Marketplace](https://img.shields.io/visual-studio-marketplace/v/CppCXY.cppls?label=marketplace&logo=visualstudiocode&logoColor=white)](https://marketplace.visualstudio.com/items?itemName=CppCXY.cppls)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/CppCXY.cppls)](https://marketplace.visualstudio.com/items?itemName=CppCXY.cppls)
[![Open VSX](https://img.shields.io/open-vsx/v/CppCXY/cppls?label=open%20vsx)](https://open-vsx.org/extension/CppCXY/cppls)
[![CI](https://github.com/CppCXY/VSCode-Cppls/actions/workflows/ci.yml/badge.svg)](https://github.com/CppCXY/VSCode-Cppls/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/CppCXY/VSCode-Cppls/blob/main/LICENSE)

## Features

| Feature | What it provides |
| --- | --- |
| **Completion** | Names in scope, members after `.`, `->` and `::`, macros, keywords, include paths and snippets, including through aliases and using-directives. |
| **Navigation** | Go to definition, references, implementation and type definition; call and type hierarchy; include and module links. |
| **Hover and signature help** | Declarations and types, documentation, macro replacements, enumerator and constant values, class layouts, lambda signatures and overload lists. |
| **Diagnostics** | Parse, semantic, include, module and project checks — [C++ rules](https://github.com/CppCXY/cpp_ls/blob/main/docs/cpp-support.md#diagnostics), [C rules](https://github.com/CppCXY/cpp_ls/blob/main/docs/c-support.md#diagnostics). |
| **Code actions and rename** | Quick fixes, include clean-up, definition generation, module conversions and project-wide symbol and module renames. |
| **C++20 modules** | Exports, partitions, header units, re-exports and module-aware name visibility, resolved from source without BMIs or PCMs. |
| **Format strings** | `printf`, `scanf`, `std::format` and `fmt` literals are parsed for colouring, hover and completion; project-specific format functions can be registered in [`[format_strings.functions]`](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md#format_strings). |
| **Inlay hints** | Parameter names, deduced types, template arguments, enumerator values, conversions and closing-brace labels. |
| **Formatting** | Whole-document and range formatting. `clang-format` on `PATH` is used by default; the built-in formatter is the fallback. See the [formatting reference](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md#format). |
| **Semantic tokens and symbols** | Semantic tokens (including format-string tokens), document and workspace symbols, code lens, folding, selection ranges, document highlights and document links. |

The client adds:

- **Header contexts** — choose which translation unit supplies a header's macros, include paths and language; `Auto`
  returns to the project's own resolution. The status bar shows the active context.
- **File context** — a page with the compiler and how it was discovered, standard, command line, compilation database,
  include paths, macros and chosen header context. The status bar shows `C++ · c++20 · ctx a.c` and opens the page.
- **Inactive regions** — preprocessor branches excluded by the active configuration are dimmed.
- **Memory report** — a page with the server's memory accounting and the process's own memory counters.
- **Documentation comments** — Doxygen commands, parameters and Rust-style intra-doc links are understood by the
  server; `///`, `//!`, `/**` and `/*!` continuation is provided by the extension's language configuration.

The complete C++ and C reference is in [`docs/cpp-support.md`](https://github.com/CppCXY/cpp_ls/blob/main/docs/cpp-support.md),
[`docs/c-support.md`](https://github.com/CppCXY/cpp_ls/blob/main/docs/c-support.md) and
[`docs/modules.md`](https://github.com/CppCXY/cpp_ls/blob/main/docs/modules.md).

## Install

**Requires VS Code 1.138 or newer.**

Install **Cpp Language Server** (`CppCXY.cppls`) from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=CppCXY.cppls)
or [Open VSX](https://open-vsx.org/extension/CppCXY/cppls). VS Code selects the package built for the local platform.

For a manual install, download the package for that platform from the [Releases](https://github.com/CppCXY/VSCode-Cppls/releases)
page. Each `.vsix` carries one platform's language server.

| Platform | Package |
| --- | --- |
| Windows x64 / arm64 | `cppls-win32-x64.vsix`, `cppls-win32-arm64.vsix` |
| Linux x64 / arm64 (glibc) | `cppls-linux-x64.vsix`, `cppls-linux-arm64.vsix` |
| Linux x64 (musl, e.g. Alpine) | `cppls-alpine-x64.vsix` |
| macOS Intel / Apple silicon | `cppls-darwin-x64.vsix`, `cppls-darwin-arm64.vsix` |

```bash
code --install-extension cppls-linux-x64.vsix
```

In **Remote-SSH**, **WSL**, a **Dev Container** or **Codespaces**, the extension runs where the sources are; install the
package for that machine or let the Marketplace choose it.

## Getting started

1. Open a folder containing C or C++ sources. The server starts with the first document and indexes the workspace in
   the background; the status bar shows the active transport and can be clicked for details.
2. If the project has one, let the server read its **compilation database**: `compile_commands.json` (CMake:
   `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`, Ninja, Meson, Bazel, Bear, …) or CMake's module-aware `build_database.json`.
   This is optional; without a database, includes are resolved relative to the file and compiler-discovered system
   headers. The [build-database reference](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md#build-databases)
   describes discovery and precedence.
3. If compiler discovery chooses the wrong compiler, set `[compile]` in `.cppls.toml` or provide a compile command.
   The [compiler-discovery rules](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md#compiler-discovery)
   list the fallback order.

## Settings

These settings control the VS Code client. Project configuration — compiler, toolkits, diagnostics, formatter and
format strings — lives in `.cppls.toml` and is described in the
[configuration reference](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md).

| Setting | Default | Meaning |
| --- | --- | --- |
| `cppls.server.path` | `""` | Path to a `cpp_ls` executable, absolute or relative to the extension root. Empty uses the bundled binary. A workspace-level value is ignored in an untrusted workspace. |
| `cppls.server.args` | `[]` | Extra arguments passed to the spawned server (stdio mode). |
| `cppls.server.launchMode` | `"auto"` | `auto`, `tcp` or `bundled`. `auto` prefers TCP while `CPPLS_DEV` is set and a development server is reachable; `bundled` always spawns the bundled server over stdio. |
| `cppls.server.port` | `5009` | TCP port used for a development server. |
| `cppls.server.connectTimeout` | `5000` | Milliseconds `auto` mode waits for a development TCP server before spawning the bundled server. |
| `cppls.trace.server` | `"off"` | LSP traffic in the **cppls (LSP trace)** channel: `off`, `messages` or `verbose`. |
| `cppls.revealOutputChannelOnActivate` | `false` | Reveal the **cppls** output channel when the server starts. |
| `cppls.inactiveRegions.enabled` | `true` | Dim preprocessor branches excluded by the active configuration. The opt-in is negotiated during initialization; reload the window after changing it. |

## Commands

| Command | What it does |
| --- | --- |
| **cppls: Restart Language Server** | Stops and starts the language client. |
| **cppls: Stop Language Server** | Stops the language client. |
| **cppls: Show Server Info** | Shows the active transport and executable or endpoint, or — when no server is running — every path that was searched. |
| **cppls: Show Logs** | Opens the **cppls** output channel. |
| **cppls: Show Memory Report** | Opens the server memory report. |
| **cppls: Switch Between Source/Header** | Jumps between a source file and its header (`Alt+O`). |
| **cppls: Switch Header Context...** | Chooses the translation unit that supplies a header's environment. |
| **cppls: Show File Context** | Opens the environment page for the active file. |
| **cppls: Check Development Server Port** | Reports whether a development server is listening on the configured TCP port (development workflow). |

`Switch Header Context` and `Show File Context` are also in the editor's context menu for C-family files.

## Languages and files

The analysis covers C89–C23, C++11–C26, CUDA and Ascend C, including GNU and MSVC extensions. C++20 modules are read
from source; C++26 static reflection and contract syntax is parsed, but reflection evaluation and contract enforcement
are not performed. Server-side limits are listed in the [configuration reference](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md#limits).

| Language | Extensions |
| --- | --- |
| C | `.c`, `.i` |
| C++ | `.cc`, `.cpp`, `.cxx`, `.c++`, `.ccm`, `.cppm`, `.cxxm`, `.c++m`, `.h`, `.hh`, `.hpp`, `.hxx`, `.h++`, `.inl`, `.ipp`, `.tpp`, `.txx`, `.ixx`, `.mpp`, `.mxx`, `.ino`, `.hpp.in`, `.h.in`, `.ii` |
| CUDA | `.cu`, `.cuh` |
| Ascend C | `.cce`, `.asc` |

The language ids are `c`, `cpp`, `cuda-cpp` and `ascend-cpp`. Any other file reached through an `#include` is analysed
whatever its name. The extension contributes TextMate grammars and language configuration for all four.

Only the first workspace folder is analysed, and virtual workspaces are not supported. A CUDA or Ascend C project
needs its toolkit configured, or `nvcc`/the toolchain present in the compilation database; the
[configuration reference](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md) covers both.

## Other C/C++ extensions

Microsoft's C/C++ extension and clangd can attach to the same documents. If another language server also answers, turn off
its language features so providers do not compete. For `ms-vscode.cpptools` this is:

```jsonc
// settings.json
"C_Cpp.intelliSenseEngine": "disabled"
```

## Troubleshooting

- **Nothing happens.** The extension activates for C, C++, CUDA and Ascend C documents and for its commands. Open a
  supported file or run a `cppls:` command.
- **The server does not start.** **cppls: Show Server Info** names the executable or endpoint, or every path tried;
  **cppls: Show Logs** contains the server's own output. Point `cppls.server.path` at a runnable `cpp_ls` if the bundled
  binary cannot start on this platform.
- **`#include <vector>` is underlined.** The compiler could not be discovered or asked for its system include paths.
  Configure `[compile].compiler` or provide a compilation database; see
  [compiler discovery](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md#compiler-discovery).
- **Indexing is slow.** Exclude build trees in `[workspace].exclude` and check the limits in the
  [configuration reference](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md).

## Development

The language server's sources, tests and its own documentation are in
[`CppCXY/cpp_ls`](https://github.com/CppCXY/cpp_ls). This repository contains the VS Code client, grammars, language
configuration and packaging.

```bash
npm ci
npm run check-types   # tsc --noEmit
npm run lint          # eslint
npm run test:unit     # the client logic and grammars, in plain Node
npm run package       # type-check, then esbuild → dist/extension.js
npm run vsix          # host-only cppls.vsix for local use
```

`npm run verify:server` drives `server/cpp_ls` through the LSP contract when a binary is present. Extension-host tests,
per-platform packaging, the pinned server version and the release checklist are documented in
[`docs/releasing.md`](https://github.com/CppCXY/VSCode-Cppls/blob/main/docs/releasing.md).

## Privacy

The extension and the server run locally: no telemetry, no accounts, and no code or project data is sent anywhere. The
server keeps its index cache in `.cppls/` at the workspace root; deleting that directory is always safe.

## License

MIT — see [LICENSE](https://github.com/CppCXY/VSCode-Cppls/blob/main/LICENSE).
