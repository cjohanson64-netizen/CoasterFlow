import type { DirectiveNode, FlowStepNode, ObjectEntryNode, ObjectNode, TatNode } from "../../../../src/ast/nodes";
import type { SemanticIndex } from "./semanticHintTypes";
import { directiveDomain, findObjectEntry, firstOccurrenceFromEntry, firstReferenceOccurrence, keyName, occurrencesFromNode, statePathFromKey, statePathFromTarget } from "./semanticHintAstUtils";
import { collectScopedPathsFromObject } from "./semanticSeedFacts";
import { edgeInfoFromRelationship } from "./semanticRelationshipFacts";

const NODE_DESCRIPTOR_KEYS = new Set(["id", "label", "name", "kind", "type", "description", "state", "meta"]);

export function hasInlineStateLikeEntry(body: ObjectNode): boolean {
  return body.entries.some((entry) => entry.kind === "ObjectEntry" && isInlineStateLikeKey(entry.key));
}

export function collectInlineStateLikeEntries(body: ObjectNode, target: string, output: Set<string>): void {
  for (const entry of body.entries) {
    if (entry.kind !== "ObjectEntry" || !isInlineStateLikeKey(entry.key)) continue;
    const key = keyName(entry.key);
    if (key) output.add(`${target}.${key}`);
  }
}

export function isInlineStateLikeKey(key: ObjectEntryNode["key"]): boolean {
  const name = keyName(key);
  return Boolean(name && !NODE_DESCRIPTOR_KEYS.has(name) && !name.includes("."));
}

export function collectNodeLiteralStateMeta(node: Extract<TatNode, { kind: "NodeDefinition" }>, index: SemanticIndex): void {
  const id = firstOccurrenceFromEntry(node.body, "id")?.name;
  if (!id) return;
  collectStateMetaObjectPaths(findObjectEntry(node.body, "state")?.value, id, index.stateInitializations);
  collectStateMetaObjectPaths(findObjectEntry(node.body, "meta")?.value, id, index.metaDeclarations);
}

export function collectSeedStateMetaInitializations(node: DirectiveNode, index: SemanticIndex): void {
  if (node.body?.kind !== "Object") return;
  collectStateMetaObjectPaths(findObjectEntry(node.body, "state")?.value, undefined, index.stateInitializations);
  collectStateMetaObjectPaths(findObjectEntry(node.body, "meta")?.value, undefined, index.metaDeclarations);
  index.statePathDeclarations.push(...collectScopedPathsFromObject(findObjectEntry(node.body, "state")?.value));
  index.metaPathDeclarations.push(...collectScopedPathsFromObject(findObjectEntry(node.body, "meta")?.value));
}

export function collectStateMetaObjectPaths(node: TatNode | undefined, defaultTarget: string | undefined, output: Set<string>): void {
  if (!node || node.kind !== "Object") return;
  for (const member of node.entries) {
    if (member.kind === "ObjectEntry") {
      const scoped = statePathFromKey(member.key);
      if (scoped) {
        output.add(`${scoped.target}.${scoped.key}`);
        continue;
      }
      const localKey = keyName(member.key);
      if (defaultTarget && localKey) output.add(`${defaultTarget}.${localKey}`);
    }
    if (member.kind === "Assignment") {
      const scoped = statePathFromTarget(member.target);
      if (scoped) output.add(`${scoped.target}.${scoped.key}`);
    }
  }
}

export function collectFlowProjectionFacts(node: Extract<TatNode, { kind: "Flow" }>, index: SemanticIndex): void {
  const source = firstReferenceOccurrence(node.sourceNode);
  if (!source) return;
  for (const step of node.steps) {
    if (step.kind !== "FlowStep" || step.operator !== "<>" || step.value.kind !== "Directive") continue;
    if (step.value.name !== "project") continue;
    index.projectionUses.push({ sourceName: source.name, source: source.source, domain: directiveDomain(step.value) });
  }
}

