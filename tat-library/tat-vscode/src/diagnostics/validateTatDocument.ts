import * as vscode from "vscode";
import { validateV3Source } from "../../../src/validator/index";
import { convertTatDiagnostic } from "./convertTatDiagnostic";
import { findTatSemanticHints } from "./findTatSemanticHints";

export function validateTatDocument(
  document: vscode.TextDocument,
  collection: vscode.DiagnosticCollection,
): void {
  const result = validateV3Source(document.getText(), { currentFile: document.fileName });
  const diagnostics = result.diagnostics.map((diagnostic) =>
    convertTatDiagnostic(diagnostic, document),
  );

  collection.set(document.uri, [
    ...diagnostics,
    ...findTatSemanticHints(document),
  ]);
}
