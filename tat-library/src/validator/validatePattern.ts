import type { DirectiveNode, ObjectEntryNode, PatternDeclarationNode, TatNode } from "../ast/nodes.js";
import type { V3Diagnostic } from "./validationEngine.js";

const PATTERN_SAFE_DIRECTIVES = new Set(["query", "derive", "select", "match", "traverse", "import"]);
const PATTERN_FORBIDDEN_DIRECTIVES = new Set([
  "seed",
  "graft",
  "prune",
  "update",
  "action",
  "when",
  "repeat",
  "project",
  "inject",
  "export",
  "who",
  "what",
  "why",
  "how",
]);

export function validatePatternDeclaration(node: PatternDeclarationNode, diagnostics: V3Diagnostic[]): void {
  if (node.params.length === 0) {
    diagnostics.push({
      severity: "error",
      message: `pattern "${node.name.name}" requires at least one parameter.`,
      source: node.name.source,
    });
  }

  const bind = node.body.entries.find(
    (entry): entry is ObjectEntryNode => entry.kind === "ObjectEntry" && keyName(entry.key) === "bind",
  );

  if (!bind || bind.value.kind !== "Object") {
    diagnostics.push({
      severity: "error",
      message: `pattern "${node.name.name}" requires a bind block.`,
      source: node.source,
    });
    return;
  }

  for (const entry of bind.value.entries) {
    if (entry.kind !== "Assignment") {
      diagnostics.push({
        severity: "error",
        message: 'pattern bind entries must use ":=" to bind semantic result names.',
        source: entry.source,
      });
      continue;
    }

    validatePatternBindingValue(entry.value, diagnostics);
  }
}

function validatePatternBindingValue(node: TatNode, diagnostics: V3Diagnostic[]): void {
  walk(node, (current) => {
    if (current.kind !== "Directive") return;
    validatePatternDirective(current, diagnostics);
  });
}

function validatePatternDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  if (PATTERN_SAFE_DIRECTIVES.has(node.name)) return;

  if (PATTERN_FORBIDDEN_DIRECTIVES.has(node.name)) {
    diagnostics.push({
      severity: "error",
      message: `@${node.name}(...) is not allowed inside pattern.bind.`,
      source: node.source,
    });
    return;
  }

  diagnostics.push({
    severity: "error",
    message: `@${node.name}(...) is not pattern-safe.`,
    source: node.source,
  });
}

function walk(node: TatNode, visit: (node: TatNode) => void): void {
  visit(node);
  switch (node.kind) {
    case "Directive":
      node.args.forEach((arg) => walk(arg, visit));
      if (node.body?.kind === "Object") node.body.entries.forEach((entry) => walkObjectMember(entry, visit));
      if (node.body?.kind === "FlowBody") node.body.steps.forEach((step) => {
        if (step.kind === "Gate") {
          if (step.condition) walk(step.condition, visit);
        } else {
          walk(step.value, visit);
        }
      });
      break;
    case "Object":
      node.entries.forEach((entry) => walkObjectMember(entry, visit));
      break;
    case "ObjectEntry":
      walk(node.value, visit);
      break;
    case "Assignment":
      walk(node.value, visit);
      break;
    case "Array":
      node.items.forEach((item) => walk(item, visit));
      break;
    case "Invocation":
      node.args.forEach((arg) => walk(arg, visit));
      break;
    case "Expression":
      if (node.expressionKind === "binary" || node.expressionKind === "comparison") {
        if (node.left) walk(node.left, visit);
        walk(node.right, visit);
      } else if (node.expressionKind === "unary") {
        walk(node.value, visit);
      } else if (node.expressionKind === "ternary") {
        walk(node.condition, visit);
        walk(node.whenTrue, visit);
        walk(node.whenFalse, visit);
      } else {
        node.args.forEach((arg) => walk(arg, visit));
      }
      break;
  }
}

function walkObjectMember(node: TatNode, visit: (node: TatNode) => void): void {
  walk(node, visit);
}

function keyName(key: ObjectEntryNode["key"]): string | undefined {
  if (key.kind === "Identifier") return key.name;
  if (key.kind === "Path") return key.parts.map((part) => part.name).join(".");
  if (key.literalKind === "string") return key.value;
  return undefined;
}
