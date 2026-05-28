import * as vscode from "vscode";

const declarationPatterns = [
  /^\s*([A-Za-z_]\w*)\s*:=/gm,
  /^\s*([A-Za-z_]\w*)\s*:\/\s*\{/gm,
];

export function createTatDefinitionProvider(): vscode.DefinitionProvider & vscode.ReferenceProvider {
  return {
    provideDefinition(document, position) {
      const word = wordAt(document, position);
      if (!word) return undefined;
      const definition = findDefinition(document, word);
      return definition ? new vscode.Location(document.uri, definition) : undefined;
    },

    provideReferences(document, position, _context) {
      const word = wordAt(document, position);
      if (!word) return [];
      return findReferences(document, word).map((range) => new vscode.Location(document.uri, range));
    },
  };
}

function wordAt(document: vscode.TextDocument, position: vscode.Position): string | undefined {
  const range = document.getWordRangeAtPosition(position, /[A-Za-z_]\w*/);
  return range ? document.getText(range) : undefined;
}

function findDefinition(document: vscode.TextDocument, word: string): vscode.Range | undefined {
  const text = document.getText();
  for (const pattern of declarationPatterns) {
    for (const match of text.matchAll(pattern)) {
      if (match[1] !== word) continue;
      const start = (match.index ?? 0) + match[0].indexOf(word);
      return new vscode.Range(document.positionAt(start), document.positionAt(start + word.length));
    }
  }
  return undefined;
}

function findReferences(document: vscode.TextDocument, word: string): vscode.Range[] {
  const text = document.getText();
  const ranges: vscode.Range[] = [];
  const pattern = new RegExp(`\\b${escapeRegExp(word)}\\b`, "g");
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    ranges.push(new vscode.Range(document.positionAt(start), document.positionAt(start + word.length)));
  }
  return ranges;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
