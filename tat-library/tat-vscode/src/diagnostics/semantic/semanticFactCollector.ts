import type {
  AssignmentNode,
  DirectiveNode,
  FlowBodyNode,
  FlowStepNode,
  ObjectEntryNode,
  ObjectMemberNode,
  ObjectNode,
  TatNode,
} from "../../../../src/ast/nodes";
import type { SemanticIndex } from "./semanticHintTypes";
import { collectReferences } from "./semanticReferenceCollector";
import {
  directiveDomain,
  findObjectEntry,
  firstOccurrenceFromEntry,
  firstReferenceOccurrence,
  keyName,
  occurrencesFromNode,
  referenceName,
  referenceOccurrence,
  statePathFromKey,
  statePathFromTarget,
} from "./semanticHintAstUtils";
import { graphSeedFromDirective } from "./semanticSeedFacts";
import { collectBoundary, collectCommunicationFacts, importInfoFromDirective } from "./semanticRelationshipFacts";
import {
  collectEdgeQueryFacts,
  collectFlowProjectionFacts,
  collectGraftEdgeFacts,
  collectMetaQueryFacts,
  collectNodeLiteralStateMeta,
  collectProjectionChainFacts,
  collectSeedStateMetaInitializations,
  collectStateMutationFacts,
  collectStateQueryFacts,
} from "./semanticStateFacts";

export function collectSemanticFacts(node: TatNode | ObjectNode | FlowBodyNode, index: SemanticIndex, currentAction?: string): void {
  switch (node.kind) {
    case "Program":
      node.body.forEach((child) => collectSemanticFacts(child, index, currentAction));
      return;

    case "Binding": {
      const actionName = node.value.kind === "Directive" && node.value.name === "action" ? node.name.name : currentAction;
      if (node.value.kind === "Directive" && node.value.name === "seed" && directiveDomain(node.value) === "graph") {
        index.graphSeeds.push(graphSeedFromDirective(node.name.name, node.value));
      }
      collectSemanticFacts(node.value, index, actionName);
      return;
    }

    case "BoundaryDeclaration":
      collectBoundary(node, index);
      collectSemanticFacts(node.body, index, currentAction);
      return;

    case "CommunicationStatement":
      collectCommunicationFacts(node, index);
      if (node.direction === "receive") {
        const channel = node.channel ? referenceName(node.channel) : undefined;
        if (channel) index.receiveChannels.add(channel);
      }
      node.endpoint.args.forEach((arg) => collectSemanticFacts(arg, index, currentAction));
      collectSemanticFacts(node.body, index, currentAction);
      return;

    case "Directive":
      collectDirectiveFacts(node, index, currentAction);
      node.args.forEach((arg) => collectSemanticFacts(arg, index, currentAction));
      if (node.body) collectSemanticFacts(node.body, index, currentAction);
      return;

    case "Flow":
      collectFlowProjectionFacts(node, index);
      collectSemanticFacts(node.sourceNode, index, currentAction);
      node.steps.forEach((step) => collectFlowStepFacts(step, index, currentAction));
      return;

    case "FlowBody":
      node.steps.forEach((step) => collectFlowStepFacts(step, index, currentAction));
      return;

    case "ProjectionChain":
      collectProjectionChainFacts(node, index);
      collectSemanticFacts(node.sourceNode, index, currentAction);
      [node.mainProjection, node.who, node.what, node.why, node.how].forEach((step) => {
        if (step) collectFlowStepFacts(step, index, currentAction);
      });
      return;

    case "Invocation": {
      const occurrence = referenceOccurrence(node.callee);
      index.actionInvocations.push(occurrence);
      index.patternCalls.push({ name: occurrence.name, source: occurrence.source, args: node.args });
      node.args.forEach((arg) => collectSemanticFacts(arg, index, currentAction));
      return;
    }

    case "Assignment":
      collectAssignmentFacts(node, index, currentAction);
      collectSemanticFacts(node.value, index, currentAction);
      return;

    case "Object":
      node.entries.forEach((entry) => collectObjectMemberFacts(entry, index, currentAction));
      return;

    case "ObjectEntry":
      collectSemanticFacts(node.value, index, currentAction);
      return;

    case "Array":
      node.items.forEach((item) => collectSemanticFacts(item, index, currentAction));
      return;

    case "Relationship":
      if (node.relationshipKind === "graph" && node.body) collectSemanticFacts(node.body, index, currentAction);
      return;

    case "Expression":
      collectExpressionFacts(node, index, currentAction);
      return;

    case "PatternDeclaration":
    case "BridgeDefinition":
      collectSemanticFacts(node.body, index, currentAction);
      return;

    case "NodeDefinition":
      collectNodeLiteralStateMeta(node, index);
      collectSemanticFacts(node.body, index, currentAction);
      return;

    case "Gate":
      if (node.condition) collectSemanticFacts(node.condition, index, currentAction);
      return;

    case "Import":
      index.imports.push({ from: node.from.value, fromSource: node.from.source, imports: node.imports.map((name) => ({ name: name.name, source: name.source })) });
      return;

    case "Export":
      node.names.forEach((name) => index.exports.push({ name: name.name, source: name.source }));
      return;

    case "Path": {
      const root = node.parts[0];
      const member = node.parts[1];
      if (root) index.pathReferences.push({ root: root.name, member: member?.name, source: root.source ?? node.source });
      return;
    }

    case "Identifier":
    case "Literal":
      return;
  }
}

