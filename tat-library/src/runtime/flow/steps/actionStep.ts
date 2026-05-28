import type { InvocationNode } from "../../../ast/nodes.js";
import type { V3FlowTarget, V3RuntimeContext } from "../../context.js";
import { recordRuntimeEvent, runtimeError } from "../../events.js";
import { executeFlowSteps, type ProjectionBucket } from "../executeFlowSteps.js";
import { createScopedContext, invocationArgValue, referenceValue } from "./stepHelpers.js";

export function executeActionInvocation(
  invocation: InvocationNode,
  context: V3RuntimeContext,
  target: V3FlowTarget,
  projections: ProjectionBucket,
): void {
  const actionName = referenceValue(invocation.callee);
  const constructor = actionName ? context.bindings[actionName] : undefined;
  if (!actionName || constructor?.type !== "constructor" || constructor.constructorKind !== "action") {
    runtimeError(context, "Action invocation runtime is not implemented yet.");
    return;
  }

  const actionTarget = resolveActionTarget(invocation, context, target);
  const args = invocation.args.map((arg) => invocationArgValue(arg, context, actionTarget));
  const scopedContext = createScopedContext(context, constructor.params, args, invocation.args);
  const actionEvent = recordRuntimeEvent(context, actionTarget, {
    type: "action",
    ...(actionTarget.type === "graph"
      ? { graph: actionTarget.id }
      : actionTarget.type === "network"
        ? { network: actionTarget.id }
        : { detail: { pattern: actionTarget.name } }),
    name: actionName,
    args,
  });

  if (constructor.body?.kind === "FlowBody") {
    scopedContext.currentCause = actionEvent.stepIndex;
    executeFlowSteps(constructor.body.steps, scopedContext, actionTarget, projections);
    context.currentCause = scopedContext.currentCause;
  }
}


function resolveActionTarget(
  invocation: InvocationNode,
  context: V3RuntimeContext,
  fallback: V3FlowTarget,
): V3FlowTarget {
  const firstArg = invocation.args[0];
  const name = firstArg ? referenceValue(firstArg) : undefined;
  if (name) {
    const binding = context.bindings[name];
    if (binding?.type === "graph" || binding?.type === "network") return binding;
    if (context.graphs[name]) return context.graphs[name];
    if (context.networks[name]) return context.networks[name];
  }
  return fallback;
}
