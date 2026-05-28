# TAT v4.1 Module Role Lint Rules

TAT v4.1 adds role-aware yellow lint warnings. These diagnostics do not mean the file is invalid. They mean the module is valid TAT, but its semantic responsibility is becoming unclear for its declared role.

## Implemented warnings

| Rule | Role | Message focus |
|---|---|---|
| `pattern_contains_mutation` | `<pattern>` | Pattern modules should stay side-effect-free. |
| `projection_contains_mutation` | `<projection>` | Projection modules should expose views, not build or mutate graph structure. |
| `boundary_missing_contract` | `<boundary>` | Boundary modules should declare communication surfaces or routing contracts. |
| `graph_contains_boundary_contract` | `<graph>` | Graph modules should move communication contracts to `.boundary.tat` modules. |
| `network_has_large_local_graph_construction` | `<network>` | Network modules should usually compose graph modules instead of owning large local graph construction. |
| `module_role_responsibility_spread` | Any | A module is mixing too many semantic responsibilities. |

## Validity behavior

`V3ValidationResult.valid` is now based on red errors only:

```txt
valid = no diagnostics with severity "error"
```

Warnings remain available in `diagnostics`, but they do not make the module invalid.
