import type { V3FlowTarget, V3RuntimeContext, V3RuntimeEvent } from "./context.js";
import { isGraphInstance, isNetworkInstance } from "./evaluation/typeGuards.js";

export type { V3MutationChange, V3RuntimeEvent } from "./context.js";

export function recordRuntimeEvent(context: V3RuntimeContext, target: V3FlowTarget, event: V3RuntimeEvent): V3RuntimeEvent {
  const stepIndex = typeof event.stepIndex === "number" ? event.stepIndex : context.events.length;
  const causalEvent: V3RuntimeEvent = {
    ...event,
    stepIndex,
    causedBy: event.causedBy ?? context.currentCause,
    sourceDirective: event.sourceDirective ?? event.directive ?? event.projection ?? event.name ?? event.type,
  };

  context.events.push(causalEvent);
  context.currentCause = stepIndex;
  if (isGraphInstance(target)) {
    target.history.push(causalEvent);
    return causalEvent;
  }

  if (!isNetworkInstance(target)) return causalEvent;

  const op = causalEvent.directive === "graft" || causalEvent.directive === "prune" || causalEvent.directive === "update"
    ? causalEvent.directive
    : causalEvent.type === "projection"
      ? "project"
      : undefined;
  if (op) {
    target.history.push({
      op,
      target: target.id,
      added: causalEvent.detail?.added as Record<string, string[]> | undefined,
      removed: causalEvent.detail?.removed as Record<string, string[]> | undefined,
      reason: typeof causalEvent.detail?.reason === "string" ? causalEvent.detail.reason : undefined,
    });
  }

  return causalEvent;
}

export function runtimeError(context: V3RuntimeContext, message: string): void {
  context.diagnostics.push({
    severity: "error",
    message,
  });
}
