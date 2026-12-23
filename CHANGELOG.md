# Change Log

All notable changes to the "cppls" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [0.7.1] - 2026-12-23

### Added

- **Legacy file encodings.** `[workspace] fallback_encoding` names a WHATWG encoding (`gbk`, `shift_jis`,
  `windows-1252`, …) for local source files that are not valid UTF-8. Files are still read as UTF-8 first; LSP
  buffers are always UTF-8 and are not re-decoded. `cpp_inspect` and `cpp_check` read local files through the same
  fallback.

### Fixed

- **Unscoped enumerator completion.** An unscoped enumerator declared at file scope, including one in an included
  header, is offered by unqualified completion. It was already resolved by hover and definition; completion filed it
  under its enumeration and looked only at declarations whose scope was the file.
- **Array and nested aggregate inlay hints.** A declared array's outer braces are the array's elements, not its
  element type's fields, so `Field xs[] = {{}}` no longer draws `.aaa =` on the inner brace. Explicit nested braces
  are followed to the element or field type and name that type's fields inside the inner braces.
- **Nested designator completion.** A `.` inside nested initializer braces resolves the array element or designated
  field type instead of falling back to the names in scope: `Field xs[] = {{ .| }}` lists `Field`'s fields, and
  `.inner = { .| }` lists the type of `inner`.
- **Not Auto Format On Save**: Code is no longer formatted on autosave; it now depends on your editor settings.

### Performance

- **Inlay hint brace classification.** Nested aggregate hints now inspect the first non-trivia token kind and slice
  only the type head or designator they need, instead of allocating a node's entire text for `starts_with` checks.


## [0.7.0] - 2026-12-18

### Added

- **C++20 module semantics.** Imported modules now expose only exported declarations. Re-exported module, partition
  and header-unit edges are followed; private module fragments, conditional imports and implicit-import rules are
  enforced. Visibility and reachability are separate: declarations named by exported using-declarations and members
  of reachable classes stay reachable for type and member queries, while unexported ambient names in included headers
  do not become importable names.
- **Module diagnostics.** Added `module-interface-duplicate`, `module-import-cycle`, `module-import-implementation`,
  `module-name-mismatch`, `module-partition-mismatch`, `module-export-misplaced`, `module-header-unit-not-found` and
  `module-header-unit-is-module`.
- **Module editor workflows.** Rename module and partition names across declarations and imports; convert `#include`
  to named-module or header-unit imports and back; create a module interface wrapper with the
  `cppls.createModuleInterface` command; generate a missing implementation unit as a code action. `cpp_inspect modules`
  reports the summary-based module graph.
- **Function-try-block parsing.** A function-try-block is represented as one declaration with its handler sequence.
- **Compiler builtins and clang-cl.** clang-cl is recognized as a toolchain dialect. Implicit declarations for common
  GCC, Clang, MSVC and clang-cl builtin functions take part in type inference and overload checking.
- **C++26 reflection parsing.** Added parsing for annotation operands, `consteval` block declarations, spliced
  declarations and bare type splices in type-only positions.
- **Workspace load API.** `cpp_code_analysis::workspace` provides an explicit dependency graph for loading summaries,
  renderings and program units through `Need`, `ArtifactKey`, `LoadPlan` and `Workspace`.

### Changed

- **Reading model.** Preprocessor directives are read from source and masked before parsing; written, directive and
  cooked readings are separate. Request paths use written tokens and rendered views with mapped ranges, replacing the
  raw buffer-view pipeline and the parser's own preprocessor-directive grammar.
- **Workspace loading.** Summary, rendering and program reads are scheduled as artifacts in the dependency graph.
  Completion loads members through the same graph, and a program records the interface unit it was read for.

### Fixed

- **Qualified out-of-class definitions.** Template-id declarators such as `std::size_t Widget<T>::compute(...)`
  are no longer swallowed into the declaration specifier sequence. That misparse created a phantom `size_t`
  function fact and made hover on `std::size_t` display the wrong declaration.
- **Completion budget.** A completion list cut by the 1000-item budget now reports `isIncomplete`, so a client asks
  again with the typed prefix instead of filtering only the truncated page.
- **`cpp_inspect` protocol.** `caps` now lists the `rendering` command; batch success answers include the same
  `command` field as single answers, and the protocol description no longer names a `query` field that was never
  emitted. Rendering in batch mode now binds `at` to the cooked rendering rather than the written-file position.
