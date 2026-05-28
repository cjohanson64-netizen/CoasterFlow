import type { DirectiveNode, TatNode } from "../../ast/nodes.js";

export function isSeedDirective(node: TatNode): node is DirectiveNode {
  return node.kind === "Directive" && node.name === "seed";
}

export function isReadDirective(node: TatNode): node is DirectiveNode {
  return (
    node.kind === "Directive" &&
    (node.name === "derive" ||
      node.name === "query" ||
      node.name === "traverse" ||
      node.name === "match" ||
      node.name === "select" ||
      node.name === "weigh" ||
      node.name === "who" ||
      node.name === "what" ||
      node.name === "where" ||
      node.name === "when" ||
      node.name === "why" ||
      node.name === "how" ||
      node.name === "import")
  );
}
