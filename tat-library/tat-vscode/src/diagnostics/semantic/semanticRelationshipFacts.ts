import type { BoundaryDeclarationNode, CommunicationStatementNode, DirectiveNode, RelationshipNode } from "../../../../src/ast/nodes";
import type { BoundaryInfo, CommunicationInfo, EdgeInfo, ImportInfo, SemanticIndex } from "./semanticHintTypes";
import { directiveDomain, findObjectEntry, firstOccurrenceFromEntry, firstReferenceOccurrence, keyName, occurrencesFromNode, referenceName } from "./semanticHintAstUtils";

export function collectCommunicationFacts(node: CommunicationStatementNode, index: SemanticIndex): void {
  const channel = node.channel ? referenceName(node.channel) : firstOccurrenceFromEntry(node.body, "channel")?.name;
  if (!channel) return;
  const channelSource = node.channel?.source ?? firstOccurrenceFromEntry(node.body, "channel")?.source;
  const info: CommunicationInfo = {
    direction: node.direction,
    channel,
    channelSource,
    endpointDomain: node.endpoint.domain,
    endpointTargets: node.endpoint.args.flatMap((arg) => occurrencesFromNode(arg)),
    boundary: firstOccurrenceFromEntry(node.body, "boundary"),
    fromBoundary: firstOccurrenceFromEntry(node.body, "from"),
    action: firstOccurrenceFromEntry(node.body, "action"),
    payloadRefs: [],
  };
  const payload = findObjectEntry(node.body, "payload")?.value;
  if (payload?.kind === "Object") {
    for (const entry of payload.entries) {
      if (entry.kind !== "ObjectEntry") continue;
      info.payloadRefs.push(...occurrencesFromNode(entry.value));
    }
  }
  index.communicationStatements.push(info);
}

export function collectBoundary(node: BoundaryDeclarationNode, index: SemanticIndex): void {
  const boundary: BoundaryInfo = {
    name: node.name.name,
    source: node.name.source,
    graphs: occurrencesFromNode(findObjectEntry(node.body, "graphs")?.value),
    networks: occurrencesFromNode(findObjectEntry(node.body, "networks")?.value),
    exposes: occurrencesFromNode(findObjectEntry(node.body, "exposes")?.value),
    listens: occurrencesFromNode(findObjectEntry(node.body, "listens")?.value),
  };
  index.boundaries.push(boundary);
}


export function edgeInfoFromRelationship(node: RelationshipNode): EdgeInfo {
  if (node.relationshipKind !== "edge") {
    return { seededInGraphs: new Set(), grafted: false };
  }
  const from = firstReferenceOccurrence(node.from);
  const to = firstReferenceOccurrence(node.to);
  const relation = node.explicit ? firstReferenceOccurrence(node.relation) : undefined;
  return {
    source: node.source,
    from: from?.name,
    fromSource: from?.source,
    relation: relation?.name,
    relationSource: relation?.source,
    to: to?.name,
    toSource: to?.source,
    seededInGraphs: new Set(),
    grafted: false,
  };
}

export function importInfoFromDirective(node: DirectiveNode, bindingName?: string): ImportInfo | undefined {
  if (node.body?.kind !== "Object") return undefined;
  const fromEntry = findObjectEntry(node.body, "from");
  const fromValue = fromEntry?.value;
  const from = fromValue?.kind === "Literal" && fromValue.literalKind === "string" ? fromValue.value : undefined;
  if (!from) return undefined;
  return {
    bindingName,
    from,
    fromSource: fromValue?.source,
    imports: occurrencesFromNode(findObjectEntry(node.body, "imports")?.value),
    domain: directiveDomain(node),
  };
}
