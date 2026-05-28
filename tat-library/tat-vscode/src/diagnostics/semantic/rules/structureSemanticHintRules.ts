import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import type { SemanticIndex } from "../semanticHintTypes";
import { error, hint, warning } from "../semanticHintDiagnosticUtils";
import { collectExportsFromFile, collectWorkspaceImportedSymbols } from "../semanticHintWorkspace";
import {
  allEdges,
  allSeededNodes,
  boundaryMap,
  isDeclaredNodeOrImport,
  isGraphLike,
  isInertSeededNode,
  isPatternParamTarget,
  isReferencedAfterDeclaration,
  unusedMessage,
} from "../semanticHintRuleUtils";

export function ruleUnresolvedImportExport(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const currentDir = path.dirname(document.uri.fsPath);
  for (const importInfo of index.imports) {
    const resolved = path.resolve(currentDir, importInfo.from);
    if (!fs.existsSync(resolved)) {
      diagnostics.push(error(document, importInfo.fromSource, `Import source "${importInfo.from}" could not be resolved.`));
      continue;
    }

    const exported = collectExportsFromFile(resolved);
    if (!exported) continue;
    for (const imported of importInfo.imports) {
      if (exported.has(imported.name)) continue;
      diagnostics.push(error(document, imported.source, `Imported symbol "${imported.name}" is not exported by "${importInfo.from}".`));
    }
  }
  return diagnostics;
}

export function ruleUnusedExport(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  if (index.exports.length === 0) return [];
  const imported = collectWorkspaceImportedSymbols(document.uri.fsPath);
  return index.exports
    .filter((item) => !imported.has(item.name))
    .map((item) => hint(document, item.source, `Exported symbol "${item.name}" is not imported anywhere in the workspace.`));
}

export function ruleProjectionSourceInvalid(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const projection of index.projectionUses) {
    const declaration = index.declarations.get(projection.sourceName);
    if (!declaration) {
      diagnostics.push(error(document, projection.source, `Projection source "${projection.sourceName}" is not declared.`));
      continue;
    }

    const expectedDomain = projection.domain;
    if (expectedDomain === "graph" && !isGraphLike(declaration)) {
      diagnostics.push(error(document, projection.source, `Projection source "${projection.sourceName}" is a ${declaration.kind}, but @project(graph) expects a graph-like source.`));
    }
    if (expectedDomain === "network" && declaration.kind !== "network" && declaration.kind !== "import") {
      diagnostics.push(error(document, projection.source, `Projection source "${projection.sourceName}" is a ${declaration.kind}, but @project(network) expects a network-like source.`));
    }
  }
  return diagnostics;
}

export function ruleUnusedDerivedValue(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const declaration of index.declarations.values()) {
    if (declaration.kind !== "derive") continue;
    if (isReferencedAfterDeclaration(declaration, index.references)) continue;
    diagnostics.push(hint(document, declaration.nameSource, `Derived value "${declaration.name}" is never used.`));
  }
  return diagnostics;
}


export function ruleSeedRootNotInSeededNodes(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const seed of index.graphSeeds) {
    for (const [rootName, occurrences] of seed.rootNodes) {
      if (seed.explicitSeededNodes.has(rootName)) continue;
      diagnostics.push(error(document, occurrences[0], `Graph "${seed.name ?? "<anonymous>"}" uses root "${rootName}", but "${rootName}" is not seeded as a node.`));
    }
  }
  return diagnostics;
}

export function ruleDuplicateSemanticBindings(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  return index.duplicateDeclarations.map((duplicate) =>
    error(document, duplicate.duplicate, `Semantic symbol "${duplicate.name}" is declared more than once.`),
  );
}

