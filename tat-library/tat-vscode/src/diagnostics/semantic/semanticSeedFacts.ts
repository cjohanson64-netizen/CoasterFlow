import type { DirectiveNode, ObjectNode, RelationshipNode, TatNode } from "../../../../src/ast/nodes";
import type { EdgeInfo, GraphSeed, ScopedPathInfo, SemanticIndex } from "./semanticHintTypes";
import { addOccurrence, findObjectEntry, firstReferenceOccurrence, keyName, occurrencesFromNode, statePathFromKey, statePathFromTarget } from "./semanticHintAstUtils";
import { edgeInfoFromRelationship } from "./semanticRelationshipFacts";

export function graphSeedFromDirective(name: string | undefined, node: DirectiveNode): GraphSeed {
  const body = node.body?.kind === "Object" ? node.body : undefined;
  const seed: GraphSeed = {
    name,
    source: node.source,
    seededNodes: new Map(),
    explicitSeededNodes: new Map(),
    rootNodes: new Map(),
    seededEdgeRefs: new Map(),
    inlineEdges: [],
    stateNodes: new Set(),
    metaNodes: new Set(),
    statePaths: [],
    metaPaths: [],
    edgeNodes: new Set(),
  };

  if (!body) return seed;

  occurrencesFromNode(findObjectEntry(body, "node")?.value).forEach((occurrence) => {
    addOccurrence(seed.seededNodes, occurrence);
    addOccurrence(seed.explicitSeededNodes, occurrence);
  });
  occurrencesFromNode(findObjectEntry(body, "root")?.value).forEach((occurrence) => {
    addOccurrence(seed.rootNodes, occurrence);
    addOccurrence(seed.seededNodes, occurrence);
  });

  collectScopedSeedNodes(body, "state", seed.stateNodes);
  collectScopedSeedNodes(body, "meta", seed.metaNodes);
  seed.statePaths = collectScopedPathsFromObject(findObjectEntry(body, "state")?.value, undefined, seed.name);
  seed.metaPaths = collectScopedPathsFromObject(findObjectEntry(body, "meta")?.value, undefined, seed.name);

  const edgeEntry = findObjectEntry(body, "edge");
  collectSeedEdges(edgeEntry?.value, seed);
  return seed;
}

function collectSeedEdges(node: TatNode | undefined, seed: GraphSeed): void {
  if (!node) return;
  if (node.kind === "Array") {
    node.items.forEach((item) => collectSeedEdges(item, seed));
    return;
  }
  if (node.kind === "Relationship" && node.relationshipKind === "edge") {
    seed.inlineEdges.push(edgeInfoFromRelationship(node));
    return;
  }
  const occurrence = firstReferenceOccurrence(node);
  if (occurrence) addOccurrence(seed.seededEdgeRefs, occurrence);
}

export function connectSeededEdgeFacts(index: SemanticIndex): void {
  for (const seed of index.graphSeeds) {
    for (const [edgeName] of seed.seededEdgeRefs) {
      const edge = index.edges.get(edgeName);
      if (!edge) continue;
      if (seed.name) edge.seededInGraphs.add(seed.name);
      if (edge.from) seed.edgeNodes.add(edge.from);
      if (edge.to) seed.edgeNodes.add(edge.to);
    }
    for (const edge of seed.inlineEdges) {
      if (edge.from) seed.edgeNodes.add(edge.from);
      if (edge.to) seed.edgeNodes.add(edge.to);
    }
  }
}

export function collectScopedPathsFromObject(node: TatNode | undefined, defaultTarget?: string, graphName?: string): ScopedPathInfo[] {
  const paths: ScopedPathInfo[] = [];
  if (!node || node.kind !== "Object") return paths;
  for (const member of node.entries) {
    if (member.kind === "ObjectEntry") {
      const scoped = statePathFromKey(member.key);
      if (scoped) {
        paths.push({ ...scoped, graphName });
        continue;
      }
      const localKey = keyName(member.key);
      if (defaultTarget && localKey) paths.push({ target: defaultTarget, key: localKey, source: member.key.source, graphName });
    }
    if (member.kind === "Assignment") {
      const scoped = statePathFromTarget(member.target);
      if (scoped) paths.push({ ...scoped, graphName });
    }
  }
  return paths;
}

function collectScopedSeedNodes(body: ObjectNode, key: "state" | "meta", names: Set<string>): void {
  const entry = findObjectEntry(body, key);
  if (entry?.value.kind !== "Object") return;

  for (const member of entry.value.entries) {
    if (member.kind === "ObjectEntry") {
      const path = statePathFromKey(member.key);
      if (path) {
        names.add(path.target);
        if (key === "state") {
          // Collected globally below after index exists; this local path is only graph participation.
        }
      }
    }
    if (member.kind === "Assignment") {
      const path = statePathFromTarget(member.target);
      if (path) names.add(path.target);
    }
  }
}

