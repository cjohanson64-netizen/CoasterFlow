export const moduleRoles = ["graph", "network", "pattern", "projection", "boundary"] as const;
export const moduleAccessValues = ["private", "internal", "public"] as const;
export const moduleModeValues = ["readonly", "mutable"] as const;

/**
 * Current canonical v4.1 directive names.
 *
 * Important: domain-specific directive forms use directive arguments, not dotted
 * directive names. For example, use @graft(edge), @query(state), and
 * @derive(value), not @graft.edge, @query.state, or @derive.value.
 */
export const directiveNames = [
  "@seed",
  "@graft",
  "@prune",
  "@update",
  "@query",
  "@derive",
  "@select",
  "@weigh",
  "@match",
  "@traverse",
  "@path",
  "@repeat",
  "@compose",
  "@project",
  "@import",
  "@export",
  "@inject",
  "@action",
  "@apply",
  "@who",
  "@what",
  "@where",
  "@when",
  "@why",
  "@how",
] as const;

export const importExportDomains = [
  "graph",
  "network",
  "pattern",
  "projection",
  "boundary",
  "protocol",
  "channel",
  "node",
  "edge",
  "state",
  "meta",
  "value",
  "path",
] as const;

export const seedDomains = ["graph", "network"] as const;
export const graftDomains = ["node", "edge", "state", "meta", "graph", "network"] as const;
export const pruneDomains = graftDomains;
export const updateDomains = ["node", "edge", "state", "meta", "network"] as const;
export const queryDomains = ["edge", "state", "meta"] as const;
export const deriveDomains = importExportDomains;
export const matchSelectRepeatWhenDomains = importExportDomains;
export const weighDomains = ["network", "graph", "node", "edge", "state", "meta", "path", "value", "pattern", "projection", "boundary"] as const;
export const traverseDomains = ["graph", "network"] as const;
export const projectDomains = ["graph", "network"] as const;

export const roleDescriptions: Record<string, string> = {
  graph: "Defines semantic entities, relationships, state, meta, and graph construction.",
  network: "Composes graphs into a larger semantic system.",
  pattern: "Defines reusable side-effect-free semantic interpretation bundles.",
  projection: "Defines reusable semantic views over graphs, networks, or pattern results.",
  boundary: "Defines communication contracts between semantic domains.",
};

export const directiveDescriptions: Record<string, string> = {
  "@seed": "Creates a graph or network seed from authored semantic material. Example: @seed(graph) { ... }.",
  "@graft": "Adds semantic structure, state, meta, nodes, edges, graphs, or networks to the active graph. Example: @graft(edge) { edge1: { a : relatesTo : b } }.",
  "@prune": "Removes semantic structure or state from the active graph.",
  "@update": "Updates existing scoped semantic state/meta/node/edge/network values using assignment entries.",
  "@query": "Reads edge/state/meta truth and returns a semantic condition result. Example: @query(state) { target: node1, key: status, value: true }.",
  "@weigh": "Ranks semantic candidates by derived factor values and returns percentage-based semantic weight. Example: @weigh(node) { options: [...], factors: [@derive(value) { node.score }] }.",
  "@derive": "Computes a side-effect-free semantic value from existing graph meaning.",
  "@select": "Selects a constrained semantic workset; selection results should remain collections.",
  "@match": "Matches semantic graph structures or values.",
  "@traverse": "Traverses graph or network relationships.",
  "@path": "Finds or evaluates semantic paths in a graph.",
  "@repeat": "Repeats semantic evaluation over a collection or pattern result.",
  "@compose": "Composes graphs or semantic modules into a larger network.",
  "@project": "Exposes graph or network meaning as an inspectable/renderable semantic view. Example: @project(graph) { format: graph }.",
  "@import": "Imports exported semantic material from another TAT module.",
  "@export": "Exports semantic material from the current TAT module.",
  "@inject": "Injects external/runtime-generated TAT source into an allowed semantic flow.",
  "@when": "Temporal interrogative: explains when an event or semantic result occurred. Event-listener @when(domain) is retired in V4.2.",
  "@action": "Defines or invokes reusable semantic behavior.",
  "@apply": "Applies an action or semantic operation to the current graph/session.",
  "@who": "Projects actor/subject explanation. Use in projection flow with <>.",
  "@what": "Projects event or semantic object explanation. Use in projection flow with <>.",
  "@where": "Location/route interrogative: explains where meaning occurred or traveled through graph/network/boundary space.",
  "@why": "Projects causal explanation. Use in projection flow with <>.",
  "@how": "Projects provenance or causal traversal, optionally with depth. Use in projection flow with <>.",
};

export const operatorDescriptions: Record<string, string> = {
  ":::": "Declares high-level semantic participation. At module level: MODULE ::: <role>.",
  "->": "Internal semantic execution flow; sends the current graph/result into the next operation.",
  "?>": "Semantic gate; runs the next pipeline step only when the query/condition passes.",
  "<>": "Projection flow; exposes semantic meaning through a projection operation.",
  "<-": "External injection flow; brings runtime-generated semantics into TAT.",
  ":/": "Boundary declaration surface for semantic communication contracts.",
  "::/": "Conditional boundary-to-boundary communication contract.",
  "./": "Emit semantic meaning through a boundary from a communication surface.",
  "../": "Receive semantic meaning across a boundary into a communication surface.",
  "$/": "Communication surface prefix, such as $/graph(myGraph).",
  ":=": "Binds a name to the evaluated result of a semantic operation/expression.",
};
