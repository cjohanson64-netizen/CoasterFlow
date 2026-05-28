import type {
  DirectiveNode,
  IdentifierNode,
  LiteralNode,
  ObjectEntryNode,
  ObjectNode,
  PathNode,
  TatNode,
} from "../../ast/nodes.js";

export function findObjectEntry(body: ObjectNode, key: string): ObjectEntryNode | undefined {
  return body.entries.find(
    (entry): entry is ObjectEntryNode => entry.kind === "ObjectEntry" && keyName(entry.key) === key,
  );
}

export function keyName(key: IdentifierNode | PathNode | LiteralNode): string | undefined {
  if (key.kind === "Identifier") return key.name;
  if (key.kind === "Path") return key.parts.map((part) => part.name).join(".");
  if (key.literalKind === "string") return key.value;
  return undefined;
}

export function valueName(node: TatNode): string | undefined {
  if (node.kind === "Identifier") return node.name;
  if (node.kind === "Literal" && node.literalKind === "string") return node.value;
  return undefined;
}

export function getFirstIdentifierArg(node: DirectiveNode): string | undefined {
  const arg = node.args[0];
  return arg?.kind === "Identifier" ? arg.name : undefined;
}

export function isNumberLiteral(node: TatNode): node is LiteralNode & { literalKind: "number"; value: number } {
  return node.kind === "Literal" && node.literalKind === "number";
}
