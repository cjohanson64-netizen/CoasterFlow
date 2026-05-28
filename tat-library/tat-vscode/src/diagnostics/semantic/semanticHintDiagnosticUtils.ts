import * as vscode from "vscode";
import type { SourceSpan } from "../../../../src/diagnostics/sourceSpan";

export function hint(document: vscode.TextDocument, source: SourceSpan | undefined, message: string): vscode.Diagnostic {
  const diagnostic = new vscode.Diagnostic(toRange(source, document), message, vscode.DiagnosticSeverity.Hint);
  diagnostic.source = "tat";
  diagnostic.tags = [vscode.DiagnosticTag.Unnecessary];
  return diagnostic;
}

export function warning(document: vscode.TextDocument, source: SourceSpan | undefined, message: string): vscode.Diagnostic {
  const diagnostic = new vscode.Diagnostic(toRange(source, document), message, vscode.DiagnosticSeverity.Warning);
  diagnostic.source = "tat";
  return diagnostic;
}

export function error(document: vscode.TextDocument, source: SourceSpan | undefined, message: string): vscode.Diagnostic {
  const diagnostic = new vscode.Diagnostic(toRange(source, document), message, vscode.DiagnosticSeverity.Error);
  diagnostic.source = "tat";
  return diagnostic;
}

export function toRange(source: SourceSpan | undefined, document: vscode.TextDocument): vscode.Range {
  if (!source) {
    const start = new vscode.Position(0, 0);
    const end = document.lineAt(0).range.end;
    return new vscode.Range(start, end);
  }
  const start = document.positionAt(clampOffset(source.start, document));
  const endOffset = source.end > source.start ? source.end : source.start + 1;
  const end = document.positionAt(clampOffset(endOffset, document));
  return start.isEqual(end) ? document.lineAt(start.line).range : new vscode.Range(start, end);
}

export function clampOffset(offset: number, document: vscode.TextDocument): number {
  return Math.max(0, Math.min(offset, document.getText().length));
}

export function dedupeDiagnostics(diagnostics: vscode.Diagnostic[]): vscode.Diagnostic[] {
  const seen = new Set<string>();
  return diagnostics.filter((diagnostic) => {
    const key = `${diagnostic.message}:${diagnostic.range.start.line}:${diagnostic.range.start.character}:${diagnostic.severity}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
