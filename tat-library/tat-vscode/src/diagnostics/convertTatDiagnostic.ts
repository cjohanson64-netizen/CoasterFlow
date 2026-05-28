import * as vscode from "vscode";
import type { V3Diagnostic } from "../../../src/validator/validationEngine";
import type { SourceSpan } from "../../../src/diagnostics/sourceSpan";

export function convertTatDiagnostic(
  diagnostic: V3Diagnostic,
  document: vscode.TextDocument,
): vscode.Diagnostic {
  const vscodeDiagnostic = new vscode.Diagnostic(
    toRange(diagnostic.source, document),
    diagnostic.message,
    toSeverity(diagnostic.severity),
  );

  vscodeDiagnostic.source = "TAT v4";
  return vscodeDiagnostic;
}

function toSeverity(severity: V3Diagnostic["severity"]): vscode.DiagnosticSeverity {
  return severity === "warning"
    ? vscode.DiagnosticSeverity.Warning
    : vscode.DiagnosticSeverity.Error;
}

function toRange(source: SourceSpan | undefined, document: vscode.TextDocument): vscode.Range {
  if (!source) {
    const start = new vscode.Position(0, 0);
    const end = document.lineAt(0).range.end;
    return new vscode.Range(start, end);
  }

  const start = document.positionAt(clampOffset(source.start, document));
  const endOffset = source.end > source.start ? source.end : source.start + 1;
  const end = document.positionAt(clampOffset(endOffset, document));

  if (start.isEqual(end)) {
    return document.lineAt(start.line).range;
  }

  return new vscode.Range(start, end);
}

function clampOffset(offset: number, document: vscode.TextDocument): number {
  return Math.max(0, Math.min(offset, document.getText().length));
}
