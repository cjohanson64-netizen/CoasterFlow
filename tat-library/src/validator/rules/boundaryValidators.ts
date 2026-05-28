import type { BoundaryContractNode, BoundaryDeclarationNode, CommunicationStatementNode } from "../../ast/nodes.js";
import type { V3Diagnostic } from "../validationTypes.js";
import { findObjectEntry } from "../utils/astUtils.js";
import { validateAllowedBodyKeys } from "./directiveValidators.js";

export function validateBoundaryDeclaration(node: BoundaryDeclarationNode, diagnostics: V3Diagnostic[]): void {
  validateAllowedBodyKeys(node.body, new Set(["networks", "graphs", "exposes", "listens"]), "boundary declaration", diagnostics);

  const networks = findObjectEntry(node.body, "networks")?.value;
  const graphs = findObjectEntry(node.body, "graphs")?.value;
  const exposes = findObjectEntry(node.body, "exposes")?.value;
  const listens = findObjectEntry(node.body, "listens")?.value;

  for (const [label, value] of [["networks", networks], ["graphs", graphs], ["exposes", exposes], ["listens", listens]] as const) {
    if (value && value.kind !== "Array") {
      diagnostics.push({ severity: "error", message: `Boundary field "${label}" must be an array.`, source: value.source });
    }
  }

  const networkCount = networks?.kind === "Array" ? networks.items.length : 0;
  const graphCount = graphs?.kind === "Array" ? graphs.items.length : 0;
  if (networkCount + graphCount === 0) {
    diagnostics.push({ severity: "error", message: "Boundary declaration requires at least one network or graph.", source: node.source });
  }
}

export function validateBoundaryContract(node: BoundaryContractNode, diagnostics: V3Diagnostic[]): void {
  validateAllowedBodyKeys(node.body, new Set(["protocols", "channels", "condition"]), "boundary contract", diagnostics);
  for (const key of ["protocols", "channels"] as const) {
    const value = findObjectEntry(node.body, key)?.value;
    if (!value) {
      diagnostics.push({ severity: "error", message: `Boundary contract requires ${key}: [...].`, source: node.source });
    } else if (value.kind !== "Array") {
      diagnostics.push({ severity: "error", message: `Boundary contract field "${key}" must be an array.`, source: value.source });
    }
  }
}

export function validateCommunicationStatement(node: CommunicationStatementNode, diagnostics: V3Diagnostic[]): void {
  if (node.endpoint.domain !== "graph" && node.endpoint.domain !== "network") {
    diagnostics.push({ severity: "error", message: `V4.2 communication only supports $/graph(...) or $/network(...), not $/${node.endpoint.domain}(...).`, source: node.endpoint.source });
  }

  if (node.endpoint.args.length !== 1) {
    diagnostics.push({ severity: "error", message: `$/` + `${node.endpoint.domain}(...) requires exactly one reference.`, source: node.endpoint.source });
  }

  if (!node.channel && !findObjectEntry(node.body, "channel")) {
    diagnostics.push({ severity: "error", message: "Communication statement requires channel: channelName.", source: node.source });
  }

  if (node.direction === "emit") {
    if (!findObjectEntry(node.body, "boundary")) {
      diagnostics.push({ severity: "error", message: "Communication emission requires boundary: boundaryName.", source: node.source });
    }
    if (!findObjectEntry(node.body, "payload")) {
      diagnostics.push({ severity: "error", message: "Communication emission requires payload: { ... }.", source: node.source });
    }
  }

  if (node.direction === "receive") {
    if (!findObjectEntry(node.body, "from")) {
      diagnostics.push({ severity: "error", message: "Communication reception requires from: sourceBoundary.", source: node.source });
    }
    if (!findObjectEntry(node.body, "boundary")) {
      diagnostics.push({ severity: "error", message: "Communication reception requires boundary: receivingBoundary.", source: node.source });
    }
  }
}
