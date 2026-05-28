import type { V3FlowTarget, V3GraphInstance, V3NetworkInstance } from "../context.js";
import type { V3PatternInstanceValue } from "../patterns/patternValue.js";

export function isGraphInstance(value: unknown): value is V3GraphInstance {
  return Boolean(value && typeof value === "object" && (value as { type?: unknown }).type === "graph");
}

export function isNetworkInstance(value: unknown): value is V3NetworkInstance {
  return Boolean(value && typeof value === "object" && (value as { type?: unknown }).type === "network");
}

export function isPatternInstance(value: unknown): value is V3PatternInstanceValue {
  return Boolean(value && typeof value === "object" && (value as { type?: unknown }).type === "patternInstance");
}

export function evaluationContextForTarget(context: import("../context.js").V3RuntimeContext, target: V3FlowTarget) {
  if (isGraphInstance(target)) return { runtime: context, graph: target };
  if (isNetworkInstance(target)) return { runtime: context, network: target };
  return { runtime: context };
}

export function targetEventReference(target: V3FlowTarget): { graph: string } | { network: string } | { detail: { pattern: string } } {
  if (isGraphInstance(target)) return { graph: target.id };
  if (isNetworkInstance(target)) return { network: target.id };
  return { detail: { pattern: target.name } };
}
