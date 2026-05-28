# TAT v4.1 Module Identity Spec

TAT v4.1 adds explicit module identity at the file level.

## Required module declaration

Every `.tat` file must begin with a module declaration as the first non-comment statement:

```tat
MODULE ::: <graph>
```

Allowed roles:

```tat
MODULE ::: <graph>
MODULE ::: <network>
MODULE ::: <pattern>
MODULE ::: <projection>
MODULE ::: <boundary>
```

`MODULE ::: <role>` is module metadata. It does not create a graph node or mutate runtime graph state.

## `:::` semantic meaning

`:::` declares high-level semantic participation.

At module level:

```tat
MODULE ::: <projection>
```

means the file participates as a projection module.

## File naming convention

Every TAT module file should use:

```txt
<module-name>.<role>.tat
```

The module name uses kebab-case. The filename role must match the `MODULE` declaration.

Examples:

```txt
character.graph.tat
combat.network.tat
skill-status.pattern.tat
character-card.projection.tat
combat-events.boundary.tat
```

A mismatch is a validation error:

```txt
File role mismatch: filename declares graph, but MODULE declares projection.
```

A non-conforming filename is reported during validation when `currentFile` is provided.

## Projection as a first-class domain

`projection` is now a valid import/export domain:

```tat
@import(projection) {
  from: "./character-card.projection.tat",
  imports: [characterCard],
}

@export(projection) {
  exports: [characterCard],
}
```

This does not change `@project(graph)` or `@project(network)`. In those cases, the domain argument still identifies the source being projected.

## Network symbol kind

Bindings created with `@seed(network)` now infer the symbol kind `network` instead of generic `value`.
