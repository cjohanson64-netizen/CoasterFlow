import * as vscode from "vscode";

const declarationPattern = /^\s*([A-Za-z_]\w*)\s*:=\s*(.+)$/gm;
const boundaryPattern = /^\s*([A-Za-z_]\w*)\s*:\/\s*\{/gm;
const boundaryContractPattern = /^\s*([A-Za-z_]\w*)\s*::\/\s*([A-Za-z_]\w*)\s*\{/gm;
const modulePattern = /^\s*MODULE\s*:::\s*<\s*(\w+)\s*>/m;

export function createTatDocumentSymbolProvider(): vscode.DocumentSymbolProvider {
  return {
    provideDocumentSymbols(document) {
      const text = document.getText();
      const symbols: vscode.DocumentSymbol[] = [];
      const moduleSymbol = moduleDocumentSymbol(document, text);
      if (moduleSymbol) symbols.push(moduleSymbol);
      symbols.push(...groupedDeclarationSymbols(document, text));
      return symbols;
    },
  };
}

function moduleDocumentSymbol(document: vscode.TextDocument, text: string): vscode.DocumentSymbol | undefined {
  const match = modulePattern.exec(text);
  if (!match || match.index === undefined) return undefined;
  const range = rangeForMatch(document, match.index, match[0]);
  return new vscode.DocumentSymbol(`MODULE <${match[1]}>`, "TAT module role", vscode.SymbolKind.Module, range, range);
}

function groupedDeclarationSymbols(document: vscode.TextDocument, text: string): vscode.DocumentSymbol[] {
  const groups = new Map<string, vscode.DocumentSymbol[]>();
  collectDeclarations(document, text, groups);
  collectBoundaries(document, text, groups);
  collectBoundaryContracts(document, text, groups);
  return [...groups.entries()].map(([name, children]) => groupSymbol(name, children));
}

function collectDeclarations(document: vscode.TextDocument, text: string, groups: Map<string, vscode.DocumentSymbol[]>): void {
  for (const match of text.matchAll(declarationPattern)) {
    const name = match[1];
    const rest = match[2];
    const kindName = classifyDeclaration(rest);
    addGroup(groups, kindName, declarationSymbol(document, name, kindName, match.index ?? 0, match[0]));
  }
}

function collectBoundaries(document: vscode.TextDocument, text: string, groups: Map<string, vscode.DocumentSymbol[]>): void {
  for (const match of text.matchAll(boundaryPattern)) {
    addGroup(groups, "Boundaries", declarationSymbol(document, match[1], "Boundary", match.index ?? 0, match[0]));
  }
}

function collectBoundaryContracts(document: vscode.TextDocument, text: string, groups: Map<string, vscode.DocumentSymbol[]>): void {
  for (const match of text.matchAll(boundaryContractPattern)) {
    addGroup(groups, "Boundary Contracts", declarationSymbol(document, `${match[1]} ::/ ${match[2]}`, "Boundary Contract", match.index ?? 0, match[0]));
  }
}

function declarationSymbol(document: vscode.TextDocument, name: string, detail: string, start: number, raw: string): vscode.DocumentSymbol {
  const range = rangeForMatch(document, start, raw);
  return new vscode.DocumentSymbol(name, detail, symbolKindForDetail(detail), range, range);
}

function groupSymbol(name: string, children: vscode.DocumentSymbol[]): vscode.DocumentSymbol {
  const first = children[0].range;
  const last = children[children.length - 1].range;
  const range = new vscode.Range(first.start, last.end);
  const symbol = new vscode.DocumentSymbol(name, `${children.length} item(s)`, vscode.SymbolKind.Namespace, range, first);
  symbol.children = children;
  return symbol;
}

function classifyDeclaration(rest: string): string {
  if (/^<\s*node\b/.test(rest)) return "Nodes";
  if (/^\{\s*[A-Za-z_]\w*\s*:/.test(rest)) return "Edges";
  if (/^@seed\(graph\)/.test(rest)) return "Graphs";
  if (/^@seed\(network\)|^@compose\b/.test(rest)) return "Networks";
  if (/^@project\b|<>\s*@project\b/.test(rest)) return "Projections";
  if (/^@(?:query|derive|select|weigh|match|path|repeat|who|what|where|when|why|how)\b/.test(rest)) return "Patterns / Reads";
  if (/^@(?:action|apply)\b/.test(rest)) return "Actions";
  return "Bindings";
}

function symbolKindForDetail(detail: string): vscode.SymbolKind {
  if (detail === "Nodes") return vscode.SymbolKind.Object;
  if (detail === "Edges") return vscode.SymbolKind.Event;
  if (detail === "Graphs" || detail === "Networks") return vscode.SymbolKind.Module;
  if (detail === "Projections") return vscode.SymbolKind.Interface;
  if (detail === "Boundary" || detail === "Boundary Contract") return vscode.SymbolKind.Namespace;
  return vscode.SymbolKind.Variable;
}

function addGroup(groups: Map<string, vscode.DocumentSymbol[]>, key: string, symbol: vscode.DocumentSymbol): void {
  const current = groups.get(key) ?? [];
  current.push(symbol);
  groups.set(key, current);
}

function rangeForMatch(document: vscode.TextDocument, start: number, raw: string): vscode.Range {
  return new vscode.Range(document.positionAt(start), document.positionAt(start + raw.length));
}
