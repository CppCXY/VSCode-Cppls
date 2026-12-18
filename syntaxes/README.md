# Grammar notes

The extension ships TextMate grammars for the four language ids. `cpp` and `c` are the baseline; the two device
families add their reserved words over that baseline.

| Language | Construct | Scope |
| --- | --- | --- |
| `cuda-cpp` | `kernel<<<grid, block>>>(...)` | `meta.launch.cuda-cpp` |
| `cuda-cpp` | `__launch_bounds__`, `__grid_constant__`, `__cluster_dims__` | storage modifiers |
| `cuda-cpp` | `#embed`, `#elifdef`, `#elifndef` | preprocessor directives |
| `ascend-cpp` | `__aicore__`, `__global__`, `__host__`, `__device__`, `__gm__`, `__ubuf__`, `__cbuf__`, `__fbuf__`, `__ca__`, `__cb__`, `__cc__` | storage modifiers |
| `ascend-cpp` | rest of syntax | included from `source.cpp` |

Ascend C is C++ with its own AICore qualifiers, so the rest of its syntax comes from `source.cpp`.
