import { parseInjectedTatFragment } from "../../../parser/parseInjectedFlowFragment.js";
import type {
  BindingNode,
  DirectiveNode,
  FlowStepNode,
} from "../../../ast/nodes.js";
import type {
  V3FlowTarget,
  V3RuntimeContext,
  V3RuntimeEvent,
} from "../../context.js";
import { evaluateReadBinding } from "../../bindings/evaluateReadBinding.js";
import { recordRuntimeEvent, runtimeError } from "../../events.js";
import { executeFlowSteps, type ProjectionBucket } from "../executeFlowSteps.js";
import {
  literalString,
  referenceValue,
  runInjectionHook,
  validateInjectedBindings,
  validateInjectedFlowSteps,
} from "./stepHelpers.js";

export function executeInjectionStep(
  directive: DirectiveNode,
  context: V3RuntimeContext,
  target: V3FlowTarget,
  projections: ProjectionBucket,
): void {
  if (directive.name !== "inject") return;

  const hookRef = referenceValue(directive.args[0]);
  const fileName = literalString(directive.args[1]);
  if (!hookRef) return;

  const hook = context.options?.injections?.[hookRef];
  if (!hook) {
    runtimeError(context, `Missing injection hook "${hookRef}".`);
    return;
  }

  if (fileName !== hook.fileName) {
    runtimeError(
      context,
      `Injection hook "${hookRef}" expected file "${hook.fileName}" but received "${fileName ?? ""}".`,
    );
    return;
  }

  const generatedTat = runInjectionHook(hookRef, hook.run, context, target);

  const injectionEvent: V3RuntimeEvent = {
    type: "injection",
    ...(target.type === "graph"
      ? { graph: target.id }
      : target.type === "network"
        ? { network: target.id }
        : { detail: { pattern: target.name } }),
    hook: hookRef,
    file: fileName,
    generatedTat,
    diagnostics: {
      parse: "success",
      validation: "success",
      errors: [],
    },
    executedSteps: [],
  };

  recordRuntimeEvent(context, target, injectionEvent);

  let steps: FlowStepNode[] = [];
  let bindings: BindingNode[] = [];

  try {
    const fragment = parseInjectedTatFragment(generatedTat);
    steps = fragment.steps;
    bindings = fragment.bindings;

    if (fragment.patternDeclarations.length > 0) {
      throw new Error(
        "Pattern declarations are not allowed in injected TAT. Inject pattern instances instead.",
      );
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to parse injected TAT.";

    injectionEvent.diagnostics = {
      parse: "error",
      validation: "error",
      errors: [message],
    };

    runtimeError(context, message);
    return;
  }

  const validationErrors = [
    ...validateInjectedFlowSteps(steps),
    ...validateInjectedBindings(bindings),
  ];

  if (validationErrors.length > 0) {
    injectionEvent.diagnostics = {
      parse: "success",
      validation: "error",
      errors: validationErrors,
    };

    validationErrors.forEach((message) => runtimeError(context, message));
    return;
  }

  const startEventIndex = context.events.length;

  for (const binding of bindings) {
    context.bindings[binding.name.name] = evaluateReadBinding(binding, context);
  }

  executeFlowSteps(steps, context, target, projections);

  injectionEvent.executedSteps = context.events.slice(startEventIndex);
}