- **Library implementation files.** `[[library]] headers_only` now defaults to true and, when set to false, also
  indexes implementation files under the library root. Previously the key was accepted but had no effect.
- **Module navigation.** Import definition, hover and document links resolve through rendered offsets; hover on an
  import names its interface; module declarations show name, unit kind, file and comment. Signature help for a module
  interface can fall back to the stored parameter list when candidate offsets do not match the rendering. Module
  interfaces are queued before their summaries are indexed, and an already queued interface no longer causes repeated
  scheduling.
- **Exported using-declarations.** Declarations named by exported using-declarations are now reachable through their
  target facts. This restores member and static-member completion through aliases such as `nlohmann::json`; using-alias
  targets inside conditional class bodies resolve correctly, and `cpp_inspect` reads imported module programs so its
  answers match the server.
- **Hover.** Lambda variables show their capture, parameters, qualifiers and return type; macro expansion text is
  restored and large undecided overload sets are shortened; a resolved declaration wins over an uninvoked function-like
  or conditional macro. Declaration locations use the declaration file's coordinates, annotation operands resolve,
  and names in inactive regions are labeled.
- **Completion.** Qualified names are resolved through using-directives; using-directive arguments offer only
  namespace names and the directive form is offered as a snippet; the synthetic directive binding is no longer
  offered as a variable. Case-insensitive prefix matching handles typed uppercase initials, and C files no longer
  receive C++ keywords.
- **Inlay hints.** Reference bindings are no longer annotated as conversions; conversion hints are mapped to the
  correct file positions after rendering.
- **Parser declarations and templates.** Fixed template declarations in statement blocks, `__extension__` before
  using-declarations, trailing declarator specifiers on class definitions, casts to builtin character types and GNU
  `__int128`, template-parameter restoration across rollback, duplicate parameter declarations, qualified
  template-parameter names, dependent qualified-member comparison, and parenthesized template-id plus concept-id
  parsing.
- **Name resolution and inference.** Inline and unnamed namespaces resolve for navigation and inlay hints; constraints
  are read from the typed AST so qualified constraints such as `n::A<T>` bind their parameter; template deduction
  strips cv qualifiers; function-type parameter lists keep nested commas; scoped-enumerator membership, lambda-valued
  variables and immediately invoked lambdas are classified correctly. Constrained template parameters bind their names,
  semantic-token ranges follow written coordinates, readonly modifiers propagate to uses, and `#include_next` origins
  are preserved.
- **C and C++ requests.** Completion, hover, selection and header jumps use the file's own language instead of
  re-parsing it as C++; completion follows the selected language.
- **C++26 headers and typing.** Reflection calls, pack indexing and member-pointer template arguments parse in the
  GCC 16.2 C++26 libstdc++ headers; the `std` namespace from `<bits/utility.h>` is no longer leaked into later
  headers. `std::define_static_array` produces a `std::span<const T>` result, so `size()` and indexing resolve.
- **Layout.** A base class with an unresolved layout is no longer treated as empty; the layout is withheld instead of
  reporting incorrect sizes and alignments.
- **Preprocessing.** A macro binding remains in force until a later `#undef`, and macro-opened scopes and split
  declarations are read from the preprocessor's written view.

### Performance

- **Analysis requests.** Requests reuse the file's parse and share one shape table; inlay hints walk the tree once;
  alias and operator substitutions stay structural; declaration tables are threaded through queries, and a file view
  owns its syntax analysis.
- **Cache and module loading.** Deep `ComputedType` trees (up to 8192 nodes) are kept in stored program facts, so the
  standard module is no longer re-read on every start. Per-file record warming is recorded per program, and allocator
  pages are returned after program reads. Opening a file queues only the module interfaces it imports rather than
  every module interface in the project.
- **Lookup and semantic tokens.** Written token and directive readings are cached; written spans are resolved by
  binary search; inline-namespace lookup examines candidates for the requested name instead of scanning declarations;
  semantic tokens reuse cached tokens and classify predefined macros from the token stream.

### Documentation

- Rewrote the README, reference documentation and contributor guides for configuration, C and C++ support, modules,
  `cpp_check` and `cpp_inspect`; completed the diagnostic and option tables and removed stale links.

## [0.6.0]

### Added

