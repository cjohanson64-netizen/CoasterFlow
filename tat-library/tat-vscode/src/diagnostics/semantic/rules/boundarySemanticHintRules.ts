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

export function ruleBoundaryExposedUnhandled(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const boundary of index.boundaries) {
    for (const channel of boundary.exposes) {
      if (index.receiveChannels.has(channel.name)) continue;
      diagnostics.push(hint(document, channel.source, `Boundary channel "${channel.name}" is exposed but has no cross-boundary receiver.`));
    }
  }
  return diagnostics;
}

export function ruleBoundaryListensUnfed(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const exposed = new Set(index.boundaries.flatMap((boundary) => boundary.exposes.map((channel) => channel.name)));
  const diagnostics: vscode.Diagnostic[] = [];
  for (const boundary of index.boundaries) {
    for (const channel of boundary.listens) {
      if (exposed.has(channel.name)) continue;
      diagnostics.push(hint(document, channel.source, `Boundary listens for "${channel.name}", but no boundary exposes that channel.`));
    }
  }
  return diagnostics;
}

export function ruleCommunicationSurfaceUndeclared(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const statement of index.communicationStatements) {
    if (statement.endpointDomain !== "graph" && statement.endpointDomain !== "network") continue;
    for (const target of statement.endpointTargets) {
      const declaration = index.declarations.get(target.name);
      const expectedKind = statement.endpointDomain === "graph" ? "graph" : "network";
      if (declaration && (declaration.kind === expectedKind || declaration.kind === "import")) continue;
      diagnostics.push(error(document, target.source, `Communication surface references ${statement.endpointDomain} "${target.name}", but it is not declared or imported.`));
    }
  }
  return diagnostics;
}

export function ruleCommunicationBoundarySurfaceMismatch(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const boundaries = boundaryMap(index);
  for (const statement of index.communicationStatements) {
    if (!statement.boundary || statement.endpointTargets.length === 0) continue;
    const boundary = boundaries.get(statement.boundary.name);
    if (!boundary) continue;
    const allowed = new Set([
      ...(statement.endpointDomain === "graph" ? boundary.graphs : []),
      ...(statement.endpointDomain === "network" ? boundary.networks : []),
    ].map((item) => item.name));
    if (allowed.size === 0) continue;
    for (const target of statement.endpointTargets) {
      if (allowed.has(target.name)) continue;
      const kind = statement.direction === "emit" ? "emission" : "receiver";
      diagnostics.push(error(document, target.source, `Boundary "${boundary.name}" does not include ${statement.endpointDomain} "${target.name}" used by this ${kind} surface.`));
    }
  }
  return diagnostics;
}

export function ruleReceiverFromBoundaryUndeclared(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const boundaries = boundaryMap(index);
  for (const statement of index.communicationStatements) {
    if (statement.direction !== "receive" || !statement.fromBoundary) continue;
    if (boundaries.has(statement.fromBoundary.name)) continue;
    diagnostics.push(error(document, statement.fromBoundary.source, `Receiver references source boundary "${statement.fromBoundary.name}", but it is not declared.`));
  }
  return diagnostics;
}

export function ruleBoundaryConfigReferencesMissingGraphNetwork(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const boundary of index.boundaries) {
    for (const graph of boundary.graphs) {
      const declaration = index.declarations.get(graph.name);
      if (declaration && (declaration.kind === "graph" || declaration.kind === "import")) continue;
      diagnostics.push(error(document, graph.source, `Boundary "${boundary.name}" references graph "${graph.name}", but it is not declared or imported.`));
    }
    for (const network of boundary.networks) {
      const declaration = index.declarations.get(network.name);
      if (declaration && (declaration.kind === "network" || declaration.kind === "import")) continue;
      diagnostics.push(error(document, network.source, `Boundary "${boundary.name}" references network "${network.name}", but it is not declared or imported.`));
    }
  }
  return diagnostics;
}
