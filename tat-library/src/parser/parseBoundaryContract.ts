import type { BoundaryContractNode, IdentifierNode, ObjectNode, PathNode } from "../ast/nodes.js";
import type { Token } from "../lexer/tokens/types.js";
import type { SourceSpan } from "../diagnostics/sourceSpan.js";

type ReferenceNode = IdentifierNode | PathNode;

export interface BoundaryContractParser {
  peek(): Token;
  consume(type: "BoundaryContract", message: string): Token;
  parseReference(): ReferenceNode;
  parseObject(): ObjectNode;
  spanFrom(startInput: Token | SourceSpan | undefined, endInput: Token | SourceSpan | undefined): SourceSpan;
}

export function parseBoundaryContract(parser: BoundaryContractParser): BoundaryContractNode {
  const start = parser.peek();
  const from = parser.parseReference();
  parser.consume("BoundaryContract", 'Expected "::/" between boundary contract endpoints.');
  const to = parser.parseReference();
  const body = parser.parseObject();
  return {
    kind: "BoundaryContract",
    from,
    to,
    body,
    source: parser.spanFrom(start, body.source),
  };
}
