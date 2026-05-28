import type { V3RuntimeEvent } from "../context.js";
import { causalChain } from "../events/causality.js";

export type HowDepth = number | "full";

export function buildHowOutput(events: V3RuntimeEvent[], depth: HowDepth = 1): Record<string, unknown> {
  const latest = latestStep(events);
  const selectedEvents = latest === undefined
    ? events
    : causalChain(events, latest, depth);

  return {
    kind: "how",
    depth,
    steps: selectedEvents.map(summarizeHowEvent),
  };
}

export function summarizeHowEvent(event: V3RuntimeEvent): Record<string, unknown> {
  const causal = {
    stepIndex: event.stepIndex,
    causedBy: event.causedBy,
    sourceDirective: event.sourceDirective,
  };

  if (event.type === "gate") return { type: "gate", operator: event.operator, passed: event.passed, ...causal };
  if (event.type === "action") return { type: "action", name: event.name, args: event.args ?? [], ...causal };
  if (event.type === "mutation") {
    return {
      type: "mutation",
      directive: event.directive,
      domain: event.domain,
      paths: (event.changes ?? []).map((change) => change.path),
      ...causal,
    };
  }
  if (event.type === "projection") return { type: "projection", directive: event.projection, ...causal };
  if (event.type === "repeat") {
    return {
      type: "repeat",
      iterations: event.iterations,
      stoppedBy: event.stoppedBy,
      ...causal,
    };
  }
  if (event.type === "communication") {
    return {
      type: "communication",
      channel: event.event,
      graph: event.graph,
      direction: event.detail?.direction,
      boundary: event.detail?.boundary,
      from: event.detail?.from,
      diagnostics: event.detail?.diagnostics,
      ...causal,
    };
  }
  if (event.type === "trigger") {
    return {
      type: "trigger",
      event: event.event,
      activated: event.activated,
      ...causal,
    };
  }
  if (event.type === "injection") {
    return {
      type: "injection",
      hook: event.hook,
      file: event.file,
      generatedTat: event.generatedTat,
      diagnostics: event.diagnostics,
      executedSteps: (event.executedSteps ?? []).map(summarizeHowEvent),
      ...causal,
    };
  }
  return { type: event.type, ...causal };
}

function latestStep(events: V3RuntimeEvent[]): number | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const stepIndex = events[index]?.stepIndex;
    if (typeof stepIndex === "number") return stepIndex;
  }
  return undefined;
}
