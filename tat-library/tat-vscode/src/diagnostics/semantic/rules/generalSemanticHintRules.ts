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

export function ruleUnusedSymbols(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const exportedNames = new Set(index.exports.map((entry) => entry.name));
  const diagnostics: vscode.Diagnostic[] = [];
  for (const declaration of index.declarations.values()) {
    if (!["node", "import", "binding"].includes(declaration.kind)) continue;
    if (exportedNames.has(declaration.name)) continue;
    if (isReferencedAfterDeclaration(declaration, index.references)) continue;
    diagnostics.push(hint(document, declaration.nameSource, unusedMessage(declaration)));
  }
  return diagnostics;
}

export function ruleInertSeededNodes(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const seed of index.graphSeeds) {
    for (const [name, occurrences] of seed.seededNodes) {
      const declaration = index.declarations.get(name);
      if (!declaration || declaration.kind !== "node") continue;
      if (!isInertSeededNode(name, declaration, seed)) continue;
      const preferred = occurrences.length > 0 ? occurrences : seed.rootNodes.get(name) ?? [declaration.nameSource];
      preferred.forEach((source) => diagnostics.push(hint(
        document,
        source,
        `Seeded node "${name}" has no edge, state, or meta participation.`,
      )));
    }
  }
  return diagnostics;
}

export function ruleSeededEdgeMissingNode(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const seed of index.graphSeeds) {
    for (const [edgeName, occurrences] of seed.seededEdgeRefs) {
      const edge = index.edges.get(edgeName);
      if (!edge) continue;
      [
        { name: edge.from, source: edge.fromSource },
        { name: edge.to, source: edge.toSource },
      ].forEach((participant) => {
        if (!participant.name || seed.seededNodes.has(participant.name)) return;
        diagnostics.push(error(
          document,
          participant.source ?? occurrences[0],
          `Edge "${edgeName}" references node "${participant.name}", but "${participant.name}" is not seeded in graph "${seed.name ?? "<anonymous>"}".`,
        ));
      });
    }

    for (const edge of seed.inlineEdges) {
      [
        { name: edge.from, source: edge.fromSource },
        { name: edge.to, source: edge.toSource },
      ].forEach((participant) => {
        if (!participant.name || seed.seededNodes.has(participant.name)) return;
        diagnostics.push(error(
          document,
          participant.source,
          `Inline edge references node "${participant.name}", but "${participant.name}" is not seeded in graph "${seed.name ?? "<anonymous>"}".`,
        ));
      });
    }
  }
  return diagnostics;
}

export function ruleDeclaredEdgeUnused(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const edge of index.edges.values()) {
    if (!edge.name) continue;
    if (edge.grafted || edge.seededInGraphs.size > 0) continue;
    diagnostics.push(hint(document, edge.source, `Edge "${edge.name}" is declared but never seeded or grafted.`));
  }
  return diagnostics;
}

export function ruleIsolatedSeededNode(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const seed of index.graphSeeds) {
    for (const [name, occurrences] of seed.seededNodes) {
      const declaration = index.declarations.get(name);
      if (!declaration || declaration.kind !== "node") continue;
      if (isInertSeededNode(name, declaration, seed)) continue;
      const hasStateOrMeta = Boolean(declaration.hasLiteralState || declaration.hasLiteralMeta || seed.stateNodes.has(name) || seed.metaNodes.has(name));
      if (!hasStateOrMeta || seed.edgeNodes.has(name)) continue;
      const source = occurrences[0] ?? declaration.nameSource;
      diagnostics.push(hint(document, source, `Seeded node "${name}" has state/meta but no edge participation.`));
    }
  }
  return diagnostics;
}

export function ruleUninitializedStatePath(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const use of index.stateUses) {
    const key = `${use.target}.${use.key}`;
    if (isPatternParamTarget(use.target, use.source, index)) continue;
    if (index.stateInitializations.has(key) || seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(error(document, use.source, `State "${key}" is read or updated but does not appear to be initialized.`));
  }
  return diagnostics;
}

export function ruleUndeclaredMetaQuery(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const query of index.metaQueries) {
    const key = `${query.target}.${query.key}`;
    if (isPatternParamTarget(query.target, query.source, index)) continue;
    if (index.metaDeclarations.has(key) || seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(error(document, query.source, `Meta "${key}" is queried but does not appear to be declared.`));
  }
  return diagnostics;
}

export function ruleUnusedAction(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const used = new Set([...index.actionInvocations.map((item) => item.name), ...index.actionExposures.map((item) => item.name)]);
  const diagnostics: vscode.Diagnostic[] = [];
  for (const declaration of index.declarations.values()) {
    if (declaration.kind !== "action") continue;
    if (used.has(declaration.name)) continue;
    diagnostics.push(hint(document, declaration.nameSource, `Action "${declaration.name}" is declared but never invoked or exposed.`));
  }
  return diagnostics;
}

export function ruleMutationTargetMissing(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const seededNodes = allSeededNodes(index);
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const mutation of index.mutationTargets) {
    if (isPatternParamTarget(mutation.target, mutation.source, index)) continue;
    if (seededNodes.has(mutation.target) || !index.declarations.has(mutation.target)) continue;
    const key = `${mutation.actionName ?? "<unknown>"}:${mutation.target}:${mutation.source?.start ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(error(
      document,
      mutation.source,
      `Action "${mutation.actionName ?? "<unknown>"}" mutates "${mutation.target}", but "${mutation.target}" is not seeded in the graph.`,
    ));
  }
  return diagnostics;
}

export function ruleQueryTargetMissing(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const seededNodes = allSeededNodes(index);
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const query of index.queryTargets) {
    if (isPatternParamTarget(query.target, query.source, index)) continue;
    if (seededNodes.has(query.target) || !index.declarations.has(query.target)) continue;
    const key = `${query.target}:${query.source?.start ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(error(document, query.source, `Query references "${query.target}", but it is not present in the graph.`));
  }
  return diagnostics;
}
