import * as vscode from "vscode";
import type {
  DirectiveNode,
  FlowBodyNode,
  FlowStepNode,
  IdentifierNode,
  LiteralNode,
  ObjectEntryNode,
  ObjectMemberNode,
  ObjectNode,
  PathNode,
  ProgramNode,
  RelationshipNode,
  TatNode,
} from "../../../src/ast/nodes";
import type { SourceSpan } from "../../../src/diagnostics/sourceSpan";
import { parseV3Program } from "../../../src/parser/index";

interface NodeDeclaration {
  name: string;
  nameSource?: SourceSpan;
  hasLiteralState: boolean;
  hasLiteralMeta: boolean;
}

interface EdgeParticipants {
  from?: string;
  to?: string;
}

interface SeedGraphFacts {
  nodes: Set<string>;
  occurrences: Map<string, Array<SourceSpan | undefined>>;
  rootOccurrences: Map<string, Array<SourceSpan | undefined>>;
  stateNodes: Set<string>;
  metaNodes: Set<string>;
  edgeNodes: Set<string>;
}

interface InertSeededOccurrence {
  name: string;
  source?: SourceSpan;
}

export function findInertSeededNodes(
  document: vscode.TextDocument,
  program?: ProgramNode,
): vscode.Diagnostic[] {
  const parsed = program ?? parseDocument(document);
  if (!parsed) return [];

  const nodeDeclarations = collectNodeDeclarations(parsed);
  if (nodeDeclarations.size === 0) return [];

  const edgeDeclarations = collectEdgeDeclarations(parsed);
  const seedFacts = collectSeedGraphFacts(parsed, edgeDeclarations);

  return seedFacts
    .flatMap((facts) => collectInertOccurrences(facts, nodeDeclarations))
    .map((occurrence) => createInertDiagnostic(occurrence, document));
}

function parseDocument(document: vscode.TextDocument): ProgramNode | undefined {
  try {
    return parseV3Program(document.getText());
  } catch {
    return undefined;
  }
}

function collectNodeDeclarations(program: ProgramNode): Map<string, NodeDeclaration> {
  const declarations = new Map<string, NodeDeclaration>();

  for (const node of program.body) {
    if (node.kind !== "Binding") continue;
    if (node.value.kind !== "NodeDefinition" || node.value.entityType !== "node") continue;

    declarations.set(node.name.name, {
      name: node.name.name,
      nameSource: node.name.source,
      hasLiteralState: Boolean(findObjectEntry(node.value.body, "state")),
      hasLiteralMeta: Boolean(findObjectEntry(node.value.body, "meta")),
    });
  }

  return declarations;
}

function collectEdgeDeclarations(program: ProgramNode): Map<string, EdgeParticipants> {
  const edges = new Map<string, EdgeParticipants>();

  for (const node of program.body) {
    if (node.kind !== "Binding") continue;
    if (node.value.kind !== "Relationship" || node.value.relationshipKind !== "edge") continue;

    edges.set(node.name.name, edgeParticipants(node.value));
  }

  return edges;
}

function collectSeedGraphFacts(
  program: ProgramNode,
  edgeDeclarations: ReadonlyMap<string, EdgeParticipants>,
): SeedGraphFacts[] {
  const facts: SeedGraphFacts[] = [];

  walkTatTree(program, (node) => {
    if (node.kind !== "Directive" || node.name !== "seed" || seedDomain(node) !== "graph") return;
    if (node.body?.kind !== "Object") return;

    const seedFacts: SeedGraphFacts = {
      nodes: new Set<string>(),
      occurrences: new Map<string, SourceSpan[]>(),
      rootOccurrences: new Map<string, SourceSpan[]>(),
      stateNodes: new Set<string>(),
      metaNodes: new Set<string>(),
      edgeNodes: new Set<string>(),
    };

    collectSeededNodeNames(node.body, seedFacts);
    collectScopedNames(node.body, "state", seedFacts.stateNodes);
    collectScopedNames(node.body, "meta", seedFacts.metaNodes);
    collectSeedEdgeNames(node.body, edgeDeclarations, seedFacts.edgeNodes);
    facts.push(seedFacts);
  });

  return facts;
}

function collectSeededNodeNames(body: ObjectNode, facts: SeedGraphFacts): void {
  const nodeEntry = findObjectEntry(body, "node");
  if (nodeEntry) {
    collectSeedOccurrences(nodeEntry.value, facts.occurrences, facts.nodes);
  }

  const rootEntry = findObjectEntry(body, "root");
  if (rootEntry) {
    collectSeedOccurrences(rootEntry.value, facts.rootOccurrences, facts.nodes);
  }
}