export function ruleEdgeReferencesUndeclaredNode(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const edge of allEdges(index)) {
    for (const participant of [
      { name: edge.from, source: edge.fromSource },
      { name: edge.to, source: edge.toSource },
    ]) {
      if (!participant.name || isDeclaredNodeOrImport(participant.name, index)) continue;
      const key = `${edge.name ?? "<inline>"}:${participant.name}:${participant.source?.start ?? 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      diagnostics.push(error(document, participant.source, `Edge "${edge.name ?? "<inline>"}" references undeclared node "${participant.name}".`));
    }
  }
  return diagnostics;
}

export function ruleSeedNodeReferencesUndeclaredNode(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const seed of index.graphSeeds) {
    for (const [nodeName, occurrences] of seed.explicitSeededNodes) {
      if (isDeclaredNodeOrImport(nodeName, index)) continue;
      occurrences.forEach((source) => diagnostics.push(error(document, source, `Seed for graph "${seed.name ?? "<anonymous>"}" references undeclared node "${nodeName}".`)));
    }
  }
  return diagnostics;
}

export function ruleSeedEdgeReferencesUndeclaredEdge(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const seed of index.graphSeeds) {
    for (const [edgeName, occurrences] of seed.seededEdgeRefs) {
      if (index.edges.has(edgeName) || index.declarations.get(edgeName)?.kind === "import") continue;
      occurrences.forEach((source) => diagnostics.push(error(document, source, `Seed for graph "${seed.name ?? "<anonymous>"}" references undeclared edge "${edgeName}".`)));
    }
  }
  return diagnostics;
}

export function ruleSeedStateMetaReferencesUnseededNode(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const seed of index.graphSeeds) {
    for (const scoped of [...seed.statePaths, ...seed.metaPaths]) {
      if (seed.explicitSeededNodes.has(scoped.target)) continue;
      const key = `${seed.name}:${scoped.target}:${scoped.key}:${scoped.source?.start ?? 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      diagnostics.push(error(document, scoped.source, `Seed state/meta references "${scoped.target}", but "${scoped.target}" is not seeded in graph "${seed.name ?? "<anonymous>"}".`));
    }
  }
  return diagnostics;
}

export function ruleStateMetaAssignedToUndeclaredNode(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const scoped of [...index.statePathDeclarations, ...index.metaPathDeclarations]) {
    if (isDeclaredNodeOrImport(scoped.target, index)) continue;
    const key = `${scoped.target}.${scoped.key}:${scoped.source?.start ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(error(document, scoped.source, `State/meta assignment "${scoped.target}.${scoped.key}" references undeclared node "${scoped.target}".`));
  }
  return diagnostics;
}

export function ruleRelationLabelDeclaredAsNode(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const edge of allEdges(index)) {
    if (!edge.relation) continue;
    const declaration = index.declarations.get(edge.relation);
    if (declaration?.kind !== "node") continue;
    const key = `${edge.relation}:${edge.relationSource?.start ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(warning(document, edge.relationSource, `Relation label "${edge.relation}" is also declared as a node. This is valid but may be semantically ambiguous.`));
  }
  return diagnostics;
}

export function ruleQueryRelationUnknown(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const knownRelations = new Set(allEdges(index).map((edge) => edge.relation).filter((relation): relation is string => Boolean(relation)));
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const query of index.queryRelations) {
    if (knownRelations.has(query.relation)) continue;
    const key = `${query.relation}:${query.source?.start ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(warning(document, query.source, `Query relation "${query.relation}" does not match any known edge relation.`));
  }
  return diagnostics;
}

export function ruleStateMetaDomainMismatch(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const use of index.stateUses) {
    const key = `${use.target}.${use.key}`;
    if (index.stateInitializations.has(key) || !index.metaDeclarations.has(key)) continue;
    const diagKey = `state:${key}:${use.source?.start ?? 0}`;
    if (seen.has(diagKey)) continue;
    seen.add(diagKey);
    diagnostics.push(error(document, use.source, `"${key}" is used as state, but it is declared as meta.`));
  }
  for (const declaration of index.statePathDeclarations) {
    const key = `${declaration.target}.${declaration.key}`;
    if (!index.metaDeclarations.has(key)) continue;
    const diagKey = `state-decl:${key}:${declaration.source?.start ?? 0}`;
    if (seen.has(diagKey)) continue;
    seen.add(diagKey);
    diagnostics.push(error(document, declaration.source, `"${key}" is assigned as state, but it is already declared as meta.`));
  }
  for (const query of index.metaQueries) {
    const key = `${query.target}.${query.key}`;
    if (index.metaDeclarations.has(key) || !index.stateInitializations.has(key)) continue;
    const diagKey = `meta:${key}:${query.source?.start ?? 0}`;
    if (seen.has(diagKey)) continue;
    seen.add(diagKey);
    diagnostics.push(error(document, query.source, `"${key}" is queried as meta, but it is declared as state.`));
  }
  for (const declaration of index.metaPathDeclarations) {
    const key = `${declaration.target}.${declaration.key}`;
    if (!index.stateInitializations.has(key)) continue;
    const diagKey = `meta-decl:${key}:${declaration.source?.start ?? 0}`;
    if (seen.has(diagKey)) continue;
    seen.add(diagKey);
    diagnostics.push(error(document, declaration.source, `"${key}" is assigned as meta, but it is already declared as state.`));
  }
  return diagnostics;
}
