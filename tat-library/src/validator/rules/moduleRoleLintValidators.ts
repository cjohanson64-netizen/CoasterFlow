import type {
  DirectiveNode,
  ModuleRole,
  NodeDefinitionNode,
  ProgramNode,
  TatNode,
} from "../../ast/nodes.js";
import type { V3Diagnostic } from "../validationTypes.js";
import { getFirstIdentifierArg } from "../utils/astUtils.js";
import { walkValidationTree } from "../utils/validationTreeWalker.js";

type ResponsibilityBucket =
  | "graph structure"
  | "network composition"
  | "pattern logic"
  | "projection logic"
  | "boundary contracts"
  | "mutation";

const MUTATION_DIRECTIVES = new Set(["graft", "prune", "update"]);
const PROJECTION_MUTATION_DIRECTIVES = new Set(["seed", "graft", "prune", "update"]);
const LARGE_LOCAL_NODE_THRESHOLD = 4;
const RESPONSIBILITY_SPREAD_THRESHOLD = 4;

export function validateModuleRoleLint(program: ProgramNode, diagnostics: V3Diagnostic[]): void {
  const role = program.module.role;

  switch (role) {
    case "pattern":
      warnPatternContainsMutation(program, diagnostics);
      break;
    case "projection":
      warnProjectionContainsMutation(program, diagnostics);
      break;
    case "boundary":
      warnBoundaryMissingContract(program, diagnostics);
      break;
    case "graph":
      warnGraphContainsBoundaryContract(program, diagnostics);
      break;
    case "network":
      warnNetworkHasLargeLocalGraphConstruction(program, diagnostics);
      break;
  }

  warnModuleRoleResponsibilitySpread(program, diagnostics);
}

function warnPatternContainsMutation(program: ProgramNode, diagnostics: V3Diagnostic[]): void {
  const mutation = findFirstDirective(program, (directive) => MUTATION_DIRECTIVES.has(directive.name));
  if (!mutation) return;

  diagnostics.push({
    severity: "warning",
    message:
      "Pattern module contains mutation. Pattern modules should define reusable side-effect-free semantic interpretation.",
    source: mutation.source,
  });
}

function warnProjectionContainsMutation(program: ProgramNode, diagnostics: V3Diagnostic[]): void {
  const mutation = findFirstDirective(program, (directive) => PROJECTION_MUTATION_DIRECTIVES.has(directive.name));
  if (!mutation) return;

  diagnostics.push({
    severity: "warning",
    message:
      "Projection module contains graph construction or mutation. Projection modules should expose semantic views, not build or mutate core graph structure.",
    source: mutation.source,
  });
}

function warnBoundaryMissingContract(program: ProgramNode, diagnostics: V3Diagnostic[]): void {
  const hasBoundarySurface = program.body.some(
    (node) => node.kind === "BoundaryDeclaration" || node.kind === "CommunicationStatement",
  );
  if (hasBoundarySurface) return;

  diagnostics.push({
    severity: "warning",
    message:
      "Boundary module does not define a boundary contract. Boundary modules should declare communication surfaces or routing contracts.",
    source: program.module.source,
  });
}

function warnGraphContainsBoundaryContract(program: ProgramNode, diagnostics: V3Diagnostic[]): void {
  const boundaryNode = program.body.find(
    (node) => node.kind === "BoundaryDeclaration" || node.kind === "CommunicationStatement",
  );
  if (!boundaryNode) return;

  diagnostics.push({
    severity: "warning",
    message: "Graph module defines boundary communication. Consider moving communication contracts to a .boundary.tat module.",
    source: boundaryNode.source,
  });
}

function warnNetworkHasLargeLocalGraphConstruction(program: ProgramNode, diagnostics: V3Diagnostic[]): void {
  const localNodes = program.body.filter(isTopLevelNodeDefinitionBinding);
  if (localNodes.length < LARGE_LOCAL_NODE_THRESHOLD) return;

  diagnostics.push({
    severity: "warning",
    message:
      "Network module defines several local nodes. Network modules should usually compose graph modules rather than own core graph construction.",
    source: localNodes[0]?.source ?? program.module.source,
  });
}

function warnModuleRoleResponsibilitySpread(program: ProgramNode, diagnostics: V3Diagnostic[]): void {
  const buckets = collectResponsibilityBuckets(program);
  if (buckets.size < RESPONSIBILITY_SPREAD_THRESHOLD) return;

  diagnostics.push({
    severity: "warning",
    message: `${capitalize(program.module.role)} module mixes ${formatBucketList([...buckets])}. Consider splitting responsibilities across focused .graph.tat, .network.tat, .pattern.tat, .projection.tat, and .boundary.tat modules.`,
    source: program.module.source,
  });
}

function collectResponsibilityBuckets(program: ProgramNode): Set<ResponsibilityBucket> {
  const buckets = new Set<ResponsibilityBucket>();

  walkValidationTree(program, (node) => {
    switch (node.kind) {
      case "PatternDeclaration":
        buckets.add("pattern logic");
        break;
      case "BoundaryDeclaration":
      case "CommunicationStatement":
        buckets.add("boundary contracts");
        break;
      case "NodeDefinition":
      case "BridgeDefinition":
        buckets.add("graph structure");
        break;
      case "Relationship":
        buckets.add(node.relationshipKind === "graph" ? "network composition" : "graph structure");
        break;
      case "ProjectionChain":
        buckets.add("projection logic");
        break;
      case "Directive":
        addDirectiveResponsibility(node, buckets);
        break;
    }
  });

  return buckets;
}

function addDirectiveResponsibility(node: DirectiveNode, buckets: Set<ResponsibilityBucket>): void {
  if (MUTATION_DIRECTIVES.has(node.name)) {
    buckets.add("mutation");
  }

  if (node.name === "seed") {
    const domain = getFirstIdentifierArg(node);
    buckets.add(domain === "network" ? "network composition" : "graph structure");
    return;
  }

  if (node.name === "project" || node.name === "who" || node.name === "what" || node.name === "why" || node.name === "how") {
    buckets.add("projection logic");
    return;
  }

  if (node.name === "action" || node.name === "when" || node.name === "repeat") {
    buckets.add("mutation");
  }
}

function findFirstDirective(program: ProgramNode, predicate: (directive: DirectiveNode) => boolean): DirectiveNode | undefined {
  let match: DirectiveNode | undefined;
  walkValidationTree(program, (node) => {
    if (!match && node.kind === "Directive" && predicate(node)) {
      match = node;
    }
  });
  return match;
}

function isTopLevelNodeDefinitionBinding(node: TatNode): boolean {
  return node.kind === "Binding" && isPlainNodeDefinition(node.value);
}

function isPlainNodeDefinition(node: TatNode): node is NodeDefinitionNode {
  return node.kind === "NodeDefinition" && node.entityType === "node";
}

function formatBucketList(buckets: ResponsibilityBucket[]): string {
  if (buckets.length <= 1) return buckets.join("");
  if (buckets.length === 2) return `${buckets[0]} and ${buckets[1]}`;
  return `${buckets.slice(0, -1).join(", ")}, and ${buckets[buckets.length - 1]}`;
}

function capitalize(value: ModuleRole): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
