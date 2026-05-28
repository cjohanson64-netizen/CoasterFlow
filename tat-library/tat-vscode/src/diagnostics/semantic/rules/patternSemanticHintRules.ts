import * as vscode from "vscode";
import type { SemanticIndex } from "../semanticHintTypes";
import { error, hint, warning } from "../semanticHintDiagnosticUtils";
import { firstReferenceOccurrence } from "../semanticHintAstUtils";
import { isActionDeclaration, isReferencedAfterDeclaration, patternBindingsForSource, patternParamsForSource } from "../semanticHintRuleUtils";
import { accessedPatternBindings, patternInstancesByPattern, patternSemanticReferences } from "./patternSemanticReferences";

export function rulePatternDiagnostics(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  return [
    ...ruleUnusedPatternParameters(document, index),
    ...ruleUndeclaredPatternReferences(document, index),
    ...ruleUnusedPatternDeclarations(document, index),
    ...ruleUndeclaredPatternCalls(document, index),
    ...rulePatternArityMismatch(document, index),
    ...ruleDuplicatePatternParams(document, index),
    ...ruleDuplicatePatternBindings(document, index),
    ...ruleUnusedPatternBindings(document, index),
    ...ruleUnusedPatternInstances(document, index),
    ...ruleMissingPatternBindingAccess(document, index),
    ...rulePatternCallArgumentMissing(document, index),
    ...rulePatternParameterShadowsGlobal(document, index),
  ];
}

function ruleUnusedPatternParameters(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const pattern of index.patterns.values()) {
    const usedParams = new Set(patternSemanticReferences(pattern).map((ref) => ref.name));
    for (const param of pattern.params) {
      if (usedParams.has(param.name)) continue;
      diagnostics.push(hint(document, param.source, `Pattern parameter "${param.name}" is declared but never referenced in pattern "${pattern.name}".`));
    }
  }
  return diagnostics;
}

function ruleUndeclaredPatternReferences(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const pattern of index.patterns.values()) {
    const allowed = new Set([
      ...pattern.params.map((param) => param.name),
      ...pattern.bindings.map((binding) => binding.name),
      ...index.declarations.keys(),
    ]);
    const seen = new Set<string>();
    for (const ref of patternSemanticReferences(pattern)) {
      if (allowed.has(ref.name)) continue;
      const key = `${pattern.name}:${ref.name}:${ref.source?.start ?? 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      diagnostics.push(error(document, ref.source, `Pattern "${pattern.name}" references "${ref.name}", but it is not declared as a parameter or symbol.`));
    }
  }
  return diagnostics;
}

function ruleUnusedPatternDeclarations(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const called = new Set(index.patternCalls.filter((call) => index.patterns.has(call.name)).map((call) => call.name));
  const exported = new Set(index.exports.map((item) => item.name));
  const diagnostics: vscode.Diagnostic[] = [];
  for (const pattern of index.patterns.values()) {
    if (called.has(pattern.name) || exported.has(pattern.name)) continue;
    diagnostics.push(hint(document, pattern.nameSource, `Pattern "${pattern.name}" is declared but never called.`));
  }
  return diagnostics;
}

function ruleUndeclaredPatternCalls(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const call of index.patternCalls) {
    if (index.patterns.has(call.name) || isActionDeclaration(call.name, index)) continue;
    const key = `${call.name}:${call.source?.start ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(error(document, call.source, `Pattern "${call.name}" is called but never declared.`));
  }
  return diagnostics;
}

function rulePatternArityMismatch(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const call of index.patternCalls) {
    const pattern = index.patterns.get(call.name);
    if (!pattern) continue;
    if (pattern.params.length === call.args.length) continue;
    diagnostics.push(error(document, call.source, `Pattern "${call.name}" expects ${pattern.params.length} argument${pattern.params.length === 1 ? "" : "s"} but received ${call.args.length}.`));
  }
  return diagnostics;
}

