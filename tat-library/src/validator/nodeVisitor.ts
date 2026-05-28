import type {
  ExpressionNode,
  FlowBodyNode,
  FlowStepNode,
  GateNode,
  ObjectMemberNode,
  ObjectNode,
  ProjectionChainNode,
  TatNode,
} from "../ast/nodes.js";
import type { V3Diagnostic } from "./validationTypes.js";
import { validatePatternDeclaration } from "./validatePattern.js";
import { validateBoundaryContract, validateBoundaryDeclaration, validateCommunicationStatement } from "./rules/boundaryValidators.js";
import { validateDirective } from "./rules/directiveValidators.js";
import { validateFlowStep, validateGateStep, validateProjectionUniqueness } from "./rules/flowValidators.js";

export function visitNode(node: TatNode, diagnostics: V3Diagnostic[]): void {
  switch (node.kind) {
    case "Program":
      visitNode(node.module, diagnostics);
      node.body.forEach((child) => visitNode(child, diagnostics));
      break;
    case "ModuleDeclaration":
      break;
    case "Binding":
      visitNode(node.value, diagnostics);
      break;
    case "PatternDeclaration":
      validatePatternDeclaration(node, diagnostics);
      visitObject(node.body, diagnostics);
      break;
    case "BoundaryDeclaration":
      validateBoundaryDeclaration(node, diagnostics);
      visitObject(node.body, diagnostics);
      break;
    case "BoundaryContract":
      validateBoundaryContract(node, diagnostics);
      visitObject(node.body, diagnostics);
      break;
    case "CommunicationStatement":
      validateCommunicationStatement(node, diagnostics);
      node.endpoint.args.forEach((arg) => visitNode(arg, diagnostics));
      visitObject(node.body, diagnostics);
      break;
    case "NodeDefinition":
      visitObject(node.body, diagnostics);
      break;
    case "Directive":
      validateDirective(node, diagnostics);
      node.args.forEach((arg) => visitNode(arg, diagnostics));
      if (node.body) visitDirectiveBody(node.body, diagnostics);
      break;
    case "Flow":
      validateProjectionUniqueness(node, diagnostics);
      visitNode(node.sourceNode, diagnostics);
      node.steps.forEach((step) => visitFlowStepNode(step, diagnostics));
      break;
    case "Gate":
      if (node.condition) visitNode(node.condition, diagnostics);
      break;
    case "FlowBody":
      validateProjectionUniqueness(node, diagnostics);
      node.steps.forEach((step) => visitFlowStepNode(step, diagnostics));
      break;
    case "ProjectionChain":
      visitProjectionChain(node, diagnostics);
      break;
    case "Invocation":
      node.args.forEach((arg) => visitNode(arg, diagnostics));
      break;
    case "Assignment":
      visitNode(node.value, diagnostics);
      break;
    case "Object":
      visitObject(node, diagnostics);
      break;
    case "ObjectEntry":
      visitNode(node.value, diagnostics);
      break;
    case "Array":
      node.items.forEach((item) => visitNode(item, diagnostics));
      break;
    case "Relationship":
      if (node.relationshipKind === "graph" && node.body) visitObject(node.body, diagnostics);
      break;
    case "Expression":
      visitExpression(node, diagnostics);
      break;
    case "Import":
    case "Export":
      break;
    case "Identifier":
      if (node.name === "MODULE") {
        diagnostics.push({
          severity: "error",
          message: "MODULE is a reserved keyword and cannot be used as an identifier.",
          source: node.source,
        });
      }
      break;
    case "Literal":
    case "Path":
      break;
  }
}

function visitDirectiveBody(node: ObjectNode | FlowBodyNode, diagnostics: V3Diagnostic[]): void {
  if (node.kind === "Object") {
    visitObject(node, diagnostics);
    return;
  }

  validateProjectionUniqueness(node, diagnostics);
  node.steps.forEach((step) => visitFlowStepNode(step, diagnostics));
}

function visitFlowStepNode(step: FlowStepNode, diagnostics: V3Diagnostic[]): void {
  if (step.kind === "Gate") {
    validateGateStep(step, diagnostics);
    visitNode(step, diagnostics);
    return;
  }

  validateFlowStep(step, diagnostics);
  visitNode(step.value, diagnostics);
}

function visitProjectionChain(node: ProjectionChainNode, diagnostics: V3Diagnostic[]): void {
  visitNode(node.sourceNode, diagnostics);
  for (const step of [node.mainProjection, node.who, node.what, node.why, node.how]) {
    if (step) visitFlowStepNode(step, diagnostics);
  }
}

function visitObject(node: ObjectNode, diagnostics: V3Diagnostic[]): void {
  node.entries.forEach((entry) => visitObjectMember(entry, diagnostics));
}

function visitObjectMember(node: ObjectMemberNode, diagnostics: V3Diagnostic[]): void {
  if (node.kind === "ObjectEntry" || node.kind === "Assignment") {
    visitNode(node, diagnostics);
  }
}

function visitExpression(node: ExpressionNode, diagnostics: V3Diagnostic[]): void {
  if (node.expressionKind === "binary" || node.expressionKind === "comparison") {
    if (node.left) visitNode(node.left, diagnostics);
    visitNode(node.right, diagnostics);
    return;
  }

  if (node.expressionKind === "unary") {
    visitNode(node.value, diagnostics);
    return;
  }

  if (node.expressionKind === "ternary") {
    visitNode(node.condition, diagnostics);
    visitNode(node.whenTrue, diagnostics);
    visitNode(node.whenFalse, diagnostics);
    return;
  }

  node.args.forEach((arg) => visitNode(arg, diagnostics));
}
