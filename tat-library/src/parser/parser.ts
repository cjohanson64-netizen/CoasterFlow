import type { Token, TokenType } from "../lexer/tokens/types.js";
import { ParseError } from "./errors.js";
import { parseArray } from "./parseArray.js";
import { parseAssignment } from "./parseAssignment.js";
import { parseBinding } from "./parseBinding.js";
import { parseBoundaryDeclaration } from "./parseBoundary.js";
import { parseBoundaryContract } from "./parseBoundaryContract.js";
import { parseCommunicationStatement } from "./parseCommunication.js";
import { parseDirective } from "./parseDirective.js";
import { isFlowBodyStart, parseFlow, parseFlowBody } from "./parseFlow.js";
import { finishCall } from "./parseInvocation.js";
import { parseLiteral } from "./parseLiteral.js";
import { parseModuleDeclaration } from "./parseModuleDeclaration.js";
import { parseNodeDefinition } from "./parseNodeDefinition.js";
import { parseObject } from "./parseObject.js";
import { parsePatternDeclaration } from "./parsePattern.js";
import { parseIdentifier, parseReference } from "./parseReference.js";
import {
  isEdgeRelationshipStart,
  isGraphRelationshipStart,
  parseEdgeRelationship,
  parseGraphRelationship,
} from "./parseRelationship.js";
import type {
  ArrayNode,
  BindingNode,
  BoundaryDeclarationNode,
  BoundaryContractNode,
  CommunicationStatementNode,
  BridgeDefinitionNode,
  DirectiveNode,
  FlowBodyNode,
  IdentifierNode,
  LiteralNode,
  NodeDefinitionNode,
  ObjectNode,
  PatternDeclarationNode,
  PathNode,
  ModuleDeclarationNode,
  ProgramNode,
  RelationshipNode,
  TatNode,
} from "../ast/nodes.js";
import type { SourceSpan } from "../diagnostics/sourceSpan.js";

type ReferenceNode = IdentifierNode | PathNode;

export class V3Parser {
  private current = 0;

  constructor(private readonly tokens: Token[]) {}

  parseProgram(): ProgramNode {
    const start = this.peek();
    const module = this.parseRequiredModuleDeclaration();
    const body: TatNode[] = [];

    this.match("Comma");
    while (!this.isAtEnd()) {
      if (this.checkIdentifierValue("MODULE")) {
        throw new ParseError("MODULE declaration must be the first statement in a TAT file.", this.peek());
      }
      body.push(this.parseStatement());
      this.match("Comma");
    }

    return {
      kind: "Program",
      module,
      body,
      source: this.spanFrom(start, this.previous()),
    };
  }

  parseRequiredModuleDeclaration(): ModuleDeclarationNode {
    if (!this.checkIdentifierValue("MODULE")) {
      throw new ParseError("TAT files must begin with MODULE ::: <role>.", this.peek());
    }

    return parseModuleDeclaration(this);
  }

  private parseStatement(): TatNode {
    if (this.checkIdentifierValue("import")) {
      throw new ParseError("Legacy import syntax is retired. Use @import(domain) { ... }.", this.peek());
    }

    if (this.checkIdentifierValue("export")) {
      throw new ParseError("Legacy export syntax is retired. Use @export(domain) { ... }.", this.peek());
    }

    if (this.isPatternDeclarationStart()) {
      return parsePatternDeclaration(this);
    }

    if (this.check("Identifier") && this.checkNext("BoundaryDeclare")) {
      return parseBoundaryDeclaration(this);
    }

    if (this.check("Identifier") && this.checkNext("BoundaryContract")) {
      return parseBoundaryContract(this);
    }

    if (this.check("CommunicationSurface")) {
      return parseCommunicationStatement(this);
    }

    if (this.check("Identifier") && this.checkNext("SemanticBind")) {
      return parseBinding(this);
    }

    if (this.check("At")) {
      return this.parseDirective();
    }

    if (isGraphRelationshipStart(this)) {
      return parseGraphRelationship(this);
    }

    return this.parseValueExpression();
  }

  parseValueExpression(): TatNode {
    if (this.isAssignmentStart()) {
      return this.parseAssignment();
    }

    return parseFlow(this);
  }

  parseAssignment() {
    return parseAssignment(this);
  }

  parseDirective(): DirectiveNode {
    return parseDirective(this);
  }

  parseBraceBody(): ObjectNode | FlowBodyNode {
    return isFlowBodyStart(this) ? this.parseFlowBody() : this.parseObject();
  }

  parseFlowBody(): FlowBodyNode {
    return parseFlowBody(this);
  }

