import type { PatternDeclarationNode } from "../../ast/nodes.js";

export interface V3PatternConstructorValue {
  type: "patternConstructor";
  name: string;
  params: string[];
  node: PatternDeclarationNode;
}

export interface V3PatternInstanceValue {
  type: "patternInstance";
  name: string;
  args: unknown[];
  bindings: Record<string, unknown>;
  node: PatternDeclarationNode;
}
