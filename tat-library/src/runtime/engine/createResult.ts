import type { V3RuntimeContext, V3RuntimeResult } from "../context.js";

export function createResult(context: V3RuntimeContext): V3RuntimeResult {
  return {
    status: context.diagnostics.some((diagnostic) => diagnostic.severity === "error") ? "error" : "success",
    bindings: context.bindings,
    graphs: context.graphs,
    bridges: context.bridges,
    networks: context.networks,
    boundaries: context.boundaries,
    protocols: context.protocols,
    boundaryContracts: context.boundaryContracts,
    patterns: context.patterns,
    communicationTrace: context.communicationTrace,
    projections: context.projections,
    events: context.events,
    diagnostics: context.diagnostics,
    exports: context.exports ?? {},
    exportsByDomain: context.exportsByDomain ?? {},
    module: context.module ?? { role: "graph", access: "private", mode: "readonly", capabilities: [] },
  };
}