  parseEdgeRelationship(): RelationshipNode {
    return parseEdgeRelationship(this);
  }

  parseNodeDefinition(): NodeDefinitionNode | BridgeDefinitionNode {
    return parseNodeDefinition(this);
  }

  parseObject(): ObjectNode {
    return parseObject(this);
  }

  parsePatternDeclaration(): PatternDeclarationNode {
    return parsePatternDeclaration(this);
  }

  parseBoundaryDeclaration(): BoundaryDeclarationNode {
    return parseBoundaryDeclaration(this);
  }

  parseBoundaryContract(): BoundaryContractNode {
    return parseBoundaryContract(this);
  }

  parseCommunicationStatement(): CommunicationStatementNode {
    return parseCommunicationStatement(this);
  }

  parseArray(): ArrayNode {
    return parseArray(this);
  }

  finishCall(callee: ReferenceNode) {
    return finishCall(this, callee);
  }

  parseReference(): ReferenceNode {
    return parseReference(this);
  }

  parseIdentifier(): IdentifierNode {
    return parseIdentifier(this);
  }

  parseLiteral(): LiteralNode {
    return parseLiteral(this);
  }

  isPatternDeclarationStart(): boolean {
    if (!this.check("Identifier") || this.peekN(1).type !== "LeftParen") return false;

    let depth = 0;
    let lookahead = 1;
    while (!this.isAtEnd()) {
      const type = this.peekN(lookahead).type;
      if (type === "LeftParen") depth += 1;
      if (type === "RightParen") {
        depth -= 1;
        if (depth === 0) return this.peekN(lookahead + 1).type === "Assign";
      }
      lookahead += 1;
    }

    return false;
  }

  isAssignmentStart(): boolean {
    if (!this.check("Identifier")) return false;

    let lookahead = 1;
    while (this.peekN(lookahead).type === "Dot") {
      lookahead += 1;
      if (this.peekN(lookahead).type !== "Identifier") return false;
      lookahead += 1;
    }

    return this.peekN(lookahead).type === "Assign" || this.peekN(lookahead).type === "SemanticBind";
  }

  isEdgeRelationshipStart(): boolean {
    return isEdgeRelationshipStart(this);
  }

  isFlowBodyStart(): boolean {
    return isFlowBodyStart(this);
  }

  match(type: TokenType): boolean {
    if (!this.check(type)) return false;
    this.advance();
    return true;
  }

  consume(type: TokenType, message: string): Token {
    if (this.check(type)) return this.advance();
    throw new ParseError(message, this.peek());
  }

  check(type: TokenType): boolean {
    return !this.isAtEnd() && this.peek().type === type;
  }

  private checkNext(type: TokenType): boolean {
    return this.peekN(1).type === type;
  }

  consumeIdentifierValue(value: string, message: string): Token {
    if (this.checkIdentifierValue(value)) return this.advance();
    throw new ParseError(message, this.peek());
  }

  private checkIdentifierValue(value: string): boolean {
    return this.check("Identifier") && this.peek().value === value;
  }

  advance(): Token {
    if (!this.isAtEnd()) this.current += 1;
    return this.previous();
  }

  isAtEnd(): boolean {
    return this.peek().type === "EOF";
  }

  peek(): Token {
    return this.tokens[this.current];
  }

  peekN(offset: number): Token {
    return this.tokens[this.current + offset] ?? this.tokens[this.tokens.length - 1];
  }

  previous(): Token {
    return this.tokens[this.current - 1];
  }

  spanFrom(
    startInput: Token | SourceSpan | undefined,
    endInput: Token | SourceSpan | undefined,
  ): SourceSpan {
    const fallback = this.toSpan(this.peek()) ?? {
      start: 0,
      end: 0,
      line: 1,
      column: 1,
    };
    const start = this.toSpan(startInput) ?? fallback;
    const end = this.toSpan(endInput) ?? start;

    return {
      start: start.start,
      end: end.end,
      line: start.line,
      column: start.column,
    };
  }

  private toSpan(input: Token | SourceSpan | undefined): SourceSpan | undefined {
    if (!input) return undefined;
    if ("type" in input) {
      return input.span ?? {
        start: input.index,
        end: input.index + input.value.length,
        line: input.line,
        column: input.column,
      };
    }

    return input;
  }

  tokenFromSpan(span: Token | SourceSpan): Token {
    if ("type" in span) return span;
    const source = this.toSpan(span);

    return {
      type: "Unknown",
      value: "",
      line: span.line,
      column: span.column,
      index: span.start,
      span: source,
    };
  }
}
