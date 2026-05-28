import * as vscode from "vscode";
import { validateTatDocument } from "./diagnostics/validateTatDocument";
import { createTatCodeActionProvider } from "./providers/tatCodeActionProvider";
import { createTatCompletionProvider } from "./providers/tatCompletionProvider";
import { createTatDefinitionProvider } from "./providers/tatDefinitionProvider";
import { createTatDocumentSymbolProvider } from "./providers/tatDocumentSymbolProvider";
import { createTatFormattingProvider } from "./providers/tatFormattingProvider";
import { createTatHoverProvider } from "./providers/tatHoverProvider";

const languageId = "tat";
const languageSelector: vscode.DocumentSelector = { language: languageId, scheme: "file" };

export function activate(context: vscode.ExtensionContext): void {
  const diagnostics = vscode.languages.createDiagnosticCollection("tat");
  context.subscriptions.push(diagnostics);
  registerDiagnostics(context, diagnostics);
  registerLanguageProviders(context);
  validateOpenTatDocuments(diagnostics);
}

export function deactivate(): void {}

function registerDiagnostics(
  context: vscode.ExtensionContext,
  diagnostics: vscode.DiagnosticCollection,
): void {
  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument((document) => validateIfTat(document, diagnostics)),
    vscode.workspace.onDidSaveTextDocument((document) => validateIfTat(document, diagnostics)),
    vscode.workspace.onDidChangeTextDocument((event) => validateIfTat(event.document, diagnostics)),
    vscode.workspace.onDidCloseTextDocument((document) => diagnostics.delete(document.uri)),
  );
}

function registerLanguageProviders(context: vscode.ExtensionContext): void {
  const definitionProvider = createTatDefinitionProvider();
  context.subscriptions.push(
    vscode.languages.registerHoverProvider(languageSelector, createTatHoverProvider()),
    vscode.languages.registerCompletionItemProvider(languageSelector, createTatCompletionProvider(), "@", "<", "("),
    vscode.languages.registerCodeActionsProvider(languageSelector, createTatCodeActionProvider(), {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix],
    }),
    vscode.languages.registerDocumentSymbolProvider(languageSelector, createTatDocumentSymbolProvider()),
    vscode.languages.registerDefinitionProvider(languageSelector, definitionProvider),
    vscode.languages.registerReferenceProvider(languageSelector, definitionProvider),
    vscode.languages.registerDocumentFormattingEditProvider(languageSelector, createTatFormattingProvider()),
  );
}

function validateOpenTatDocuments(diagnostics: vscode.DiagnosticCollection): void {
  for (const document of vscode.workspace.textDocuments) {
    validateIfTat(document, diagnostics);
  }
}

function validateIfTat(document: vscode.TextDocument, diagnostics: vscode.DiagnosticCollection): void {
  if (document.languageId === languageId) {
    validateTatDocument(document, diagnostics);
  }
}
