import type { FlowBodyNode, FlowStepNode, ObjectMemberNode, ObjectNode, TatNode } from "../../../../src/ast/nodes";
import type { Occurrence } from "./semanticHintTypes";
import { occurrencesFromNode, referenceOccurrence } from "./semanticHintAstUtils";

export function collectReferences(node: TatNode | ObjectNode | FlowBodyNode, references: Occurrence[]): void {
  switch (node.kind) {
    case "Program":
      node.body.forEach((child) => collectReferences(child, references));
      return;
    case "Binding":
      collectReferences(node.value, references);
      return;
    case "PatternDeclaration":
    case "BoundaryDeclaration":
    case "NodeDefinition":
    case "BridgeDefinition":
      collectReferences(node.body, references);
      return;
    case "CommunicationStatement":
      node.endpoint.args.forEach((arg) => collectReferences(arg, references));
      if (node.channel) references.push(referenceOccurrence(node.channel));
      collectReferences(node.body, references);
      return;
    case "Directive":
      node.args.forEach((arg) => collectReferences(arg, references));
      if (node.body) collectReferences(node.body, references);
      return;
    case "Flow":
      collectReferences(node.sourceNode, references);
      node.steps.forEach((step) => collectFlowStepReferences(step, references));
      return;
    case "Gate":
      if (node.condition) collectReferences(node.condition, references);
      return;
    case "FlowBody":
      node.steps.forEach((step) => collectFlowStepReferences(step, references));
      return;
    case "ProjectionChain":
      collectReferences(node.sourceNode, references);
      [node.mainProjection, node.who, node.what, node.why, node.how].forEach((step) => {
        if (step) collectFlowStepReferences(step, references);
      });
      return;
    case "Invocation":
      references.push(referenceOccurrence(node.callee));
      node.args.forEach((arg) => collectReferences(arg, references));
      return;
    case "Assignment":
      references.push(referenceOccurrence(node.target));
      collectReferences(node.value, references);
      return;
    case "Object":
      node.entries.forEach((entry) => collectObjectMemberReferences(entry, references));
      return;
    case "ObjectEntry":
      collectReferences(node.value, references);
      return;
    case "Array":
      node.items.forEach((item) => collectReferences(item, references));
      return;
    case "Relationship":
      if (node.relationshipKind === "edge") {
        references.push(referenceOccurrence(node.from));
        references.push(referenceOccurrence(node.to));
      } else {
        references.push(referenceOccurrence(node.left));
        if (node.explicit) references.push(referenceOccurrence(node.context));
        references.push(referenceOccurrence(node.right));
        if (node.body) collectReferences(node.body, references);
      }
      return;
    case "Expression":
      if (node.expressionKind === "binary" || node.expressionKind === "comparison") {
        if (node.left) collectReferences(node.left, references);
        collectReferences(node.right, references);
      } else if (node.expressionKind === "unary") {
        collectReferences(node.value, references);
      } else if (node.expressionKind === "ternary") {
        collectReferences(node.condition, references);
        collectReferences(node.whenTrue, references);
        collectReferences(node.whenFalse, references);
      } else {
        node.args.forEach((arg) => collectReferences(arg, references));
      }
      return;
    case "Identifier":
    case "Path":
      references.push(referenceOccurrence(node));
      return;
    case "Import":
      node.imports.forEach((imported) => references.push({ name: imported.name, source: imported.source }));
      return;
    case "Export":
    case "Literal":
      return;
  }
}

function collectObjectMemberReferences(node: ObjectMemberNode, references: Occurrence[]): void {
  if (node.kind === "ObjectEntry") {
    collectReferences(node.value, references);
    return;
  }
  collectReferences(node, references);
}

function collectFlowStepReferences(step: FlowStepNode, references: Occurrence[]): void {
  if (step.kind === "Gate") collectReferences(step, references);
  else collectReferences(step.value, references);
}