function collectScopedNames(body: ObjectNode, key: "state" | "meta", names: Set<string>): void {
  const entry = findObjectEntry(body, key);
  if (entry?.value.kind !== "Object") return;

  for (const member of entry.value.entries) {
    if (member.kind === "ObjectEntry") {
      const name = scopedObjectKeyName(member.key);
      if (name) names.add(name);
      continue;
    }

    if (member.kind === "Assignment") {
      const name = firstReferenceName(member.target);
      if (name) names.add(name);
    }
  }
}

function collectSeedEdgeNames(
  body: ObjectNode,
  edgeDeclarations: ReadonlyMap<string, EdgeParticipants>,
  edgeNodes: Set<string>,
): void {
  const edgeEntry = findObjectEntry(body, "edge");
  if (!edgeEntry) return;

  collectEdgeParticipants(edgeEntry.value, edgeDeclarations, edgeNodes);
}

function collectEdgeParticipants(
  node: TatNode,
  edgeDeclarations: ReadonlyMap<string, EdgeParticipants>,
  edgeNodes: Set<string>,
): void {
  if (node.kind === "Array") {
    node.items.forEach((item) => collectEdgeParticipants(item, edgeDeclarations, edgeNodes));
    return;
  }

  if (node.kind === "Relationship" && node.relationshipKind === "edge") {
    addEdgeParticipants(edgeParticipants(node), edgeNodes);
    return;
  }

  const name = firstReferenceName(node);
  const declaredEdge = name ? edgeDeclarations.get(name) : undefined;
  if (declaredEdge) addEdgeParticipants(declaredEdge, edgeNodes);
}

function edgeParticipants(node: RelationshipNode): EdgeParticipants {
  if (node.relationshipKind !== "edge") return {};

  return {
    from: firstReferenceName(node.from),
    to: firstReferenceName(node.to),
  };
}

function addEdgeParticipants(participants: EdgeParticipants, edgeNodes: Set<string>): void {
  if (participants.from) edgeNodes.add(participants.from);
  if (participants.to) edgeNodes.add(participants.to);
}

function collectSeedOccurrences(
  node: TatNode,
  occurrences: Map<string, Array<SourceSpan | undefined>>,
  names: Set<string>,
): void {
  if (node.kind === "Array") {
    node.items.forEach((item) => collectSeedOccurrences(item, occurrences, names));
    return;
  }

  const occurrence = firstReferenceOccurrence(node);
  if (!occurrence) return;

  names.add(occurrence.name);
  const ranges = occurrences.get(occurrence.name) ?? [];
  ranges.push(occurrence.source);
  occurrences.set(occurrence.name, ranges);
}

function collectInertOccurrences(
  facts: SeedGraphFacts,
  declarations: ReadonlyMap<string, NodeDeclaration>,
): InertSeededOccurrence[] {
  const occurrences: InertSeededOccurrence[] = [];

  for (const name of facts.nodes) {
    const declaration = declarations.get(name);
    if (!declaration || !isInertSeededNode(declaration, facts)) continue;

    const seedOccurrences = facts.occurrences.get(name);
    const rootOccurrences = facts.rootOccurrences.get(name);
    const preferredOccurrences = seedOccurrences && seedOccurrences.length > 0
      ? seedOccurrences
      : rootOccurrences;

    if (preferredOccurrences && preferredOccurrences.length > 0) {
      preferredOccurrences.forEach((source) => occurrences.push({ name, source }));
    } else {
      occurrences.push({ name, source: declaration.nameSource });
    }
  }

  return occurrences;
}

function isInertSeededNode(declaration: NodeDeclaration, facts: SeedGraphFacts): boolean {
  if (!facts.nodes.has(declaration.name)) return false;
  if (declaration.hasLiteralState || declaration.hasLiteralMeta) return false;
  if (facts.stateNodes.has(declaration.name) || facts.metaNodes.has(declaration.name)) return false;
  return !facts.edgeNodes.has(declaration.name);
}

function createInertDiagnostic(
  occurrence: InertSeededOccurrence,
  document: vscode.TextDocument,
): vscode.Diagnostic {
  const diagnostic = new vscode.Diagnostic(
    toRange(occurrence.source, document),
    `Seeded node "${occurrence.name}" has no edge, state, or meta participation.`,
    vscode.DiagnosticSeverity.Hint,
  );
  diagnostic.source = "tat";
  diagnostic.tags = [vscode.DiagnosticTag.Unnecessary];
  return diagnostic;
}

