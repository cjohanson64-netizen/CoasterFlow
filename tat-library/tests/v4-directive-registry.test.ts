import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ACTIVE_DIRECTIVES } from "../src/validator/domains";
import { validateV3Source } from "../src/validator/index";

const currentV4Directives = [
  "seed",
  "query",
  "derive",
  "graft",
  "prune",
  "update",
  "action",
  "project",
  "inject",
  "repeat",
  "when",
  "traverse",
  "match",
  "select",
  "import",
  "export",
  "who",
  "what",
  "why",
  "how",
];

function messages(source: string): string[] {
  const fullSource = source.includes("MODULE :::") ? source : `MODULE ::: <graph>\n${source}`;
  return validateV3Source(fullSource).diagnostics.map((diagnostic) => diagnostic.message);
}

function unknownDirectiveMessages(source: string): string[] {
  return messages(source).filter((message) => message.startsWith("Unknown TAT directive"));
}

describe("TAT v4 directive registry", () => {
  it("contains the complete active v4 directive surface", () => {
    expect([...ACTIVE_DIRECTIVES].sort()).toEqual([...currentV4Directives].sort());
  });

  it("does not report active v4 directives as unknown", () => {
    const source = readFileSync("tests/current-v4-directives-smoke.graph.tat", "utf8");

    expect(unknownDirectiveMessages(source)).toEqual([]);
  });

  it("continues to reject retired directives", () => {
    expect(messages(`value1 := @compute(max(1, 2))`)).toContain('Unknown TAT directive "@compute".');
  });

  it("continues to reject legacy @query object-wrapper syntax", () => {
    expect(messages(`result := @query(node) { query: { id: hero } }`)).toContain(
      '@query(node) uses canonical direct fields. Remove the query: { ... } wrapper.',
    );
  });
});
