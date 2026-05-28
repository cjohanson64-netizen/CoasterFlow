import type {
  DirectiveNode,
  FlowBodyNode,
  FlowStepNode,
  ObjectMemberNode,
  ObjectNode,
  ProgramNode,
  TatNode,
} from "../../ast/nodes.js";

export function containsBinding(node: TatNode | ObjectNode | FlowBodyNode): boolean {
  let found = false;
  walkValidationTree(node, (current) => {
    if (current.kind === "Binding") {
      found = true;
    }
  });
  return found;
}

export function collectFlowDirectiveContexts(program: ProgramNode): WeakMap<DirectiveNode, FlowStepNode["operator"]> {
  const contexts = new WeakMap<DirectiveNode, FlowStepNode["operator"]>();

  walkValidationTree(program, (node) => {
    if (node.kind !== "Flow" && node.kind !== "FlowBody") return;

    for (const step of node.steps) {
      if (step.kind !== "Gate" && step.value.kind === "Directive") {
        contexts.set(step.value, step.operator);
      }
    }
  });

  return contexts;
}

export function containsFlow(node: TatNode | ObjectNode | FlowBodyNode): boolean {
  let found = false;
  walkValidationTree(node, (current) => {
    if (current.kind === "Flow") {
      found = true;
    }
  });
  return found;
}

export function collectDirectives(
  node: TatNode | ObjectNode | FlowBodyNode,
  onDirective: (directive: DirectiveNode) => void,
): void {
  walkValidationTree(node, (current) => {
    if (current.kind === "Directive") {
      onDirective(current);
    }
  });
}

export function walkValidationTree(
  node: TatNode | ObjectNode | FlowBodyNode,
  visit: (node: TatNode) => void,
): void {
  if (node.kind === "Object") {
    for (const entry of node.entries) {
      walkObjectMember(entry, visit);
    }
    return;
  }

  if (node.kind === "FlowBody") {
    visit(node);
    for (const step of node.steps) {
      walkFlowStep(step, visit);
    }
    return;
  }

  visit(node);

  switch (node.kind) {
    case "Program":
      walkValidationTree(node.module, visit);
      node.body.forEach((child) => walkValidationTree(child, visit));
      break;
    case "ModuleDeclaration":
      break;
    case "Binding":
      walkValidationTree(node.value, visit);
      break;
    case "PatternDeclaration":
      walkValidationTree(node.body, visit);
      break;
    case "NodeDefinition":
      walkValidationTree(node.body, visit);
      break;
    case "Directive":
      node.args.forEach((arg) => walkValidationTree(arg, visit));
      if (node.body) walkValidationTree(node.body, visit);
      break;
    case "Flow":
      walkValidationTree(node.sourceNode, visit);
      node.steps.forEach((step) => walkFlowStep(step, visit));
      break;
    case "Gate":
      if (node.condition) walkValidationTree(node.condition, visit);
      break;
    case "ProjectionChain":
      walkValidationTree(node.sourceNode, visit);
      [node.mainProjection, node.who, node.what, node.why, node.how].forEach((step) => {
        if (step) walkFlowStep(step, visit);
      });
      break;
    case "Invocation":
      node.args.forEach((arg) => walkValidationTree(arg, visit));
      break;
    case "Assignment":
      walkValidationTree(node.value, visit);
      break;
    case "ObjectEntry":
      walkValidationTree(node.value, visit);
      break;
    case "Array":
      node.items.forEach((item) => walkValidationTree(item, visit));
      break;
    case "Relationship":
      if (node.relationshipKind === "graph" && node.body) walkValidationTree(node.body, visit);
      break;
    case "Expression":
      if (node.expressionKind === "binary" || node.expressionKind === "comparison") {
        if (node.left) walkValidationTree(node.left, visit);
        walkValidationTree(node.right, visit);
      } else if (node.expressionKind === "unary") {
        walkValidationTree(node.value, visit);
      } else if (node.expressionKind === "ternary") {
        walkValidationTree(node.condition, visit);
        walkValidationTree(node.whenTrue, visit);
        walkValidationTree(node.whenFalse, visit);
      } else {
        node.args.forEach((arg) => walkValidationTree(arg, visit));
      }
      break;
    case "BoundaryDeclaration":
      walkValidationTree(node.body, visit);
      break;
    case "CommunicationStatement":
      node.endpoint.args.forEach((arg) => walkValidationTree(arg, visit));
      walkValidationTree(node.body, visit);
      break;
    case "Import":
    case "Export":
    case "Identifier":
      break;
    case "Literal":
    case "Path":
      break;
  }
}

function walkObjectMember(node: ObjectMemberNode, visit: (node: TatNode) => void): void {
  if (node.kind === "ObjectEntry" || node.kind === "Assignment") {
    walkValidationTree(node, visit);
  } else {
    visit(node);
  }
}

function walkFlowStep(step: FlowStepNode, visit: (node: TatNode) => void): void {
  if (step.kind === "Gate") {
    walkValidationTree(step, visit);
  } else {
    walkValidationTree(step.value, visit);
  }
}
