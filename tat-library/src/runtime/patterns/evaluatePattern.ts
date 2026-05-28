import type { ObjectEntryNode, PatternDeclarationNode, TatNode } from "../../ast/nodes.js";
import type { V3EvaluationContext } from "../evaluation/evaluateValue.js";
import { evaluateV3Value } from "../evaluation/evaluateValue.js";
import { keyName } from "../evaluation/readHelpers.js";
import type { V3PatternInstanceValue } from "./patternValue.js";

export function evaluatePatternInstance(
  pattern: PatternDeclarationNode,
  args: TatNode[],
  context: V3EvaluationContext,
): V3PatternInstanceValue {
  const argValues = args.map((arg) => evaluateV3Value(arg, context));
  const scopedContext = createPatternContext(pattern, argValues, context);
  const bindBlock = pattern.body.entries.find(
    (entry): entry is ObjectEntryNode => entry.kind === "ObjectEntry" && keyName(entry.key) === "bind",
  )?.value;

  const bindings: Record<string, unknown> = {};
  if (bindBlock?.kind === "Object") {
    for (const entry of bindBlock.entries) {
      if (entry.kind !== "Assignment") continue;
      const target = entry.target.kind === "Identifier"
        ? entry.target.name
        : entry.target.parts.map((part) => part.name).join(".");
      bindings[target] = evaluateV3Value(entry.value, scopedContext);
    }
  }

  return {
    type: "patternInstance",
    name: pattern.name.name,
    args: argValues,
    bindings,
    node: pattern,
  };
}

function createPatternContext(
  pattern: PatternDeclarationNode,
  argValues: unknown[],
  context: V3EvaluationContext,
): V3EvaluationContext {
  const scopedBindings = { ...context.runtime.bindings };

  pattern.params.forEach((param, index) => {
    scopedBindings[param.name] = {
      type: "read",
      value: argValues[index],
      node: param,
    };
  });

  return {
    ...context,
    runtime: {
      ...context.runtime,
      bindings: scopedBindings,
    },
  };
}
