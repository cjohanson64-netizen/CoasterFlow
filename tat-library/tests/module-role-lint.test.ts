import { describe, expect, it } from "vitest";

import { validateV3Source } from "../src/validator/index";

function diagnostics(source: string) {
  return validateV3Source(source).diagnostics;
}

function warningMessages(source: string): string[] {
  return diagnostics(source)
    .filter((diagnostic) => diagnostic.severity === "warning")
    .map((diagnostic) => diagnostic.message);
}

describe("TAT v4.1 module role lint warnings", () => {
  it("warns when a pattern module contains mutation", () => {
    expect(warningMessages(`
      MODULE ::: <pattern>
      badPattern(actor) = {
        bind: {
          changed := @graft(state) { target: actor, key: ready, value: true }
        }
      }
    `)).toContain(
      "Pattern module contains mutation. Pattern modules should define reusable side-effect-free semantic interpretation.",
    );
  });

  it("keeps valid true when diagnostics are warnings only", () => {
    const result = validateV3Source(`
      MODULE ::: <boundary>
      hero := <node { id: hero }>
    `);

    expect(result.valid).toBe(true);
    expect(result.diagnostics.every((diagnostic) => diagnostic.severity === "warning")).toBe(true);
  });

  it("warns when a projection module contains graph construction or mutation", () => {
    expect(warningMessages(`
      MODULE ::: <projection>
      hero := <node { id: hero }>
      graph1 := @seed(graph) { node: [hero], root: hero }
    `)).toContain(
      "Projection module contains graph construction or mutation. Projection modules should expose semantic views, not build or mutate core graph structure.",
    );
  });

  it("warns when a boundary module has no boundary contract surface", () => {
    expect(warningMessages(`
      MODULE ::: <boundary>
      hero := <node { id: hero }>
    `)).toContain(
      "Boundary module does not define a boundary contract. Boundary modules should declare communication surfaces or routing contracts.",
    );
  });

  it("warns when a graph module contains boundary communication", () => {
    expect(warningMessages(`
      MODULE ::: <graph>
      graphBoundary :/ {
        exposes: [eventA],
        listens: [eventB],
      }
    `)).toContain(
      "Graph module defines boundary communication. Consider moving communication contracts to a .boundary.tat module.",
    );
  });

  it("warns when a network module owns large local graph construction", () => {
    expect(warningMessages(`
      MODULE ::: <network>
      node1 := <node { id: node1 }>
      node2 := <node { id: node2 }>
      node3 := <node { id: node3 }>
      node4 := <node { id: node4 }>
    `)).toContain(
      "Network module defines several local nodes. Network modules should usually compose graph modules rather than own core graph construction.",
    );
  });

  it("warns when a module mixes too many semantic responsibilities", () => {
    const messages = warningMessages(`
      MODULE ::: <graph>
      hero := <node { id: hero }>
      enemy := <node { id: enemy }>
      edge1 := { hero : attacks : enemy }
      worldNetwork := @seed(network) { graphs: [], anchor: hero }
      skillStatus(actor) = {
        bind: {
          ready := @query(state) { target: actor, key: ready, value: true }
        }
      }
      characterCard := @project(graph) { format: card }
      combatBoundary :/ { exposes: [damageDealt], listens: [] }
    `);

    expect(messages.some((message) => message.startsWith("Graph module mixes"))).toBe(true);
  });
});
