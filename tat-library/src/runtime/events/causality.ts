import type { V3RuntimeEvent } from "../context.js";

export function withCausality(
  event: V3RuntimeEvent,
  stepIndex: number,
  causedBy?: number | string,
): V3RuntimeEvent {
  return {
    ...event,
    stepIndex,
    causedBy,
  };
}

export function causalChain(
  events: V3RuntimeEvent[],
  fromStep: number,
  depth: number | "full",
): V3RuntimeEvent[] {
  const byStep = new Map<number, V3RuntimeEvent>();
  for (const event of events) {
    if (typeof event.stepIndex === "number") byStep.set(event.stepIndex, event);
  }

  const chain: V3RuntimeEvent[] = [];
  let current = byStep.get(fromStep);
  let remaining = depth === "full" ? Number.POSITIVE_INFINITY : depth;

  while (current && remaining > 0) {
    chain.push(current);
    const causedBy = current.causedBy;
    current = typeof causedBy === "number" ? byStep.get(causedBy) : undefined;
    remaining -= 1;
  }

  return chain;
}
