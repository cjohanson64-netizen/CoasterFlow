import type { DirectiveNode, FlowBodyNode, ObjectNode, TatNode } from "../../../../../src/ast/nodes";
import type { Occurrence, PatternInfo, PatternInstanceInfo, SemanticIndex } from "../semanticHintTypes";
import { directiveDomain, findObjectEntry, firstOccurrenceFromEntry, occurrencesFromNode, referenceName, referenceOccurrence } from "../semanticHintAstUtils";

export function patternSemanticReferences(pattern: PatternInfo): Occurrence[] {
  const refs: Occurrence[] = [];
  collectPatternSemanticReferencesFromNode(pattern.node.body, refs);
  return refs;
}

function collectPatternSemanticReferencesFromNode(node: TatNode | ObjectNode | FlowBodyNode | undefined, refs: Occurrence[]): void {
  if (!node) return;

  if (node.kind === "Directive") {
    collectDirectiveSemanticSlots(node, refs);
    node.args.forEach((arg) => collectPatternSemanticReferencesFromNode(arg, refs));
    if (node.body) collectPatternSemanticReferencesFromNode(node.body, refs);
    return;
  }

  switch (node.kind) {
    case "Program":
      node.body.forEach((child) => collectPatternSemanticReferencesFromNode(child, refs));
      return;
    case "PatternDeclaration":
    case "BoundaryDeclaration":
    case "NodeDefinition":
    case "BridgeDefinition":
      collectPatternSemanticReferencesFromNode(node.body, refs);
      return;
    case "CommunicationStatement":
      node.endpoint.args.forEach((arg) => collectPatternSemanticReferencesFromNode(arg, refs));
      collectPatternSemanticReferencesFromNode(node.body, refs);
      return;
    case "Binding":
      collectPatternSemanticReferencesFromNode(node.value, refs);
      return;
    case "Flow":
      collectPatternSemanticReferencesFromNode(node.sourceNode, refs);
      node.steps.forEach((step) => collectPatternSemanticReferencesFromNode(step, refs));
      return;
    case "FlowBody":
      node.steps.forEach((step) => collectPatternSemanticReferencesFromNode(step, refs));
      return;
    case "FlowStep":
      collectPatternSemanticReferencesFromNode(node.value, refs);
      return;
    case "Gate":
      collectPatternSemanticReferencesFromNode(node.condition, refs);
      return;
    case "ProjectionChain":
      collectPatternSemanticReferencesFromNode(node.sourceNode, refs);
      [node.mainProjection, node.who, node.what, node.why, node.how].forEach((step) => collectPatternSemanticReferencesFromNode(step, refs));
      return;
    case "Invocation":
      node.args.forEach((arg) => collectPatternSemanticReferencesFromNode(arg, refs));
      return;
    case "Assignment":
      collectPatternSemanticReferencesFromNode(node.value, refs);
      return;
    case "Object":
      node.entries.forEach((entry) => collectPatternSemanticReferencesFromNode(entry, refs));
      return;
    case "ObjectEntry":
      collectPatternSemanticReferencesFromNode(node.value, refs);
      return;
    case "Array":
      node.items.forEach((item) => collectPatternSemanticReferencesFromNode(item, refs));
      return;
    case "Relationship":
      if (node.relationshipKind === "edge") {
        refs.push(referenceOccurrence(node.from));
        refs.push(referenceOccurrence(node.to));
      } else {
        refs.push(referenceOccurrence(node.left));
        if (node.explicit) refs.push(referenceOccurrence(node.context));
        refs.push(referenceOccurrence(node.right));
        if (node.body) collectPatternSemanticReferencesFromNode(node.body, refs);
      }
      return;
    case "Expression":
      if (node.expressionKind === "binary" || node.expressionKind === "comparison") {
        if (node.left) collectPatternSemanticReferencesFromNode(node.left, refs);
        collectPatternSemanticReferencesFromNode(node.right, refs);
      } else if (node.expressionKind === "unary") {
        collectPatternSemanticReferencesFromNode(node.value, refs);
      } else if (node.expressionKind === "ternary") {
        collectPatternSemanticReferencesFromNode(node.condition, refs);
        collectPatternSemanticReferencesFromNode(node.whenTrue, refs);
        collectPatternSemanticReferencesFromNode(node.whenFalse, refs);
      } else {
        node.args.forEach((arg) => collectPatternSemanticReferencesFromNode(arg, refs));
      }
      return;
    case "Identifier":
    case "Path":
    case "Literal":
    case "Import":
    case "Export":
      return;
  }
}

function collectDirectiveSemanticSlots(node: DirectiveNode, refs: Occurrence[]): void {
  if (node.body?.kind !== "Object") return;
  const domain = directiveDomain(node);
  if (node.name === "query" && (domain === "state" || domain === "meta")) {
    pushEntryOccurrence(node.body, "target", refs);
  }
  if (node.name === "query" && domain === "edge") {
    pushEntryOccurrence(node.body, "from", refs);
    pushEntryOccurrence(node.body, "to", refs);
  }
  if (node.name === "select") {
    const where = findObjectEntry(node.body, "where")?.value;
    if (where?.kind === "Object") pushEntryOccurrence(where, "target", refs);
  }
}

function pushEntryOccurrence(body: ObjectNode, key: string, refs: Occurrence[]): void {
  const occurrence = firstOccurrenceFromEntry(body, key);
  if (occurrence) refs.push(occurrence);
}


export function patternInstancesByPattern(index: SemanticIndex): Map<string, PatternInstanceInfo[]> {
  const byPattern = new Map<string, PatternInstanceInfo[]>();
  for (const instance of index.patternInstances.values()) {
    const list = byPattern.get(instance.patternName) ?? [];
    list.push(instance);
    byPattern.set(instance.patternName, list);
  }
  return byPattern;
}

export function accessedPatternBindings(patternName: string, index: SemanticIndex): Set<string> {
  const accessed = new Set<string>();
  for (const pathRef of index.pathReferences) {
    if (!pathRef.member) continue;
    const instance = index.patternInstances.get(pathRef.root);
    if (instance?.patternName !== patternName) continue;
    accessed.add(pathRef.member);
  }
  return accessed;
}