function collectDirectiveFacts(node: DirectiveNode, index: SemanticIndex, currentAction?: string): void {
  const domain = directiveDomain(node);

  if (node.name === "seed" && domain === "graph") {
    collectSeedStateMetaInitializations(node, index);
  }

  if (node.name === "query") {
    if (domain === "state") collectStateQueryFacts(node, index);
    if (domain === "meta") collectMetaQueryFacts(node, index);
    if (domain === "edge") collectEdgeQueryFacts(node, index);
  }

  if (node.name === "graft") {
    if (domain === "state") collectStateMutationFacts(node, index, currentAction, "graft");
    if (domain === "edge") collectGraftEdgeFacts(node, index, currentAction);
  }

  if (node.name === "update" && domain === "state") {
    collectStateMutationFacts(node, index, currentAction, "update");
  }

  if (node.name === "export" && node.body?.kind === "Object") {
    const exportsEntry = findObjectEntry(node.body, "exports");
    for (const occurrence of occurrencesFromNode(exportsEntry?.value)) {
      index.exports.push(occurrence);
    }
  }

  if (node.name === "import") {
    const info = importInfoFromDirective(node);
    if (info) index.imports.push(info);
  }

  if (node.name === "when" && node.body?.kind === "Object") {
    const actionEntry = findObjectEntry(node.body, "action");
    for (const action of occurrencesFromNode(actionEntry?.value)) {
      index.actionExposures.push(action);
    }
  }
}

function collectFlowStepFacts(step: FlowStepNode, index: SemanticIndex, currentAction?: string): void {
  if (step.kind === "Gate") {
    if (step.condition) collectSemanticFacts(step.condition, index, currentAction);
    return;
  }

  collectSemanticFacts(step.value, index, currentAction);
}

function collectObjectMemberFacts(node: ObjectMemberNode, index: SemanticIndex, currentAction?: string): void {
  if (node.kind === "ObjectEntry") {
    collectSemanticFacts(node.value, index, currentAction);
    return;
  }

  collectSemanticFacts(node, index, currentAction);
}

function collectAssignmentFacts(node: AssignmentNode, index: SemanticIndex, currentAction?: string): void {
  const path = statePathFromTarget(node.target);
  if (path) {
    index.stateUses.push({ target: path.target, key: path.key, source: node.target.source, kind: "update" });
    index.mutationTargets.push({ actionName: currentAction, target: path.target, source: path.source });
  }
}

function collectExpressionFacts(node: Extract<TatNode, { kind: "Expression" }>, index: SemanticIndex, currentAction?: string): void {
  if (node.expressionKind === "binary" || node.expressionKind === "comparison") {
    if (node.left) collectSemanticFacts(node.left, index, currentAction);
    collectSemanticFacts(node.right, index, currentAction);
    collectStatePathReads(node.left, index);
    collectStatePathReads(node.right, index);
    return;
  }

  if (node.expressionKind === "unary") {
    collectSemanticFacts(node.value, index, currentAction);
    collectStatePathReads(node.value, index);
    return;
  }

  if (node.expressionKind === "ternary") {
    collectSemanticFacts(node.condition, index, currentAction);
    collectSemanticFacts(node.whenTrue, index, currentAction);
    collectSemanticFacts(node.whenFalse, index, currentAction);
    collectStatePathReads(node.condition, index);
    collectStatePathReads(node.whenTrue, index);
    collectStatePathReads(node.whenFalse, index);
    return;
  }

  node.args.forEach((arg) => {
    collectSemanticFacts(arg, index, currentAction);
    collectStatePathReads(arg, index);
  });
}

function collectStatePathReads(node: TatNode | undefined, index: SemanticIndex): void {
  if (!node) return;
  if (node.kind === "Path") {
    const path = statePathFromTarget(node);
    if (path) index.stateUses.push({ target: path.target, key: path.key, source: path.source, kind: "read" });
    return;
  }
  if (node.kind === "Expression") collectExpressionFacts(node, index);
}



