import type { FlowStepNode } from "../../ast/nodes.js";
import type { V3FlowTarget, V3RuntimeContext } from "../context.js";
import { evaluateGate } from "../executeGate.js";
import { recordRuntimeEvent } from "../events.js";
import { executeFlowStep } from "./executeFlowStep.js";

export type ProjectionBucket = Record<string, unknown>;

export function executeFlowSteps(
  steps: FlowStepNode[],
  context: V3RuntimeContext,
  target: V3FlowTarget,
  projections: ProjectionBucket,
): void {
  let activeSegment: boolean = true;
  let inGateChain: boolean = false;
  let currentGateChainPassed: boolean = true;
  let currentGateChainExecuted: boolean = false;

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];

    if (step.kind === "Gate") {
      const passed: boolean = evaluateGate(
        step,
        context,
        target,
        currentGateChainExecuted,
      );

      if (step.operator === "?>") {
        currentGateChainPassed = inGateChain
          ? currentGateChainPassed && passed
          : passed;

        activeSegment = currentGateChainPassed;
        inGateChain = true;
        currentGateChainExecuted = currentGateChainPassed;
      } else if (step.operator === "!>") {
        currentGateChainPassed = inGateChain
          ? currentGateChainPassed && passed
          : passed;

        activeSegment = currentGateChainPassed;
        inGateChain = true;
        currentGateChainExecuted = currentGateChainPassed;
      } else if (step.operator === ":>") {
        const elsePassed: boolean = !currentGateChainExecuted && passed;

        activeSegment = elsePassed;
        currentGateChainPassed = elsePassed;
        inGateChain = true;
        currentGateChainExecuted = currentGateChainExecuted || elsePassed;
      } else {
        activeSegment = passed;
        currentGateChainPassed = passed;
        inGateChain = true;
        currentGateChainExecuted = passed;
      }

      recordRuntimeEvent(context, target, {
        type: "gate",
        ...(target.type === "graph"
          ? { graph: target.id }
          : target.type === "network"
            ? { network: target.id }
            : { detail: { pattern: target.name } }),
        operator: step.operator,
        passed: activeSegment,
      });

      continue;
    }

    if (activeSegment) {
      executeFlowStep(step, context, target, projections);
    }

    const nextStep: FlowStepNode | undefined = steps[index + 1];
    const shouldPreserveFallbackChain: boolean =
      nextStep?.kind === "Gate" && nextStep.operator === ":>";

    activeSegment = true;

    if (!shouldPreserveFallbackChain) {
      inGateChain = false;
      currentGateChainPassed = true;
      currentGateChainExecuted = false;
    }
  }
}