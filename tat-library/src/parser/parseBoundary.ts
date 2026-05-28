import type { Token } from "../lexer/tokens/types.js";
import type { BoundaryDeclarationNode, IdentifierNode, ObjectNode } from "../ast/nodes.js";
import type { SourceSpan } from "../diagnostics/sourceSpan.js";

export interface BoundaryParser {
  peek(): Token;
  consume(type: "Identifier" | "BoundaryDeclare", message: string): Token;
  spanFrom(startInput: Token | SourceSpan | undefined, endInput: Token | SourceSpan | undefined): SourceSpan;
  parseIdentifier(): IdentifierNode;
  parseObject(): ObjectNode;
}

export function parseBoundaryDeclaration(parser: BoundaryParser): BoundaryDeclarationNode {
  const start = parser.peek();
  const name = parser.parseIdentifier();
  parser.consume("BoundaryDeclare", "Expected ':/'' after boundary name.");
  const body = parser.parseObject();

  return {
    kind: "BoundaryDeclaration",
    name,
    body,
    source: parser.spanFrom(start, body.source),
  };
}
