import type { FlowBodyNode, FlowNode, FlowStepNode, GateNode } from "../../ast/nodes.js";
import {
  EXPLANATION_DIRECTIVES,
  MUTATION_FLOW_DIRECTIVES,
  PROJECTION_FLOW_DIRECTIVES,
  READ_ONLY_GATE_DIRECTIVES,
} from "../domains.js";
import type { V3Diagnostic } from "../validationTypes.js";

export function validateFlowStep(step: Exclude<FlowStepNode, GateNode>, diagnostics: V3Diagnostic[]): void {
  if (step.operator === "<-") {
    if (step.value.kind !== "Directive" || step.value.name !== "inject") {
      diagnostics.push({
        severity: "error",
        message: 'Injection flow "<-" only accepts @inject(...).',
        source: step.source,
      });
      return;
    }

    return;
  }

  if (step.operator === "->") {
    if (step.value.kind === "Directive" && !MUTATION_FLOW_DIRECTIVES.has(step.value.name)) {
      diagnostics.push({
        severity: "error",
        message:
          step.value.name === "query"
            ? "@query(...) is read-only and cannot be used in mutation flow."
            : `@${step.value.name}(...) cannot be used in mutation flow.`,
        source: step.value.source,
      });
    }
    return;
  }

  if (step.value.kind === "Directive" && !PROJECTION_FLOW_DIRECTIVES.has(step.value.name)) {
    diagnostics.push({
      severity: "error",
      message: `@${step.value.name}(...) cannot be used in projection flow.`,
      source: step.value.source,
    });
  }
}

export function validateGateStep(step: GateNode, diagnostics: V3Diagnostic[]): void {
  if ((step.operator === "?>" || step.operator === "!>") && !step.condition) {
    diagnostics.push({
      severity: "error",
      message: `${step.operator} requires a condition.`,
      source: step.source,
    });
    return;
  }

  if (
    step.condition?.kind === "Directive" &&
    !READ_ONLY_GATE_DIRECTIVES.has(step.condition.name)
  ) {
    diagnostics.push({
      severity: "error",
      message: "Mutation directives cannot be used as gate conditions.",
      source: step.condition.source,
    });
  }
}

export function validateProjectionUniqueness(node: FlowNode | FlowBodyNode, diagnostics: V3Diagnostic[]): void {
  let mainProjectionSeen = false;
  const explanationSeen = new Set<string>();

  for (const step of node.steps) {
    if (step.kind === "Gate" || step.operator !== "<>") continue;

    if (step.value.kind === "Directive" && EXPLANATION_DIRECTIVES.has(step.value.name)) {
      if (explanationSeen.has(step.value.name)) {
        diagnostics.push({
          severity: "error",
          message: `A projection chain may contain only one @${step.value.name}() projection.`,
          source: step.value.source,
        });
      }
      explanationSeen.add(step.value.name);
      continue;
    }

    if (mainProjectionSeen) {
      diagnostics.push({
        severity: "error",
        message: "A projection chain may contain only one main projection.",
        source: step.source,
      });
    }
    mainProjectionSeen = true;
  }
}
