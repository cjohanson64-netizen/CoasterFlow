import type { V3RuntimeEvent } from "../context.js";
import { buildHowOutput, type HowDepth } from "./how.js";
import { buildWhatOutput } from "./what.js";
import { buildWhoOutput } from "./who.js";
import { buildWhyOutput } from "./why.js";

export interface ExplanationOptions {
  depth?: HowDepth;
}

export function buildExplanationOutput(
  name: "who" | "what" | "why" | "how",
  events: V3RuntimeEvent[],
  options: ExplanationOptions = {},
): Record<string, unknown> {
  if (name === "who") return buildWhoOutput(events);
  if (name === "what") return buildWhatOutput(events);
  if (name === "why") return buildWhyOutput(events);
  return buildHowOutput(events, options.depth ?? 1);
}
