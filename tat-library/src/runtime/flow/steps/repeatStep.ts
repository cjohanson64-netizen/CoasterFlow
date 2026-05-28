import type { DirectiveNode } from "../../../ast/nodes.js";
import type {
  V3FlowTarget,
  V3RuntimeContext,
  V3RuntimeEvent,
} from "../../context.js";
import { evaluateV3Value } from "../../evaluation/evaluateValue.js";
import { truthy } from "../../executeGate.js";
import { recordRuntimeEvent } from "../../events.js";
import {
  executeFlowSteps,
  type ProjectionBucket,
} from "../executeFlowSteps.js";
import { findEntryValue } from "./stepHelpers.js";

export function executeRepeat(
  directive: DirectiveNode,
  context: V3RuntimeContext,
  target: V3FlowTarget,
  projections: ProjectionBucket,
): void {
  const body = directive.body?.kind === "Object" ? directive.body : undefined;
  const actionValue = body ? findEntryValue(body, "action") : undefined;
  if (!body || actionValue?.kind !== "FlowBody") return;

  const maxIterationsNode = findEntryValue(body, "maxIterations");

  if (!maxIterationsNode) {
    context.diagnostics.push({
      severity: "error",
      message: "@repeat requires maxIterations.",
    });
    return;
  }

  const evaluationContext = target.type === "graph"
    ? { runtime: context, graph: target }
    : target.type === "network"
      ? { runtime: context, network: target }
      : { runtime: context };

  const limitValue = evaluateV3Value(maxIterationsNode, evaluationContext);

  const limit =
    typeof limitValue === "number" && Number.isFinite(limitValue)
      ? Math.max(0, Math.floor(limitValue))
      : undefined;
  const whileCondition = findEntryValue(body, "while");
  const overSelection = findEntryValue(body, "over");
  const repeatEvent: V3RuntimeEvent = {
    type: "repeat",
    ...(target.type === "graph"
      ? { graph: target.id }
      : target.type === "network"
        ? { network: target.id }
        : { detail: { pattern: target.name } }),
    iterations: 0,
    limit,
    stoppedBy: "none",
    executedSteps: [],
  };
  recordRuntimeEvent(context, target, repeatEvent);
  const repeatEventIndex = context.events.length - 1;

  let iterations = 0;
  let stoppedBy: V3RuntimeEvent["stoppedBy"] = "none";
  const startEventIndex = context.events.length;

  while (limit === undefined || iterations < limit) {
    if (
      whileCondition &&
      !truthy(
        evaluateV3Value(whileCondition, evaluationContext),
      )
    ) {
      stoppedBy = "while";
      break;
    }

    if (overSelection) {
      const overValue = evaluateV3Value(overSelection, evaluationContext);
      const overItems = selectedItems(overValue);
      if (overItems && overItems.length === 0) {
        stoppedBy = "over";
        break;
      }
    }

    const beforeIterationEventCount = context.events.length;
    executeFlowSteps(actionValue.steps, context, target, projections);
    const iterationEvents = context.events.slice(beforeIterationEventCount);
    const producedMutation = iterationEvents.some((event) => event.type === "mutation" && Array.isArray(event.changes) && event.changes.length > 0);
    iterations += 1;

    if (!producedMutation) {
      stoppedBy = "stable";
      break;
    }
  }

  if (stoppedBy === "none" && limit !== undefined && iterations >= limit) {
    stoppedBy = "times";
  }

  const executedSteps = context.events.slice(startEventIndex);
  const finalizedRepeatEvent = {
    ...context.events[repeatEventIndex],
    iterations,
    stoppedBy,
    executedSteps,
  };
  context.events[repeatEventIndex] = finalizedRepeatEvent;
}



function selectedItems(value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && "items" in value && Array.isArray((value as { items: unknown }).items)) {
    return (value as { items: unknown[] }).items;
  }
  return undefined;
}