- **Show File Context** (`cppls.showFileContext`, also on the editor's right-click menu). A page — and a status-bar
  line — that says how the active file is read: the compiler and how it was chosen, the standard, the command line and
  the compilation database behind it, the include paths and command-line macros, and, for a header, the translation
  unit that gives it its environment together with the rule that chose it (the project's resolution, the reader's own
  choice, or an includer) and how many units could. It answers the request the server declares as
  `cppls/fileContext`; a server too old for it is reported as a warning rather than a failed command. The status bar
  shows `C++ · c++20 · ctx a.c` and opens the page on click.

- **Switch Header Context** (`cppls.switchHeaderContext`, also on the editor's right-click menu). A header has no
  compilation of its own: the server resolves which translation unit interprets it (`[header_context]`, the source
  beside it, or the include graph), and this command lets the reader choose among those units. The file is then
  analysed in the chosen unit's environment — its macros, include paths and language — so diagnostics, inlay hints,
  semantic tokens and inactive regions all follow, and `Auto` returns to the project's own resolution. The requests are
  the extension methods `textDocument/headerContext` and `textDocument/switchHeaderContext`; a server too old for them
  is reported as a warning, not a failed command.

### Changed

- **Refactor Type System**

- **Enhance Inlayhint Support**

### Fixed

- **A broken file no longer turns into a 30 000-deep tree.** The recovery for a failed expression statement — and for
  any statement rule that gave up part-way — *detached* its node instead of ending it, and the tree builder balances a
  detached node at the end of the stream, so every statement written after it became a **child**: one level of depth
  per failure. A file of 30 177 failed lines (`libcxxabi/test/DemangleTestCases.inc`, an array-initialiser fragment
  parsed as a translation unit) came out **29 928 deep**, deep enough that the scope walk overflowed its 16 MiB stack
  and took the whole-tree index down with it. The node now ends at the cursor, which is what the missing-`;` path
  already did. Measured after the fix: the whole LLVM tree (51 041 files) indexes in 15.7 min instead of crashing.

## [0.5.0]

### Fixed

- **`cppls.trace.server` now produces LSP traffic.** `vscode-languageclient` only reads the setting when its trace
  output channel reports `Trace`, and a `LogOutputChannel` defaults to `Info`; `initialize` therefore reset the trace
  level to `Off`. The client gets a trace façade that reports `Trace` and writes the protocol lines to the visible
  output channel, and the setting is reapplied after start/restart.

### Changed

- Improve performance of the extension, including faster language server response times and reduced memory usage.

- Add support for Ascend-specific language features and extensions.

- Fix many GNU compiler-specific issues and extensions, ensuring better compatibility with GNU C/C++ code.

## [0.4.0]

### Fixed

- **Enter at the end of a `///` (or `//!`) documentation line continues it.** The `onEnterRules` entry for it also
  required non-empty text *after* the cursor, which is never true at the end of the line — the one place a doc comment
  is continued — so nothing was appended. `///<` trailing docs continue as `///<` too, and `/**` still opens the
  next line as ` * `. `test/unit/languageConfiguration.test.mjs` evaluates the rules the way the editor does, and
  the extension-host test presses Enter for real.

### Changed

- The language configuration is read as **JSONC** by the tests (it carries comments, and VS Code reads it with its own
  scanner), so `test/unit/core.test.mjs` no longer fails with `SyntaxError` on the file's `//` comments.
- The README says what the grammar covers — **C++11 through C++26**, static reflection and contracts included — and
  documents CMake's `build_database.json` next to `compile_commands.json`.

## [0.3.0]

Optimize Performance

## [0.2.0]

Many Optimizations and improvements to language support and server handling.

## [0.1.4]

Support UE

## [0.1.3]

Optimize language support

## [0.1.2]

Fix multiplatform issue

## [0.1.1]

### Language

- The extension now ships its own TextMate grammars for `c`, `cpp` and
  `cuda-cpp`: forks of VS Code's MIT-licensed grammars, patched here. The
  patches cover CUDA `kernel<<<...>>>` launch blocks,
  `__launch_bounds__`/`__grid_constant__`/`__cluster_dims__`, C
  `__attribute__`/`__declspec`, and C23 `#embed`/`#elifdef`/`#elifndef`.
- `language-configuration.json` is our own: `#pragma region` / `#region`
  folding, Doxygen and block-comment continuation, preprocessor lines that do
  not inherit indentation, and colorized bracket pairs.
- Headers (`.h`) are C++ again: the extension no longer claims `.h` for C, and
  the language contributions mirror VS Code's file associations.
- `test:unit` tokenises the patched grammars with `vscode-textmate` and
  `vscode-oniguruma` (the tokenizer VS Code itself uses), so a patch that does
  not produce the expected scope fails the suite.

### Fixed

- Opening a `.cu`/`.cuh` document activates the extension again. VS Code derives
  `onLanguage:` events only from the languages an extension *contributes* (`c`,
  `cpp` here); `cuda-cpp` is contributed by VS Code's built-in cpp extension, so
  the client's document selector was never reached. `activationEvents` names both
  CUDA ids explicitly now.
- A `cppls.server.path` supplied by an untrusted workspace is ignored, which is
  what the `untrustedWorkspaces` capability already promised: the bundled server
  is used instead.
- The extension-host suite looked the extension up as `cppls.cppls`; the real id
  is `CppCXY.cppls`, so every assertion in it failed. The suite also covers CUDA
  activation now, and fails when the activation event is removed again.
- Deactivation waits for the language client to stop, so the server receives
  `shutdown`/`exit` instead of being killed with the extension host.

### Packaging

- `npm run vsix` builds the extension and produces `cppls.vsix`
  (`npm run install:local` also installs it), so the packaged artefact can never
  go stale again.
- `engines.vscode` is `^1.138.0`, matching the newest published
  `@types/vscode`. `vsce` refuses to package when the types are newer than the
  declared engine, which silently prevented any `.vsix` from being produced.
- The language client packages moved to `devDependencies`: `dist/extension.js`
  is a self-contained esbuild bundle, so declaring runtime dependencies that are
  absent from the VSIX was misleading.
- `.vscodeignore` now excludes the `.cppls/**` index summaries, logs and
  development tooling; the VSIX holds only the manifest, the bundle, the
  language configuration, the docs and `server/cpp_ls`.
- MIT `LICENSE` added.
- An extension icon (`icon.png`): a single vermilion `C` on near-black. The C is
  the standard core C, C++ and CUDA share; no dialect mark and no `++` decoration.
  Included in the VSIX.
- `npm run verify:bundle` checks the packaged entry point exists, is CommonJS,
  requires `vscode` from the host and actually loads and exports `activate()`.

### Added

- Language client for C and C++ documents, based on `vscode-languageclient` 10.
- Two transports, selected at connect time:
  - spawn `server/cpp_ls` (`.exe` on Windows) and speak LSP over stdio;
  - connect to `127.0.0.1:5009` over TCP when the `CPPLS_DEV` environment
    variable is set, with an automatic fallback to a spawned server when nothing
    is listening.
- Settings: `cppls.server.path`, `cppls.server.launchMode`, `cppls.server.port`,
  `cppls.server.connectTimeout`, `cppls.server.args`, `cppls.trace.server`,
  `cppls.revealOutputChannelOnActivate`.
- Environment variables: `CPPLS_DEV`, `CPPLS_DEV_PORT`, `CPPLS_SERVER_PATH`.
- Commands: restart, stop, show logs, show server info, check development port.
- Status bar indicator showing the active transport and port.
- Log output channel and a separate LSP trace channel.
- Language contribution for `c` and `cpp` (file extensions and language
  configuration for comments, brackets and indentation).
- Build pipeline: `tsc` for type checking and tests, `esbuild` for the shipped
  bundle.
- Tests: `node:test` unit tests, plus extension host tests that register the
  commands and complete a real LSP handshake over TCP against a miniature peer.
- `npm run verify:server` / `scripts/verify-server.mjs`: drives the real
  `server/cpp_ls` over stdio and TCP and reports contract violations, with exit
  code 2 when no binary is present so CI can skip.

### Removed

- The client-side semantic-token integration: the legend check
  (`src/semanticLegend.ts`, `verifyServerLegend`) and the
  `contributes.semanticTokenScopes` mappings. Semantic tokens are the server's
  answer and the editor's styling; the client no longer inspects or overrides
  them.

### Notes on the server contract

Verified against `cpp_ls 0.1.0`:

- `cpp_ls` with no arguments speaks LSP over stdio and completes the handshake,
  `shutdown` and `exit` cleanly.
- `cpp_ls -c tcp --port <n>` listens on TCP and completes the handshake.
- The server's own default port is 5007 while the extension defaults to 5009, so
  `--port 5009` (or a matching setting) is required.
- TCP mode serves a single client and exits when it disconnects; the extension
  probes the port before connecting, so a persistent listener would make the
  development workflow smoother.
- `textDocument/definition` currently answers `null`, and no diagnostics are
  published for a file with a missing include.