function walkTatTree(node: TatNode | ObjectNode | FlowBodyNode, visit: (node: TatNode) => void): void {
  visit(node);

  switch (node.kind) {
    case "Program":
      node.body.forEach((child) => walkTatTree(child, visit));
      break;
    case "Binding":
      walkTatTree(node.value, visit);
      break;
    case "PatternDeclaration":
    case "BoundaryDeclaration":
    case "NodeDefinition":
    case "BridgeDefinition":
      walkTatTree(node.body, visit);
      break;
    case "CommunicationStatement":
      node.endpoint.args.forEach((arg) => walkTatTree(arg, visit));
      walkTatTree(node.body, visit);
      break;
    case "Directive":
      node.args.forEach((arg) => walkTatTree(arg, visit));
      if (node.body) walkTatTree(node.body, visit);
      break;
    case "Flow":
      walkTatTree(node.sourceNode, visit);
      node.steps.forEach((step) => walkFlowStep(step, visit));
      break;
    case "Gate":
      if (node.condition) walkTatTree(node.condition, visit);
      break;
    case "FlowBody":
      node.steps.forEach((step) => walkFlowStep(step, visit));
      break;
    case "ProjectionChain":
      walkTatTree(node.sourceNode, visit);
      [
        node.mainProjection,
        node.who,
        node.what,
        node.why,
        node.how,
      ].forEach((step) => {
        if (step) walkFlowStep(step, visit);
      });
      break;
    case "Invocation":
      node.args.forEach((arg) => walkTatTree(arg, visit));
      break;
    case "Assignment":
      walkTatTree(node.value, visit);
      break;
    case "Object":
      node.entries.forEach((entry) => walkObjectMember(entry, visit));
      break;
    case "ObjectEntry":
      walkTatTree(node.value, visit);
      break;
    case "Array":
      node.items.forEach((item) => walkTatTree(item, visit));
      break;
    case "Relationship":
      if (node.relationshipKind === "graph" && node.body) walkTatTree(node.body, visit);
      break;
    case "Expression":
      if (node.expressionKind === "binary" || node.expressionKind === "comparison") {
        if (node.left) walkTatTree(node.left, visit);
        walkTatTree(node.right, visit);
      } else if (node.expressionKind === "unary") {
        walkTatTree(node.value, visit);
      } else if (node.expressionKind === "ternary") {
        walkTatTree(node.condition, visit);
        walkTatTree(node.whenTrue, visit);
        walkTatTree(node.whenFalse, visit);
      } else {
        node.args.forEach((arg) => walkTatTree(arg, visit));
      }
      break;
    case "Import":
    case "Export":
    case "Identifier":
    case "Literal":
    case "Path":
      break;
  }
}

function walkObjectMember(node: ObjectMemberNode, visit: (node: TatNode) => void): void {
  if (node.kind === "ObjectEntry" || node.kind === "Assignment") {
    walkTatTree(node, visit);
  } else {
    visit(node);
  }
}

function walkFlowStep(step: FlowStepNode, visit: (node: TatNode) => void): void {
  if (step.kind === "Gate") {
    walkTatTree(step, visit);
  } else {
    walkTatTree(step.value, visit);
  }
}

function seedDomain(node: DirectiveNode): string | undefined {
  const firstArg = node.args[0];
  if (!firstArg) return undefined;
  if (firstArg.kind === "Identifier") return firstArg.name;
  if (firstArg.kind === "Literal" && firstArg.literalKind === "string") return firstArg.value;
  return undefined;
}

function findObjectEntry(body: ObjectNode, name: string): ObjectEntryNode | undefined {
  return body.entries.find((entry): entry is ObjectEntryNode => (
    entry.kind === "ObjectEntry" && keyName(entry.key) === name
  ));
}

function keyName(key: ObjectEntryNode["key"]): string | undefined {
  if (key.kind === "Identifier") return key.name;
  if (key.kind === "Path") return key.parts.map((part) => part.name).join(".");
  if (key.literalKind === "string") return key.value;
  return undefined;
}

function scopedObjectKeyName(key: ObjectEntryNode["key"]): string | undefined {
  if (key.kind === "Path") return key.parts[0]?.name;
  return undefined;
}

function firstReferenceName(node: IdentifierNode | PathNode | LiteralNode | TatNode): string | undefined {
  if (node.kind === "Identifier") return node.name;
  if (node.kind === "Path") return node.parts[0]?.name;
  return undefined;
}

function firstReferenceOccurrence(
  node: IdentifierNode | PathNode | LiteralNode | TatNode,
): { name: string; source?: SourceSpan } | undefined {
  if (node.kind === "Identifier") return { name: node.name, source: node.source };
  if (node.kind === "Path") {
    const first = node.parts[0];
    return first ? { name: first.name, source: first.source } : undefined;
  }
  return undefined;
}

function toRange(source: SourceSpan | undefined, document: vscode.TextDocument): vscode.Range {
  if (!source) {
    const start = new vscode.Position(0, 0);
    const end = document.lineAt(0).range.end;
    return new vscode.Range(start, end);
  }

  const start = document.positionAt(clampOffset(source.start, document));
  const endOffset = source.end > source.start ? source.end : source.start + 1;
  const end = document.positionAt(clampOffset(endOffset, document));

  if (start.isEqual(end)) {
    return document.lineAt(start.line).range;
  }

  return new vscode.Range(start, end);
}

function clampOffset(offset: number, document: vscode.TextDocument): number {
  return Math.max(0, Math.min(offset, document.getText().length));
}
