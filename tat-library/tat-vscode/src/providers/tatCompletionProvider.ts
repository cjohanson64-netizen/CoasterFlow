import * as vscode from "vscode";
import {
  deriveDomains,
  directiveDescriptions,
  directiveNames,
  graftDomains,
  importExportDomains,
  matchSelectRepeatWhenDomains,
  moduleRoles,
  projectDomains,
  pruneDomains,
  queryDomains,
  roleDescriptions,
  seedDomains,
  traverseDomains,
  updateDomains,
  weighDomains,
  moduleAccessValues,
  moduleModeValues,
} from "../language/tatLanguageFacts";

export function createTatCompletionProvider(): vscode.CompletionItemProvider {
  return {
    provideCompletionItems(document, position) {
      const prefix = document.getText(new vscode.Range(new vscode.Position(0, 0), position));
      if (/MODULE\s*:::\s*<\s*[\w-]*$/.test(prefix)) return roleCompletions();
      if (/@(?:import|export)\(\s*[\w-]*$/.test(prefix)) return domainCompletions(importExportDomains);
      if (/@seed\(\s*[\w-]*$/.test(prefix)) return domainCompletions(seedDomains);
      if (/@graft\(\s*[\w-]*$/.test(prefix)) return domainCompletions(graftDomains);
      if (/@prune\(\s*[\w-]*$/.test(prefix)) return domainCompletions(pruneDomains);
      if (/@update\(\s*[\w-]*$/.test(prefix)) return domainCompletions(updateDomains);
      if (/@query\(\s*[\w-]*$/.test(prefix)) return domainCompletions(queryDomains);
      if (/@derive\(\s*[\w-]*$/.test(prefix)) return domainCompletions(deriveDomains);
      if (/\baccess:\s*[\w-]*$/.test(prefix)) return domainCompletions(moduleAccessValues);
      if (/\bmode:\s*[\w-]*$/.test(prefix)) return domainCompletions(moduleModeValues);
      if (/@weigh\(\s*[\w-]*$/.test(prefix)) return domainCompletions(weighDomains);
      if (/@(?:match|select|repeat)\(\s*[\w-]*$/.test(prefix)) return domainCompletions(matchSelectRepeatWhenDomains);
      if (/@traverse\(\s*[\w-]*$/.test(prefix)) return domainCompletions(traverseDomains);
      if (/@project\(\s*[\w-]*$/.test(prefix)) return domainCompletions(projectDomains);
      if (/@[\w]*$/.test(prefix)) return directiveCompletions();
      return undefined;
    },
  };
}

function roleCompletions(): vscode.CompletionItem[] {
  return moduleRoles.map((role) => {
    const item = new vscode.CompletionItem(role, vscode.CompletionItemKind.EnumMember);
    item.detail = `MODULE ::: <${role}>`;
    item.documentation = roleDescriptions[role];
    return item;
  });
}

function directiveCompletions(): vscode.CompletionItem[] {
  return directiveNames.map((directive) => {
    const item = new vscode.CompletionItem(directive, vscode.CompletionItemKind.Function);
    item.detail = directive;
    item.documentation = directiveDescriptions[directive] ?? "TAT directive";
    return item;
  });
}

function domainCompletions(domains: readonly string[]): vscode.CompletionItem[] {
  return domains.map((domain) => new vscode.CompletionItem(domain, vscode.CompletionItemKind.Value));
}
