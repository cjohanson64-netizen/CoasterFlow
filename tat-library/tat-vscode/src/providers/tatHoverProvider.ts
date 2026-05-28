import * as vscode from "vscode";
import { directiveDescriptions, operatorDescriptions, roleDescriptions } from "../language/tatLanguageFacts";

export function createTatHoverProvider(): vscode.HoverProvider {
  return {
    provideHover(document, position) {
      const text = document.getText();
      const offset = document.offsetAt(position);
      const wordRange = document.getWordRangeAtPosition(position, /@?[A-Za-z_][\w.]*/);
      const word = wordRange ? document.getText(wordRange) : undefined;
      const role = roleAtOffset(text, offset);
      const operator = operatorAtOffset(text, offset);

      if (role) return hoverForRole(role);
      if (operator) return hoverForOperator(operator);
      if (word && directiveDescriptions[word]) return hoverForDirective(word);
      if (word === "MODULE") return new vscode.Hover(markdown("TAT module declaration", "Declares the semantic role of this file. It must be the first non-comment statement."));
      return undefined;
    },
  };
}

function hoverForRole(role: string): vscode.Hover {
  return new vscode.Hover(markdown(`${capitalize(role)} module`, roleDescriptions[role]));
}

function hoverForDirective(directive: string): vscode.Hover {
  return new vscode.Hover(markdown(directive, directiveDescriptions[directive]));
}

function hoverForOperator(operator: string): vscode.Hover {
  return new vscode.Hover(markdown(`Operator ${operator}`, operatorDescriptions[operator]));
}

function roleAtOffset(text: string, offset: number): string | undefined {
  const rolePattern = /MODULE\s*:::\s*<\s*(graph|network|pattern|projection|boundary)\s*>/g;
  for (const match of text.matchAll(rolePattern)) {
    const role = match[1];
    const roleStart = (match.index ?? 0) + match[0].indexOf(role);
    const roleEnd = roleStart + role.length;
    if (offset >= roleStart && offset <= roleEnd) return role;
  }
  return undefined;
}

function operatorAtOffset(text: string, offset: number): string | undefined {
  for (const operator of Object.keys(operatorDescriptions).sort((a, b) => b.length - a.length)) {
    const start = Math.max(0, offset - operator.length + 1);
    const end = Math.min(text.length, offset + operator.length);
    const local = text.slice(start, end);
    const index = local.indexOf(operator);
    if (index >= 0) {
      const absolute = start + index;
      if (offset >= absolute && offset <= absolute + operator.length) return operator;
    }
  }
  return undefined;
}

function markdown(title: string, body: string): vscode.MarkdownString {
  const value = new vscode.MarkdownString(`**${title}**\n\n${body}`);
  value.isTrusted = false;
  return value;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
