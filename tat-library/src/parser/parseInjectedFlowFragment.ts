import type { BindingNode, FlowStepNode, PatternDeclarationNode, ProgramNode } from "../ast/nodes.js";
import { parseV3Program } from "./parseProgram.js";

export interface InjectedTatFragment {
  steps: FlowStepNode[];
  bindings: BindingNode[];
  patternDeclarations: PatternDeclarationNode[];
}

export function parseInjectedFlowFragment(source: string): FlowStepNode[] {
  return parseInjectedTatFragment(source).steps;
}

export function parseInjectedTatFragment(source: string): InjectedTatFragment {
  const flow = tryParseFlowFragment(source);
  if (flow) return flow;

  const program = parseV3Program(source);
  return fragmentFromProgram(program);
}

function tryParseFlowFragment(source: string): InjectedTatFragment | undefined {
  const trimmedSource = source.trim();

  for (const role of ["graph", "network"]) {
    try {
      const program = parseV3Program(`MODULE ::: <${role}> {
  id: injectedFragmentModule,
  access: public,
  mode: mutable,
}

injected := @seed(${role}) {}
  ${trimmedSource}
`);

      const statement = program.body.find(
        (entry) => entry.kind === "Binding" && entry.name.name === "injected",
      );

      if (statement?.kind === "Binding" && statement.value.kind === "Flow") {
        return {
          steps: statement.value.steps,
          bindings: [],
          patternDeclarations: [],
        };
      }
    } catch {
      continue;
    }
  }

  return undefined;
}

function fragmentFromProgram(program: ProgramNode): InjectedTatFragment {
  const bindings: BindingNode[] = [];
  const patternDeclarations: PatternDeclarationNode[] = [];

  for (const statement of program.body) {
    if (statement.kind === "Binding") bindings.push(statement);
    if (statement.kind === "PatternDeclaration") patternDeclarations.push(statement);
  }

  return {
    steps: [],
    bindings,
    patternDeclarations,
  };
}
