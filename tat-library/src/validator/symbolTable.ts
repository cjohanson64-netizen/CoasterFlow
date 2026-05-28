import type { BindingNode, BoundaryDeclarationNode, PatternDeclarationNode, TatNode } from "../ast/nodes.js";
import { getFirstIdentifierArg } from "./utils/astUtils.js";
import type { V3Diagnostic, V3SymbolKind, V3SymbolTable } from "./validationTypes.js";

export function addPatternSymbol(
  node: PatternDeclarationNode,
  symbols: V3SymbolTable,
  diagnostics: V3Diagnostic[],
): void {
  const name = node.name.name;

  if (symbols.has(name)) {
    diagnostics.push({
      severity: "error",
      message: `Duplicate semantic binding "${name}".`,
      source: node.name.source,
    });
    return;
  }

  symbols.set(name, {
    name,
    symbolKind: "pattern",
    node: node as never,
    scope: "module",
  });
}

export function addBoundarySymbol(
  node: BoundaryDeclarationNode,
  symbols: V3SymbolTable,
  diagnostics: V3Diagnostic[],
): void {
  const name = node.name.name;

  if (symbols.has(name)) {
    diagnostics.push({
      severity: "error",
      message: `Duplicate semantic binding "${name}".`,
      source: node.name.source,
    });
    return;
  }

  symbols.set(name, {
    name,
    symbolKind: "boundary",
    node: node as never,
    scope: "module",
  });
}

export function addBindingSymbol(
  node: BindingNode,
  symbols: V3SymbolTable,
  diagnostics: V3Diagnostic[],
): void {
  const name = node.name.name;

  if (symbols.has(name)) {
    diagnostics.push({
      severity: "error",
      message: `Duplicate semantic binding "${name}".`,
      source: node.name.source,
    });
    return;
  }

  symbols.set(name, {
    name,
    symbolKind: inferSymbolKind(node.value),
    node,
    scope: "module",
  });
}

function inferSymbolKind(value: TatNode): V3SymbolKind {
  if (value.kind === "NodeDefinition") return "node";
  if (value.kind === "BoundaryDeclaration") return "boundary";
  if (value.kind === "Relationship" && value.relationshipKind === "edge") return "edge";

  if (value.kind === "Directive") {
    if (value.name === "action") return "action";
    if (value.name === "project") return "projection";
    if (value.name === "seed") return getFirstIdentifierArg(value) === "network" ? "network" : "graph";
    if (value.name === "traverse") return "traversal";
    if (value.name === "match") return "match";
    return "value";
  }

  if (value.kind === "Expression" || value.kind === "Literal" || value.kind === "Array") {
    return "value";
  }

  return "unknown";
}
