import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { parseV3Program } from "../../../../src/parser/index";
import { buildSemanticIndex } from "./semanticIndexBuilder";

export function collectExportsFromFile(filePath: string): Set<string> | undefined {
  try {
    const source = fs.readFileSync(filePath, "utf8");
    const program = parseV3Program(source);
    const exports = new Set<string>();
    const importedIndex = buildSemanticIndex(program);
    importedIndex.exports.forEach((entry) => exports.add(entry.name));
    return exports;
  } catch {
    return undefined;
  }
}

export function collectWorkspaceImportedSymbols(currentFile: string): Set<string> {
  const imported = new Set<string>();
  const root = workspaceRootForFile(currentFile) ?? path.dirname(currentFile);
  for (const file of listTatFiles(root)) {
    try {
      const source = fs.readFileSync(file, "utf8");
      const program = parseV3Program(source);
      const index = buildSemanticIndex(program);
      index.imports.forEach((info) => info.imports.forEach((item) => imported.add(item.name)));
    } catch {
      // Ignore files that are currently unparsable; validator diagnostics handle them when opened.
    }
  }
  return imported;
}

export function workspaceRootForFile(filePath: string): string | undefined {
  const folder = vscode.workspace.workspaceFolders?.find((workspaceFolder) => filePath.startsWith(workspaceFolder.uri.fsPath));
  return folder?.uri.fsPath;
}

export function listTatFiles(root: string): string[] {
  const files: string[] = [];
  const ignored = new Set(["node_modules", "out", "dist", ".git", "__MACOSX"]);
  const visit = (dir: string, depth: number) => {
    if (depth > 8) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (ignored.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full, depth + 1);
      else if (entry.isFile() && entry.name.endsWith(".tat")) files.push(full);
    }
  };
  visit(root, 0);
  return files;
}
