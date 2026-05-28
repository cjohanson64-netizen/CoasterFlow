import * as vscode from "vscode";
import type { ProgramNode } from "../../../src/ast/nodes";
import { parseV3Program } from "../../../src/parser/index";
import { buildSemanticIndex } from "./semantic/semanticIndexBuilder";
import { dedupeDiagnostics } from "./semantic/semanticHintDiagnosticUtils";
import {
  ruleDeclaredEdgeUnused,
  ruleInertSeededNodes,
  ruleIsolatedSeededNode,
  ruleMutationTargetMissing,
  ruleQueryTargetMissing,
  ruleSeededEdgeMissingNode,
  ruleUndeclaredMetaQuery,
  ruleUninitializedStatePath,
  ruleUnusedAction,
  ruleUnusedSymbols,
} from "./semantic/rules/generalSemanticHintRules";
import {
  ruleDuplicateSemanticBindings,
  ruleEdgeReferencesUndeclaredNode,
  ruleProjectionSourceInvalid,
  ruleQueryRelationUnknown,
  ruleRelationLabelDeclaredAsNode,
  ruleSeedEdgeReferencesUndeclaredEdge,
  ruleSeedNodeReferencesUndeclaredNode,
  ruleSeedRootNotInSeededNodes,
  ruleSeedStateMetaReferencesUnseededNode,
  ruleStateMetaAssignedToUndeclaredNode,
  ruleStateMetaDomainMismatch,
  ruleUnresolvedImportExport,
  ruleUnusedDerivedValue,
  ruleUnusedExport,
} from "./semantic/rules/structureSemanticHintRules";
import {
  ruleBoundaryConfigReferencesMissingGraphNetwork,
  ruleBoundaryExposedUnhandled,
  ruleBoundaryListensUnfed,
  ruleCommunicationBoundarySurfaceMismatch,
  ruleCommunicationSurfaceUndeclared,
  ruleReceiverFromBoundaryUndeclared,
} from "./semantic/rules/boundarySemanticHintRules";
import { rulePatternDiagnostics } from "./semantic/rules/patternSemanticHintRules";

export function findTatSemanticHints(document: vscode.TextDocument): vscode.Diagnostic[] {
  let program: ProgramNode;
  try {
    program = parseV3Program(document.getText());
  } catch {
    return [];
  }

  const index = buildSemanticIndex(program);
  const diagnostics: vscode.Diagnostic[] = [
    ...ruleUnusedSymbols(document, index),
    ...ruleInertSeededNodes(document, index),
    ...ruleSeededEdgeMissingNode(document, index),
    ...ruleDeclaredEdgeUnused(document, index),
    ...ruleIsolatedSeededNode(document, index),
    ...ruleUninitializedStatePath(document, index),
    ...ruleUndeclaredMetaQuery(document, index),
    ...ruleUnusedAction(document, index),
    ...ruleMutationTargetMissing(document, index),
    ...ruleQueryTargetMissing(document, index),
    ...ruleBoundaryExposedUnhandled(document, index),
    ...ruleBoundaryListensUnfed(document, index),
    ...ruleUnresolvedImportExport(document, index),
    ...ruleUnusedExport(document, index),
    ...ruleProjectionSourceInvalid(document, index),
    ...ruleUnusedDerivedValue(document, index),
    ...ruleSeedRootNotInSeededNodes(document, index),
    ...ruleDuplicateSemanticBindings(document, index),
    ...ruleEdgeReferencesUndeclaredNode(document, index),
    ...ruleSeedNodeReferencesUndeclaredNode(document, index),
    ...ruleSeedEdgeReferencesUndeclaredEdge(document, index),
    ...ruleSeedStateMetaReferencesUnseededNode(document, index),
    ...ruleStateMetaAssignedToUndeclaredNode(document, index),
    ...ruleRelationLabelDeclaredAsNode(document, index),
    ...ruleQueryRelationUnknown(document, index),
    ...ruleStateMetaDomainMismatch(document, index),
    ...ruleCommunicationSurfaceUndeclared(document, index),
    ...ruleCommunicationBoundarySurfaceMismatch(document, index),
    ...ruleReceiverFromBoundaryUndeclared(document, index),
    ...ruleBoundaryConfigReferencesMissingGraphNetwork(document, index),
    ...rulePatternDiagnostics(document, index),
  ];

  return dedupeDiagnostics(diagnostics);
}