function ruleDuplicatePatternParams(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const pattern of index.patterns.values()) {
    const seen = new Set<string>();
    for (const param of pattern.params) {
      if (!seen.has(param.name)) {
        seen.add(param.name);
        continue;
      }
      diagnostics.push(error(document, param.source, `Pattern "${pattern.name}" declares duplicate parameter "${param.name}".`));
    }
  }
  return diagnostics;
}

function ruleDuplicatePatternBindings(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const pattern of index.patterns.values()) {
    const seen = new Set<string>();
    for (const binding of pattern.bindings) {
      if (!seen.has(binding.name)) {
        seen.add(binding.name);
        continue;
      }
      diagnostics.push(error(document, binding.source, `Pattern "${pattern.name}" declares duplicate binding "${binding.name}".`));
    }
  }
  return diagnostics;
}

function ruleUnusedPatternBindings(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const instancesByPattern = patternInstancesByPattern(index);
  for (const pattern of index.patterns.values()) {
    const instances = instancesByPattern.get(pattern.name) ?? [];
    if (instances.length === 0) continue;
    const accessed = accessedPatternBindings(pattern.name, index);
    for (const binding of pattern.bindings) {
      if (accessed.has(binding.name)) continue;
      diagnostics.push(hint(document, binding.source, `Pattern binding "${binding.name}" is never accessed from any "${pattern.name}" instance.`));
    }
  }
  return diagnostics;
}

function ruleUnusedPatternInstances(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const instance of index.patternInstances.values()) {
    const declaration = index.declarations.get(instance.name);
    if (!declaration || declaration.kind !== "patternInstance") continue;
    if (isReferencedAfterDeclaration(declaration, index.references)) continue;
    diagnostics.push(hint(document, instance.nameSource, `Pattern instance "${instance.name}" is never used.`));
  }
  return diagnostics;
}

function ruleMissingPatternBindingAccess(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const pathRef of index.pathReferences) {
    if (!pathRef.member) continue;
    const instance = index.patternInstances.get(pathRef.root);
    if (!instance) continue;
    const pattern = index.patterns.get(instance.patternName);
    if (!pattern) continue;
    const bindings = new Set(pattern.bindings.map((binding) => binding.name));
    if (bindings.has(pathRef.member)) continue;
    const key = `${pathRef.root}.${pathRef.member}:${pathRef.source?.start ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(error(document, pathRef.source, `Pattern instance "${pathRef.root}" has no binding "${pathRef.member}".`));
  }
  return diagnostics;
}

function rulePatternCallArgumentMissing(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  const seen = new Set<string>();
  for (const call of index.patternCalls) {
    if (!index.patterns.has(call.name)) continue;
    const localParams = patternParamsForSource(call.source, index);
    const localBindings = patternBindingsForSource(call.source, index);
    for (const arg of call.args) {
      const occurrence = firstReferenceOccurrence(arg);
      if (!occurrence) continue;
      if (arg.kind === "Literal") continue;
      const name = occurrence.name;
      if (index.declarations.has(name) || localParams.has(name) || localBindings.has(name)) continue;
      const key = `${call.name}:${name}:${occurrence.source?.start ?? 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      diagnostics.push(error(document, occurrence.source, `Pattern call "${call.name}" references undeclared argument "${name}".`));
    }
  }
  return diagnostics;
}

function rulePatternParameterShadowsGlobal(document: vscode.TextDocument, index: SemanticIndex): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];
  for (const pattern of index.patterns.values()) {
    for (const param of pattern.params) {
      const declaration = index.declarations.get(param.name);
      if (!declaration || declaration.kind === "pattern") continue;
      if (declaration.source && pattern.source && declaration.source.start >= pattern.source.start && declaration.source.end <= pattern.source.end) continue;
      diagnostics.push(warning(document, param.source, `Pattern parameter "${param.name}" shadows a global ${declaration.kind} with the same name.`));
    }
  }
  return diagnostics;
}

