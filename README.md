# Cpp Language Server

**C and C++ language support for VS Code**, powered by [`cpp_ls`](https://github.com/CppCXY/cpp_ls) — a C/C++
language server written from scratch in Rust. The server is bundled with the extension, so there is nothing else to
install: no clangd, no compiler daemon, and no build description required to be useful.

The grammar covers **C++11 through C++26** — concepts, modules and coroutines; deducing `this` and `if consteval`;
and the two C++26 language features nothing else parses yet, **static reflection** (`^^T`, `[: r :]`) and **contracts**
(`pre(…)`, `post(…)`, `contract_assert(…)`) — plus C23, CUDA, Ascend, and the GNU/MSVC extensions a real header needs.

[![Marketplace](https://img.shields.io/visual-studio-marketplace/v/CppCXY.cppls?label=marketplace&logo=visualstudiocode&logoColor=white)](https://marketplace.visualstudio.com/items?itemName=CppCXY.cppls)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/CppCXY.cppls)](https://marketplace.visualstudio.com/items?itemName=CppCXY.cppls)
[![CI](https://github.com/CppCXY/VSCode-Cppls/actions/workflows/ci.yml/badge.svg)](https://github.com/CppCXY/VSCode-Cppls/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/CppCXY/VSCode-Cppls/blob/main/LICENSE)

## What it gives you

| | |
| --- | --- |
| **Completion** | Members after `.`, `->` and `::`, names in scope, keywords, `#include` paths, macros and their parameters |
| **Navigation** | Go to definition, type definition and implementation — through macros, aliases, `auto`, overloads and template instantiations |
| **Hover** | The declaration and its type, a macro's replacement list, an enumerator's value, a constant's value |
| **References and rename** | Project-wide, including names reached only through an `#include` |
| **Diagnostics** | Parse errors and semantic checks, reported as you type — [many rules](#diagnostics), each one switchable |
| **Format strings** | `printf`, `std::format` and `scanf` strings are coloured, explained on hover, and completed — [see below](#format-strings) |
| **Inlay hints** | Parameter names inside a call: `scale(count: 3, factor: 0.5)` |
| **Formatting** | Whole document and selection — built on the same parser, [not clang-format](#formatting) |
| **Semantic tokens** | A name is coloured by what it *is* — type, function, member, macro — not by how it looks |
| **Also** | Signature help, call hierarchy, document and workspace symbols, folding, selection range, document highlight, `#include` links, and a quick fix that adds the `#include` declaring an unresolved name |
| **Writing documentation** | `///` and `//!` continue on Enter with the same indent, `/**` opens the next line as ` * `, `///<` stays a trailing doc — the editor's own [language configuration](language-configuration.json), no round trip |

The analysis follows the text the editor has, not only what has been saved: completion and hover work in a file that has
never compiled, and a half-typed line does not stop the rest of the translation unit from resolving.

### Format strings

A format string is where C++ code most often disagrees with itself, and the server parses it with the same parser it
uses for everything else. Inside a literal, conversions are coloured as such, hovering one explains it, and typing
offers the conversions the format function accepts:

```cpp
printf("%s: %d of %d\n", name, index, total);
std::format("{} has {:.1f} MiB", file, size);
```

`printf`, `std::format` and the `scanf` family are on by default; `[format_strings.functions]` teaches it a project's own
wrappers, including where their format string sits (`trace(level, fmt, …)`).

## Install

**Requires VS Code 1.138 or newer.**

**From the Marketplace:** install **Cpp Language Server** (`CppCXY.cppls`), then open a folder containing C or C++
sources. VS Code installs the package built for your platform automatically.

**From a `.vsix`:** each package carries the server for exactly one platform, so pick the one you need:

| Platform | Package |
| --- | --- |
| Windows x64 / arm64 | `cppls-win32-x64.vsix`, `cppls-win32-arm64.vsix` |
| Linux x64 / arm64 (glibc) | `cppls-linux-x64.vsix`, `cppls-linux-arm64.vsix` |
| Linux x64 (musl, e.g. Alpine) | `cppls-alpine-x64.vsix` |
| macOS Intel / Apple silicon | `cppls-darwin-x64.vsix`, `cppls-darwin-arm64.vsix` |

```bash
code --install-extension cppls-linux-x64.vsix
```

In **Remote-SSH**, **WSL**, a **Dev Container** or **Codespaces**, the extension runs where the sources are: install the
package for that machine, or let the Marketplace choose it.

## Getting started

1. **Open a folder** with C or C++ sources. The server starts with the first document and indexes the workspace in the
   background; the status bar shows the active mode (click it for details).
2. **Optionally, tell it how the project is built.** It reads a **compilation database** from the project root or a build
   directory — `compile_commands.json` (CMake: `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`, Ninja, Meson, Bazel, Bear, …) or
   CMake 3.31's module-aware `build_database.json` (`CMAKE_EXPORT_BUILD_DATABASE=ON`) — and asks a compiler on `PATH`
   for its system include paths and predefined macros. None of it is required: with no database, includes resolve
   relative to the file and headers nothing could place are looked for inside the project. The two formats, their
   discovery order and what is read from them are in
   [`docs/configuration.md`](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md#the-two-database-formats).
3. **Point it at a compiler when discovery picks the wrong one** — `[compile].compiler` in `.cppls.toml`, or a
   `compile_commands.json`, decides whose standard library and macros are read.

## Configuration

### VS Code settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `cppls.server.path` | `""` | Path to a `cpp_ls` executable. Empty uses the bundled one. |
| `cppls.server.args` | `[]` | Extra command line arguments for the server process. |
| `cppls.server.launchMode` | `"auto"` | `auto`, `tcp` (development server) or `bundled` (spawn over stdio). |
| `cppls.server.port` | `5009` | Port of a development server in TCP mode. |
| `cppls.server.connectTimeout` | `5000` | Milliseconds to wait for the TCP server before spawning one instead. |
| `cppls.trace.server` | `"off"` | LSP traffic in the **cppls (LSP trace)** output channel: `off`, `messages` or `verbose`. |
| `cppls.revealOutputChannelOnActivate` | `false` | Show the **cppls** output channel when the server starts. |

### `.cppls.toml`

A project's own answers, in a file at the workspace root. Every key is optional, and an unknown one is reported instead
of silently ignored. The full reference is in
[`docs/configuration.md`](https://github.com/CppCXY/cpp_ls/blob/main/docs/configuration.md).

```toml
[diagnostics]
on_change_ms = 300       # debounce for push diagnostics; pull requests remain client-driven
enable = []              # start from this list only (an empty list means "everything")
disable = []             # never report these — wins over `enable`, and over the defaults
                         # e.g. disable = ["missing-include", "unused"] — the rule names are the codes below

[hover]
enable = true            # whether hover answers at all

[inlay]                  # what the editor draws inside the code
enable = true            # the whole feature; `false` answers an empty list without querying
parameter_names = true   # `scale(count: 3, factor: 0.5)`
types = true             # `auto n: int`, structured bindings, deduced returns
template_arguments = true  # `make_pair<T = int, U = double>(…)`
enum_values = true       # `enum Color { Red = 0, Green = 5 }`
max_length = 0           # truncate a rendered label; 0 means no limit

[code_lens]
enable = true            # the `N references` a function gets, and its price: a reference query per function
                         # (measured at 5 ms a lens), paid when a file is opened or saved. `false` answers no lens
                         # at all, without running the query.

[completion]
max_items = 1000         # how many items one completion may carry; clamped to 1..20000
suggest_unincluded = true  # offer names from a nearby header, with the `#include` that makes them usable

[format]                 # how this project's files are formatted
formatter = "clang-format"   # the default: found on PATH. Or "cpp_formatter" for the built-in one, or a path

[format_strings]         # where this project's format strings are
enable = true            # the colouring, the popup and the completion — `false` is all three at once
std = true               # `{…}` — std::format / std::print / fmt::format, fmt::print
printf = true            # `%…` — printf, fprintf, snprintf, fmt::printf, fmt::sprintf
scanf = true             # `%…` with scansets — scanf, sscanf

[format_strings.functions]   # your own, keyed by the name the analysis RESOLVES them to
"mylib::logf" = "printf"                                 # printf's syntax, format string first
"mylib::log" = "std"
"mylib::trace" = { syntax = "printf", argument = 1 }     # `trace(level, fmt, …)`
```

### CUDA

`.cu` and `.cuh` files are analysed as CUDA — the placement qualifiers, the launch brackets of
`kernel<<<grid, block>>>(args)` — when the project says it is CUDA. What a project has to say is where the **toolkit**
is; `dim3`, `threadIdx` and `float4` are declarations in nvcc's headers, so nothing can resolve them until those headers
are on the include path:

```toml
[compile.cuda]
enable = true
toolkit = "C:/Program Files/NVIDIA GPU Computing Toolkit/CUDA/v12.4"
host_compiler = "cl"                         # the host dialect: cl (MSVC), or g++/clang++ (GNU)
include = ["3rd/cutlass/include"]            # extra include directories, relative to the root
args = ["-arch=sm_80"]                       # appended to whichever flags won
```

A build whose `compile_commands.json` has `nvcc` commands needs none of this — the database says it. `__CUDA_ARCH__` is
deliberately not a setting: it is defined only in the device compilation pass, and defining it for a whole file would
send host code down a branch a real compiler never takes.

### Ascend C

`.cce` and `.asc` are Ascend C kernel sources; a `.cpp` kernel in an Ascend project is read as Ascend C when the
project says so. The AICore qualifiers (`__aicore__`, `__global__`, `__gm__`, `__ubuf__`, …) and the toolkit's
`kernel_operator.h` are what the family adds:

```toml
[compile.ascend]
enable = true
toolkit = "C:/Ascend/ascend-toolkit/latest"
include = ["src/kernels/include"]             # extra include directories, relative to the root
args = ["-DASCENDC_CPU_DEBUG"]                # appended to whichever flags won
```

`toolkit` adds the installation's `compiler/tikcpp/tikcfw`, `tikcfw/interface` and `include` directories. The three
families are mutually exclusive: a project enables at most one of `[compile.cuda]`, `[unreal]` and
`[compile.ascend]`.

If `ms-vscode.cpptools` is also installed, it answers for C/C++ documents too and on a `.cu` file both servers compete.
To keep this extension as the only answer, turn that one's IntelliSense off (its colouring can stay):

```jsonc
// settings.json
"C_Cpp.intelliSenseEngine": "disabled"
```

### Commands

| Command | What it does |
| --- | --- |
| `cppls: Restart Language Server` | Stops and starts the client. |
| `cppls: Stop Language Server` | Stops the client without restarting it. |
| `cppls: Show Server Info` | The active transport, the executable or endpoint, and every path that was searched. |
| `cppls: Show Memory Report` | Opens a page with the server's own memory accounting — summaries, cooked readings, declarations and boxed detail, renderings, units and index tables. Also linked from the status-bar tooltip and the Server Info dialog. |
| `cppls: Show Logs` | Opens the **cppls** output channel. |
| `cppls: Check Development Server Port` | Probes the development TCP port and reports whether a server answers. |
| `cppls: Switch Header Context` | On a header, picks the translation unit its environment comes from — the project's own resolution, a `[header_context]` choice, or one of the files that `#include` it — and re-reads the file as that unit does: its macros, include paths and language, so diagnostics, inlay hints and inactive regions follow. `Auto` goes back to the project's resolution. Also on the editor's right-click menu. |
| `cppls: Show File Context` | Opens a page with the environment the active file is read in: the compiler and how it was found, the standard, the command line and the compilation database behind it, the include paths and command-line macros, and — for a header — the translation unit that gives it its environment, the rule that chose it (`[header_context]`, the source beside it, an includer, or the reader's own choice) and how many units could. The status bar shows the same summary (`C++ · c++20 · ctx a.c`) and opens the page on click. Also on the editor's right-click menu. |

## Languages and files

```text
C       .c .i
C++     .cc .cpp .cxx .c++ .ccm .cppm .cxxm .c++m .h .hh .hpp .hxx .h++ .inl .ipp .tpp .txx .ixx .mpp .mxx .ino
        .hpp.in .h.in .ii
CUDA    .cu .cuh
Ascend C .cce .asc
```

Any other file reached through an `#include` is analysed too, whatever it is called: that is how a compiler finds a
header, so it is how the server finds one. The extension ships its own TextMate grammars for the four language ids, so
baseline colouring does not depend on another extension.

## Diagnostics

Parse errors, plus checks a compiler would not tell you while you type:

| Code | Severity | Meaning |
| --- | --- | --- |
| `syntax-error` | Error | the text does not parse |
| `param-type-check` | Error | an argument's type cannot go to the parameter |
| `assign-type-check` | Error | an assignment or initialisation does not fit the type |
| `undefined-field` | Error | the member is not in the type (a class template's member list is a pattern and is skipped) |
| `unresolved-call-or-receiver` | Error | the name is not declared |
| `redefinition` | Error | the same entity is defined twice in one scope |
| `argument-count` | Error | the call passes the wrong number of arguments |
| `return-type-mismatch` | Error | a `return` does not fit the declared type |
| `dangling-return` | Error | a reference, pointer or view of something that dies when the function returns — a local, a temporary, or a pointer a local handed out |
| `dangling-field` | Error | a view, reference or pointer member initialised from a by-value parameter or a temporary, which do not outlive the object |
| `use-after-free` | Error | a pointer read after the memory it refers to was released — by `delete`/`free`/`destroy_at`/`reset()`, or by a call to a function whose fact says it frees that argument |
| `ue-naming` | Hint | Unreal Engine's prefix conventions — `UCLASS` → `U`/`A`, `USTRUCT` → `F`, `UENUM` → `E`, a boolean member → `b…` — **UE** (`[unreal] enable`) |
| `ue-generate-body` | Error | a `UCLASS`/`USTRUCT` whose body writes no `GENERATED_BODY()` — **UE** (`[unreal] enable`) |
| `ue-generated-header` | Error | a file with reflection annotations and no `*.generated.h` include, or one that is not the last include — **UE** (`[unreal] enable`) |
| `ue-macro-scope` | Warning | a `UPROPERTY`/`UFUNCTION` on a local, a parameter or a file-scope declaration — the build tool reflects class members only — **UE** (`[unreal] enable`) |
| `ue-specifier` | Warning | a specifier the engine does not know, which the build tool silently ignores — **UE** (`[unreal] enable`) |
| `include-not-found` | Warning | the `#include` was not found — a warning, because the search is ours rather than the compiler's |
| `missing-include` | Warning | a type is used and no include in this file declares it; the fix names the header, and the standard library is never named |
| `access-invisible` | Error | a member reached from somewhere that may not reach it |
| `missing-return` | Error | a function that promises a value can reach its end |
| `concept-not-satisfied` | Error | a constraint is not met |
| `contract-on-virtual-function` | Error | a contract specifier on a `virtual` function (C++26, P2900; C++29 allows it) |
| `contract-on-defaulted-function` | Error | a contract specifier on a function defaulted on its first declaration (C++26, P2900) |
| `override-nonexistent` | Error | `override` on a function that no base class declares, or outside a class definition |
| `final-misplaced` | Error | `final` on a function that is neither `virtual` nor overriding one — which the standard does not allow |
| `final-class-derived` | Error | a class deriving from a class declared `final` |
| `override-of-final` | Error | an override of a function the base declares `final` |
| `abstract-class-instantiated` | Error | a by-value object whose class still has an unoverridden `= 0` virtual function |
| `pure-virtual-not-overridden` | Warning | a class that overrides some of its base's pure virtual functions and leaves the rest — it is still abstract |
| `ascend-dynamic-allocation` | Error | `new`/`delete` inside an AI Core kernel — **Ascend C** (`[compile.ascend]`) |
| `ascend-exception` | Error | `try`/`catch`/`throw` inside an AI Core kernel — **Ascend C** (`[compile.ascend]`) |
| `ascend-std-type` | Warning | a standard-library container inside an AI Core kernel — **Ascend C** (`[compile.ascend]`) |
| `macro-redefined` | Warning | the same macro is redefined with a different body |
| `unnecessary-branch` | Warning | a branch that cannot run (`if constexpr`/`if consteval` are not reported) |
| `assignment-in-condition` | Warning | an assignment inside a condition |
| `cstyle-cast` | Warning | a C-style cast (a `(void)` cast is not reported) |
| `macro-parentheses` | Warning | a macro body without parentheses of its own |
| `unused` | Hint | a name nothing reads (tag: Unnecessary; `[[maybe_unused]]` and RAII guards are not reported) |
| `braces-around-statements` | Hint | a single-statement branch without braces |
| `use-nullptr` | Hint | `0`/`NULL` used as a null pointer |
| `use-override` | Hint | an overriding function without `override`/`final` |
| `simplify-boolean-expr` | Hint | a boolean expression that can be simplified |
| `else-after-return` | Hint | an `else` after a `return` (`if constexpr`/`if consteval` are not reported) |
| `use-auto` | Hint | a declaration that could be written `auto` |
| `implicit-bool-conversion` | Hint | an arithmetic value converted to `bool` |
| `module-note` | Information | a note about a module's position (not a complaint, no squiggle) |


Every rule has a stable kebab-case code and is switched by name in `[diagnostics]` (`disable` wins over `enable`). A file
whose includes have not been read yet reports nothing rather than guessing: the diagnostic arrives when the index can
justify it.

## Formatting

Formatting is **not** clang-format. It is a formatter built on this project's own parser, and it aims at the common
subset of the clang-format style so that the extension is useful out of the box — nothing more. **For production code,
run clang-format** (or your project's formatter) and let this be the editor's fallback.

## Troubleshooting

**Nothing happens.** The extension activates for C, C++, CUDA and Ascend C documents only. Open a `.cpp`, `.cu`,
`.cce` or `.asc` file, or run any
`cppls:` command.

**The server does not start.** `cppls: Show Server Info` names the executable it tried and every path it searched;
`cppls: Show Logs` has the server's own log, including why it exited. Where the bundled binary cannot run, point
`cppls.server.path` at a build of `cpp_ls`.

**`#include <vector>` is underlined, or a standard library name is unknown.** The compiler could not be asked, so the
server has no system include paths: set `[compile].compiler`, or provide a compilation database
(`compile_commands.json` or `build_database.json`).

**Indexing is slow.** It is bounded by `[index].max_files` and shaped by `[workspace].exclude`; a build tree that is not
excluded is the usual cause. Summaries are cached in `[index].cache_dir` and reused on the next start.

**A file with errors has no diagnostics.** A diagnostic about a name is only reported once the file's includes have been
read; until then the honest answer is silence.

## Development

The server's sources, its tests and its own documentation are in [`CppCXY/cpp_ls`](https://github.com/CppCXY/cpp_ls); the
copy in `server/README.md` is the build instructions for the bundled binary.

```bash
npm ci
npm run check-types   # tsc --noEmit
npm run lint          # eslint
npm run test:unit     # node --test, over the compiled client and the grammars
npm test              # extension host tests (needs a display; CI uses xvfb)
npm run bundle        # esbuild → dist/extension.js
npm run vsix          # a host-only cppls.vsix for local use (install:local also installs it)
npm run verify:server # drive the server binary and check the LSP contract it must satisfy
```

`cppls.server.launchMode` and the `CPPLS_DEV` environment variable let the client talk to a server that is rebuilt
underneath it (TCP instead of stdio); the mode is described in `cppls.server.launchMode` and in
[`docs/releasing.md`](https://github.com/CppCXY/VSCode-Cppls/blob/main/docs/releasing.md).

Packaging one `.vsix` per platform, the release checklist and the CI pipeline are documented in
[`docs/releasing.md`](https://github.com/CppCXY/VSCode-Cppls/blob/main/docs/releasing.md).

## Privacy

The extension and the server run entirely on your machine: no telemetry, no accounts, and no code or project data sent
anywhere. The server keeps its index cache in `.cppls/` at the workspace root — deleting that directory is always safe.

## License

MIT — see [LICENSE](https://github.com/CppCXY/VSCode-Cppls/blob/main/LICENSE).
