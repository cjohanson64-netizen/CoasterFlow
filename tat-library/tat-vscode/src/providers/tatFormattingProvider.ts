import * as vscode from "vscode";

export function createTatFormattingProvider(): vscode.DocumentFormattingEditProvider {
  return {
    provideDocumentFormattingEdits(document) {
      const original = document.getText();
      const formatted = formatTatText(original);
      if (formatted === original) return [];
      const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(original.length));
      return [vscode.TextEdit.replace(fullRange, formatted)];
    },
  };
}

function formatTatText(text: string): string {
  const lines = text.split(/\r?\n/).map(formatLine);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

function formatLine(line: string): string {
  let next = line.replace(/<node\{/g, "<node {");
  next = next.replace(/\s+$/g, "");
  next = formatModuleDeclaration(next);
  next = formatPipelineOperatorSpacing(next);
  next = formatBoundarySpacing(next);
  return next;
}

function formatModuleDeclaration(line: string): string {
  return line.replace(/^\s*MODULE\s*:::\s*<\s*(\w+)\s*>\s*$/, "MODULE ::: <$1>");
}

function formatPipelineOperatorSpacing(line: string): string {
  return line.replace(/\s*(->|\?>|<>|<-)\s*/g, " $1 ").replace(/^\s+(->|\?>|<>|<-)/, "  $1");
}

function formatBoundarySpacing(line: string): string {
  return line.replace(/\s*:\/\s*\{/g, " :/ {");
}
