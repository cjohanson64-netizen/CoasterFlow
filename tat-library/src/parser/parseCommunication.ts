import type { Token } from "../lexer/tokens/types.js";
import type {
  CommunicationEndpointDomain,
  CommunicationEndpointNode,
  CommunicationStatementNode,
  IdentifierNode,
  ObjectNode,
  PathNode,
  TatNode,
} from "../ast/nodes.js";
import type { SourceSpan } from "../diagnostics/sourceSpan.js";
import { parseCallArgs } from "./parseInvocation.js";

export interface CommunicationParser {
  peek(): Token;
  previous(): Token;
  check(type: "LocalTraversal" | "BoundaryTraversal" | "Dot" | "LeftBrace"): boolean;
  match(type: "LocalTraversal" | "BoundaryTraversal" | "Dot"): boolean;
  consume(type: "CommunicationSurface" | "Identifier" | "LeftParen" | "RightParen" | "LocalTraversal" | "BoundaryTraversal", message: string): Token;
  spanFrom(startInput: Token | SourceSpan | undefined, endInput: Token | SourceSpan | undefined): SourceSpan;
  parseIdentifier(): IdentifierNode;
  parseObject(): ObjectNode;
  parseValueExpression(): TatNode;
}

export function parseCommunicationStatement(parser: CommunicationParser): CommunicationStatementNode {
  const start = parser.peek();
  const endpoint = parseCommunicationEndpoint(parser);

  const directionToken = parser.match("LocalTraversal")
    ? parser.previous()
    : parser.consume("BoundaryTraversal", "Expected './' or '../' after communication endpoint.");

  const channel = parser.check("LeftBrace") ? undefined : parseCommunicationChannel(parser);
  const body = parser.parseObject();

  return {
    kind: "CommunicationStatement",
    endpoint,
    direction: directionToken.type === "LocalTraversal" ? "emit" : "receive",
    channel,
    body,
    source: parser.spanFrom(start, body.source),
  };
}

function parseCommunicationEndpoint(parser: CommunicationParser): CommunicationEndpointNode {
  const start = parser.consume("CommunicationSurface", "Expected '$/' communication surface.");
  const domain = parser.parseIdentifier().name as CommunicationEndpointDomain;
  parser.consume("LeftParen", "Expected '(' after communication endpoint domain.");
  const args = parseCallArgs(parser, "RightParen");
  const end = parser.consume("RightParen", "Expected ')' after communication endpoint arguments.");

  return {
    kind: "CommunicationEndpoint",
    domain,
    args,
    source: parser.spanFrom(start, end),
  };
}

function parseCommunicationChannel(parser: CommunicationParser): IdentifierNode | PathNode {
  const start = parser.peek();
  const parts = [parser.parseIdentifier()];

  while (parser.match("Dot")) {
    parts.push(parser.parseIdentifier());
  }

  if (parts.length === 1) return parts[0];
  return {
    kind: "Path",
    parts,
    source: parser.spanFrom(start, parts[parts.length - 1].source),
  };
}
