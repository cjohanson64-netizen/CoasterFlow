import * as vscode from "vscode";
import { moduleRoles } from "../language/tatLanguageFacts";

export function createTatCodeActionProvider(): vscode.CodeActionProvider {
  return {
    provideCodeActions(document, range, context) {
      const actions: vscode.CodeAction[] = [];
      for (const diagnostic of context.diagnostics) {
        actions.push(...actionsForDiagnostic(document, range, diagnostic));
      }
      actions.push(...colonReplacementActions(document, range));
      return actions;
    },
  };
}

function actionsForDiagnostic(document: vscode.TextDocument, range: vscode.Range, diagnostic: vscode.Diagnostic): vscode.CodeAction[] {
  const message = diagnostic.message;
  if (message.includes("Missing MODULE declaration") || message.includes("MODULE declaration must be")) {
    return moduleRoles.map((role) => insertModuleDeclarationAction(document, role));
  }

  const mismatch = /filename declares (\w+), but MODULE declares (\w+)/.exec(message);
  if (mismatch) return [replaceModuleRoleAction(document, mismatch[1], diagnostic.range)];

  if (message.includes("filename must use <module-name>.<role>.tat")) {
    return moduleRoles.map((role) => insertOrReplaceModuleDeclarationAction(document, role, diagnostic.range));
  }

  if (message.includes("Unknown module role")) {
    return moduleRoles.map((role) => replaceModuleRoleAction(document, role, diagnostic.range));
  }

  return colonReplacementActions(document, range);
}

function insertModuleDeclarationAction(document: vscode.TextDocument, role: string): vscode.CodeAction {
  const action = new vscode.CodeAction(`Add MODULE ::: <${role}>`, vscode.CodeActionKind.QuickFix);
  action.edit = new vscode.WorkspaceEdit();
  action.edit.insert(document.uri, new vscode.Position(0, 0), `MODULE ::: <${role}>\n\n`);
  return action;
}

function insertOrReplaceModuleDeclarationAction(document: vscode.TextDocument, role: string, range: vscode.Range): vscode.CodeAction {
  const existing = findModuleDeclarationRange(document);
  return existing ? replaceModuleRoleAction(document, role, existing) : insertModuleDeclarationAction(document, role);
}

function replaceModuleRoleAction(document: vscode.TextDocument, role: string, range: vscode.Range): vscode.CodeAction {
  const action = new vscode.CodeAction(`Change module declaration to <${role}>`, vscode.CodeActionKind.QuickFix);
  const editRange = findRoleRange(document, range) ?? range;
  action.edit = new vscode.WorkspaceEdit();
  action.edit.replace(document.uri, editRange, role);
  return action;
}

function colonReplacementActions(document: vscode.TextDocument, range: vscode.Range): vscode.CodeAction[] {
  const line = document.lineAt(range.start.line);
  const match = /^\s*[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+\s*=/.exec(line.text);
  if (!match) return [];
  const equalsIndex = line.text.indexOf("=", match[0].length - 1);
  const action = new vscode.CodeAction('Replace "=" with ":" inside config object', vscode.CodeActionKind.QuickFix);
  action.edit = new vscode.WorkspaceEdit();
  action.edit.replace(document.uri, new vscode.Range(range.start.line, equalsIndex, range.start.line, equalsIndex + 1), ":");
  return [action];
}

function findModuleDeclarationRange(document: vscode.TextDocument): vscode.Range | undefined {
  const match = /MODULE\s*:::\s*<\s*\w+\s*>/.exec(document.getText());
  if (!match || match.index === undefined) return undefined;
  return new vscode.Range(document.positionAt(match.index), document.positionAt(match.index + match[0].length));
}

function findRoleRange(document: vscode.TextDocument, fallback: vscode.Range): vscode.Range | undefined {
  const text = document.getText();
  const match = /MODULE\s*:::\s*<\s*(\w+)\s*>/.exec(text);
  if (!match || match.index === undefined) return undefined;
  const roleStart = match.index + match[0].indexOf(match[1]);
  return new vscode.Range(document.positionAt(roleStart), document.positionAt(roleStart + match[1].length));
}
