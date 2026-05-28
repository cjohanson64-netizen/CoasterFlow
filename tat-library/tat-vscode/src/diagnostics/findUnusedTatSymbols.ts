import * as vscode from "vscode";
import type {
  AssignmentNode,
  BindingNode,
  DirectiveNode,
  FlowBodyNode,
  FlowStepNode,
  IdentifierNode,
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

type UnusedSymbolKind = "node" | "import" | "binding";

interface SemanticDeclaration {
  name: string;
  kind: UnusedSymbolKind;
  nameSource?: SourceSpan;
  bindingSource?: SourceSpan;
}

interface SemanticReference {
  name: string;
  source?: SourceSpan;
}

export function findUnusedTatSymbols(
  document: vscode.TextDocument,
  program?: ProgramNode,
): vscode.Diagnostic[] {
  const parsed = program ?? parseDocument(document);
  if (!parsed) return [];

  const declarations = collectSemanticDeclarations(parsed);
  if (declarations.length === 0) return [];

  const exportedNames = collectExportedNames(parsed);
  const references: SemanticReference[] = [];
  collectReferences(parsed, references);

  return declarations
    .filter((declaration) => !exportedNames.has(declaration.name))
    .filter((declaration) => !hasLaterReference(declaration, references))
    .map((declaration) => createUnusedDiagnostic(declaration, document));
}

function parseDocument(document: vscode.TextDocument): ProgramNode | undefined {
  try {
    return parseV3Program(document.getText());
  } catch {
    return undefined;
  }
}

function collectSemanticDeclarations(program: ProgramNode): SemanticDeclaration[] {
  const declarations: SemanticDeclaration[] = [];

  for (const node of program.body) {
    if (node.kind !== "Binding") continue;

    const kind = declarationKind(node);
    if (!kind) continue;

    declarations.push({
      name: node.name.name,
      kind,
      nameSource: node.name.source,
      bindingSource: node.source,
    });
  }

  return declarations;
}

function declarationKind(node: BindingNode): UnusedSymbolKind | undefined {
  const { value } = node;

  if (value.kind === "NodeDefinition") {
    return value.entityType === "node" ? "node" : "binding";
  }

  if (value.kind === "BridgeDefinition") {
    return "binding";
  }

  if (value.kind === "Directive" && value.name === "import") {
    return "import";
  }

  return undefined;
}

function collectExportedNames(program: ProgramNode): Set<string> {
  const exportedNames = new Set<string>();

  walkTatTree(program, (node) => {
    if (node.kind === "Export") {
      for (const name of node.names) {
        exportedNames.add(name.name);
      }
      return;
    }

    if (node.kind !== "Directive" || node.name !== "export") return;

    const body = node.body?.kind === "Object" ? node.body : undefined;
    const exportsEntry = body ? findObjectEntry(body, "exports") : undefined;
    if (exportsEntry?.value.kind !== "Array") return;

    for (const item of exportsEntry.value.items) {
      const name = referenceName(item);
      if (name) exportedNames.add(name);
    }
  });

  return exportedNames;
}

function collectReferences(node: TatNode | ObjectNode | FlowBodyNode, references: SemanticReference[]): void {
  switch (node.kind) {
    case "Program":
      node.body.forEach((child) => collectReferences(child, references));
      break;
    case "Binding":
      collectReferences(node.value, references);
      break;
    case "PatternDeclaration":
      collectReferences(node.body, references);
      break;
    case "BoundaryDeclaration":
      collectReferences(node.body, references);
      break;
    case "CommunicationStatement":
      node.endpoint.args.forEach((arg) => collectReferences(arg, references));
      if (node.channel) collectReference(node.channel, references);
      collectReferences(node.body, references);
      break;
    case "NodeDefinition":
    case "BridgeDefinition":
      collectReferences(node.body, references);
      break;
    case "Directive":
      collectDirectiveReferences(node, references);
      break;
    case "Flow":
      collectReferences(node.sourceNode, references);
      node.steps.forEach((step) => collectFlowStepReferences(step, references));
      break;
    case "Gate":
      if (node.condition) collectReferences(node.condition, references);
      break;
    case "FlowBody":
      node.steps.forEach((step) => collectFlowStepReferences(step, references));
      break;
    case "ProjectionChain":
      collectReferences(node.sourceNode, references);
      [
        node.mainProjection,
        node.who,
        node.what,
        node.why,
        node.how,
      ].forEach((step) => {
        if (step) collectFlowStepReferences(step, references);
      });
      break;
    case "Invocation":
      collectReference(node.callee, references);
      node.args.forEach((arg) => collectReferences(arg, references));
      break;
    case "Assignment":
      collectAssignmentReferences(node, references);
      break;
    case "Object":
      node.entries.forEach((entry) => collectObjectMemberReferences(entry, references));
      break;
    case "ObjectEntry":
      collectReferences(node.value, references);
      break;
    case "Array":
      node.items.forEach((item) => collectReferences(item, references));
      break;
    case "Relationship":
      collectRelationshipReferences(node, references);
      break;
    case "Expression":
      collectExpressionReferences(node, references);
      break;
    case "Identifier":
    case "Path":
      collectReference(node, references);
      break;
    case "Import":
      node.imports.forEach((imported) => collectReference(imported, references));
      break;
    case "Export":
    case "Literal":
      break;
  }
}

function collectDirectiveReferences(node: DirectiveNode, references: SemanticReference[]): void {
  node.args.forEach((arg) => collectReferences(arg, references));

  if (!node.body) return;

  if (node.name === "import" && node.body.kind === "Object") {
    collectImportBodyReferences(node.body, references);
    return;
  }

  collectReferences(node.body, references);
}

function collectImportBodyReferences(body: ObjectNode, references: SemanticReference[]): void {
  for (const entry of body.entries) {
    if (entry.kind === "ObjectEntry" && keyName(entry.key) === "imports") {
      continue;
    }

    collectObjectMemberReferences(entry, references);
  }
}

function collectAssignmentReferences(node: AssignmentNode, references: SemanticReference[]): void {
  collectReference(node.target, references);
  collectReferences(node.value, references);
}

function collectObjectMemberReferences(node: ObjectMemberNode, references: SemanticReference[]): void {
  if (node.kind === "ObjectEntry") {
    collectReferences(node.value, references);
    return;
  }

  collectReferences(node, references);
}

function collectRelationshipReferences(node: RelationshipNode, references: SemanticReference[]): void {
  if (node.relationshipKind === "edge") {
    collectReference(node.from, references);
    collectReference(node.to, references);
    return;
  }

  collectReference(node.left, references);
  if (node.explicit) collectReference(node.context, references);
  collectReference(node.right, references);
  if (node.body) collectReferences(node.body, references);
}

function collectExpressionReferences(
  node: Extract<TatNode, { kind: "Expression" }>,
  references: SemanticReference[],
): void {
  if (node.expressionKind === "binary" || node.expressionKind === "comparison") {
    if (node.left) collectReferences(node.left, references);
    collectReferences(node.right, references);
    return;
  }

  if (node.expressionKind === "unary") {
    collectReferences(node.value, references);
    return;
  }

  if (node.expressionKind === "ternary") {
    collectReferences(node.condition, references);
    collectReferences(node.whenTrue, references);
    collectReferences(node.whenFalse, references);
    return;
  }

  node.args.forEach((arg) => collectReferences(arg, references));
}

function collectFlowStepReferences(step: FlowStepNode, references: SemanticReference[]): void {
  if (step.kind === "Gate") {
    collectReferences(step, references);
  } else {
    collectReferences(step.value, references);
  }
}

function collectReference(
  node: IdentifierNode | PathNode | TatNode,
  references: SemanticReference[],
): void {
  if (node.kind === "Identifier") {
    references.push({ name: node.name, source: node.source });
    return;
  }

  if (node.kind === "Path") {
    const first = node.parts[0];
    if (first) references.push({ name: first.name, source: first.source });
  }
}

function hasLaterReference(declaration: SemanticDeclaration, references: SemanticReference[]): boolean {
  const declarationEnd = declaration.nameSource?.end ?? -1;
  const bindingStart = declaration.bindingSource?.start ?? -1;
  const bindingEnd = declaration.bindingSource?.end ?? -1;

  return references.some((reference) => {
    if (reference.name !== declaration.name) return false;
    const referenceStart = reference.source?.start;
    if (referenceStart === undefined || referenceStart <= declarationEnd) return false;

    const isInsideOwnBinding = bindingStart <= referenceStart && referenceStart <= bindingEnd;
    return !isInsideOwnBinding;
  });
}

function createUnusedDiagnostic(
  declaration: SemanticDeclaration,
  document: vscode.TextDocument,
): vscode.Diagnostic {
  const diagnostic = new vscode.Diagnostic(
    toRange(declaration.nameSource, document),
    unusedMessage(declaration),
    vscode.DiagnosticSeverity.Hint,
  );
  diagnostic.source = "TAT v4";
  diagnostic.tags = [vscode.DiagnosticTag.Unnecessary];
  return diagnostic;
}

function unusedMessage(declaration: SemanticDeclaration): string {
  if (declaration.kind === "node") return `Unused TAT node "${declaration.name}".`;
  if (declaration.kind === "import") return `Unused TAT import "${declaration.name}".`;
  return `Unused TAT binding "${declaration.name}".`;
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

function referenceName(node: TatNode): string | undefined {
  if (node.kind === "Identifier") return node.name;
  if (node.kind === "Path") return node.parts.map((part) => part.name).join(".");
  if (node.kind === "Literal" && node.literalKind === "string") return node.value;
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
