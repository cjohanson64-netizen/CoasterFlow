import type { Token } from "../lexer/tokens/types.js";
import type { IdentifierNode, ObjectNode, PatternDeclarationNode } from "../ast/nodes.js";
import type { SourceSpan } from "../diagnostics/sourceSpan.js";

export interface PatternParser {
  peek(): Token;
  check(type: "RightParen"): boolean;
  match(type: "Comma"): boolean;
  consume(type: "Identifier" | "LeftParen" | "RightParen" | "Assign", message: string): Token;
  spanFrom(startInput: Token | SourceSpan | undefined, endInput: Token | SourceSpan | undefined): SourceSpan;
  parseIdentifier(): IdentifierNode;
  parseObject(): ObjectNode;
}

export function parsePatternDeclaration(parser: PatternParser): PatternDeclarationNode {
  const start = parser.peek();
  const name = parser.parseIdentifier();
  parser.consume("LeftParen", "Expected '(' after pattern name.");
  const params = parsePatternParams(parser);
  parser.consume("RightParen", "Expected ')' after pattern parameters.");
  parser.consume("Assign", "Expected '=' after pattern declaration head.");
  const body = parser.parseObject();

  return {
    kind: "PatternDeclaration",
    name,
    params,
    body,
    source: parser.spanFrom(start, body.source),
  };
}

function parsePatternParams(parser: PatternParser): IdentifierNode[] {
  const params: IdentifierNode[] = [];
  if (parser.check("RightParen")) return params;

  do {
    params.push(parser.parseIdentifier());
  } while (parser.match("Comma") && !parser.check("RightParen"));

  return params;
}
