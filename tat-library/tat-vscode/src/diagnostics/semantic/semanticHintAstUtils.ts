import type { DirectiveNode, IdentifierNode, ObjectEntryNode, ObjectNode, PathNode, TatNode } from "../../../../src/ast/nodes";
import type { SourceSpan } from "../../../../src/diagnostics/sourceSpan";
import type { Occurrence } from "./semanticHintTypes";

export function directiveDomain(node: DirectiveNode): string | undefined {
  return node.args[0] ? referenceName(node.args[0]) : undefined;
}

export function findObjectEntry(body: ObjectNode, name: string): ObjectEntryNode | undefined {
  return body.entries.find((entry): entry is ObjectEntryNode => entry.kind === "ObjectEntry" && keyName(entry.key) === name);
}

export function firstOccurrenceFromEntry(body: ObjectNode, key: string): Occurrence | undefined {
  return firstReferenceOccurrence(findObjectEntry(body, key)?.value);
}

export function keyName(key: ObjectEntryNode["key"]): string | undefined {
  if (key.kind === "Identifier") return key.name;
  if (key.kind === "Path") return key.parts.map((part) => part.name).join(".");
  if (key.kind === "Literal" && key.literalKind === "string") return key.value;
  return undefined;
}

export function referenceName(node: TatNode): string | undefined {
  if (node.kind === "Identifier") return node.name;
  if (node.kind === "Path") return node.parts.map((part) => part.name).join(".");
  if (node.kind === "Literal" && node.literalKind === "string") return node.value;
  return undefined;
}

export function firstReferenceOccurrence(node: TatNode | undefined): Occurrence | undefined {
  if (!node) return undefined;
  if (node.kind === "Identifier") return { name: node.name, source: node.source };
  if (node.kind === "Path") {
    const first = node.parts[0];
    return first ? { name: first.name, source: first.source } : undefined;
  }
  if (node.kind === "Literal" && node.literalKind === "string") return { name: node.value, source: node.source };
  return undefined;
}

export function referenceOccurrence(node: IdentifierNode | PathNode): Occurrence {
  if (node.kind === "Identifier") return { name: node.name, source: node.source };
  const first = node.parts[0];
  return { name: first?.name ?? "", source: first?.source ?? node.source };
}

export function occurrencesFromNode(node: TatNode | undefined): Occurrence[] {
  if (!node) return [];
  if (node.kind === "Array") return node.items.flatMap((item) => occurrencesFromNode(item));
  const occurrence = firstReferenceOccurrence(node);
  return occurrence ? [occurrence] : [];
}

export function addOccurrence(map: Map<string, SourceSpan[]>, occurrence: Occurrence): void {
  const list = map.get(occurrence.name) ?? [];
  if (occurrence.source) list.push(occurrence.source);
  map.set(occurrence.name, list);
}

export function statePathFromTarget(node: IdentifierNode | PathNode): { target: string; key: string; source?: SourceSpan } | undefined {
  if (node.kind !== "Path" || node.parts.length < 2) return undefined;
  return { target: node.parts[0].name, key: node.parts.slice(1).map((part) => part.name).join("."), source: node.parts[0].source ?? node.source };
}

export function statePathFromKey(node: ObjectEntryNode["key"]): { target: string; key: string; source?: SourceSpan } | undefined {
  if (node.kind === "Path" && node.parts.length >= 2) {
    return { target: node.parts[0].name, key: node.parts.slice(1).map((part) => part.name).join("."), source: node.parts[0].source ?? node.source };
  }
  const name = keyName(node);
  if (!name || !name.includes(".")) return undefined;
  const [target, ...rest] = name.split(".");
  return { target, key: rest.join("."), source: node.source };
}