export function collectStateQueryFacts(node: DirectiveNode, index: SemanticIndex): void {
  if (node.body?.kind !== "Object") return;
  const target = firstOccurrenceFromEntry(node.body, "target");
  const key = firstOccurrenceFromEntry(node.body, "key");
  if (target) index.queryTargets.push({ target: target.name, source: target.source });
  if (target && key) {
    index.stateUses.push({ target: target.name, key: key.name, source: target.source ?? key.source, kind: "read" });
  }
}

export function collectMetaQueryFacts(node: DirectiveNode, index: SemanticIndex): void {
  if (node.body?.kind !== "Object") return;
  const target = firstOccurrenceFromEntry(node.body, "target");
  const key = firstOccurrenceFromEntry(node.body, "key");
  if (target) index.queryTargets.push({ target: target.name, source: target.source });
  if (target && key) index.metaQueries.push({ target: target.name, key: key.name, source: target.source ?? key.source });
}

export function collectEdgeQueryFacts(node: DirectiveNode, index: SemanticIndex): void {
  if (node.body?.kind !== "Object") return;
  ["from", "to"].forEach((key) => {
    const occurrence = firstOccurrenceFromEntry(node.body as ObjectNode, key);
    if (occurrence) index.queryTargets.push({ target: occurrence.name, source: occurrence.source });
  });
  const relation = firstOccurrenceFromEntry(node.body, "relation");
  if (relation) index.queryRelations.push({ relation: relation.name, source: relation.source });
}

export function collectStateMutationFacts(
  node: DirectiveNode,
  index: SemanticIndex,
  currentAction: string | undefined,
  mode: "graft" | "update",
): void {
  if (node.body?.kind !== "Object") return;
  for (const member of node.body.entries) {
    if (member.kind === "ObjectEntry") {
      const path = statePathFromKey(member.key);
      if (!path) continue;
      if (mode === "graft") {
        index.stateInitializations.add(`${path.target}.${path.key}`);
        index.statePathDeclarations.push({ ...path });
      } else {
        index.stateUses.push({ target: path.target, key: path.key, source: path.source, kind: "update" });
      }
      index.mutationTargets.push({ actionName: currentAction, target: path.target, source: path.source });
    }

    if (member.kind === "Assignment") {
      const path = statePathFromTarget(member.target);
      if (!path) continue;
      index.stateUses.push({ target: path.target, key: path.key, source: path.source, kind: "update" });
      index.mutationTargets.push({ actionName: currentAction, target: path.target, source: path.source });
    }
  }
}

export function collectGraftEdgeFacts(node: DirectiveNode, index: SemanticIndex, currentAction?: string): void {
  if (node.body?.kind !== "Object") return;
  for (const member of node.body.entries) {
    if (member.kind !== "ObjectEntry") continue;
    const edgeName = keyName(member.key);
    if (edgeName) {
      const existing = index.edges.get(edgeName);
      if (existing) existing.grafted = true;
    }
    if (member.value.kind === "Relationship" && member.value.relationshipKind === "edge") {
      const edge = edgeInfoFromRelationship(member.value);
      if (edge.from) index.mutationTargets.push({ actionName: currentAction, target: edge.from, source: edge.fromSource });
      if (edge.to) index.mutationTargets.push({ actionName: currentAction, target: edge.to, source: edge.toSource });
    }
  }
}

export function collectProjectionChainFacts(node: { sourceNode: TatNode; mainProjection?: FlowStepNode }, index: SemanticIndex): void {
  const source = firstReferenceOccurrence(node.sourceNode);
  const projection = node.mainProjection?.kind === "FlowStep" && node.mainProjection.value.kind === "Directive"
    ? node.mainProjection.value
    : undefined;
  if (source && projection?.name === "project") {
    index.projectionUses.push({ sourceName: source.name, source: source.source, domain: directiveDomain(projection) });
  }
}


