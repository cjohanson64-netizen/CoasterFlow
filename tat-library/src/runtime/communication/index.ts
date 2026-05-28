import type { BoundaryContractNode, BoundaryDeclarationNode, CommunicationStatementNode, ObjectEntryNode, ObjectNode, TatNode } from "../../ast/nodes.js";
import type { V3RuntimeContext, V4BoundaryContractInstance, V4BoundaryInstance, V4CommunicationTraceEntry, V4ProtocolInstance } from "../context.js";
import { evaluateV3Value } from "../evaluation/evaluateValue.js";
import { keyName } from "../evaluation/readHelpers.js";

export function createBoundaryInstance(node: BoundaryDeclarationNode): V4BoundaryInstance {
  return {
    type: "boundary",
    id: node.name.name,
    networks: stringArrayField(node.body, "networks"),
    graphs: stringArrayField(node.body, "graphs"),
    exposes: stringArrayField(node.body, "exposes"),
    listens: stringArrayField(node.body, "listens"),
  };
}

export function createProtocolInstance(name: string, body: ObjectNode): V4ProtocolInstance {
  return {
    type: "protocol",
    id: name,
    channels: stringArrayField(body, "channels"),
  };
}

export function createBoundaryContractInstance(node: BoundaryContractNode, context: V3RuntimeContext): V4BoundaryContractInstance {
  const protocols = stringArrayField(node.body, "protocols");
  const channels = stringArrayField(node.body, "channels");
  const from = referenceName(node.from);
  const to = referenceName(node.to);
  return {
    type: "boundaryContract",
    id: `${from}::/${to}`,
    from,
    to,
    protocols,
    channels,
    conditionNode: conditionNode(node.body),
  };
}

export function executeCommunicationStatement(node: CommunicationStatementNode, context: V3RuntimeContext): void {
  const endpointDomain = node.endpoint.domain;
  const endpoint = valueName(node.endpoint.args[0]) ?? (node.endpoint.args[0] ? String(evaluateV3Value(node.endpoint.args[0], { runtime: context })) : "");
  const body = objectToRecord(node.body);
  const channel = node.channel ? channelName(node.channel) : valueName(body.channel) ?? "";
  const boundary = valueName(body.boundary);
  const from = valueName(body.from);
  const payloadNode = body.payload;
  const payload = payloadNode ? evaluateV3Value(payloadNode, { runtime: context }) : undefined;
  const condition = body.condition ? evaluateV3Value(body.condition, { runtime: context }) : undefined;
  const action = body.action ? evaluateV3Value(body.action, { runtime: context }) : undefined;

  const trace: V4CommunicationTraceEntry = {
    type: "communication",
    direction: node.direction,
    channel,
    endpointDomain,
    endpoint,
    boundary,
    from,
    payload,
    condition,
    action,
    handled: node.direction === "receive" ? Boolean(action) : undefined,
    diagnostics: [],
  };

  validateRuntimeRoute(trace, context);
  context.communicationTrace.push(trace);
  context.events.push({
    type: "communication",
    graph: endpointDomain === "graph" ? endpoint : undefined,
    event: channel,
    detail: trace as unknown as Record<string, unknown>,
  });
}

export function finalizeCommunicationDiagnostics(context: V3RuntimeContext): void {
  const emissions = context.communicationTrace.filter((entry) => entry.direction === "emit");
  for (const emission of emissions) {
    const handled = context.communicationTrace.some(
      (entry) => entry.direction === "receive" && entry.channel === emission.channel && entry.from === emission.boundary,
    );
    if (handled) continue;
    emission.diagnostics?.push("emitted_unhandled_channel");
    context.diagnostics.push({
      severity: "warning",
      message: `Communication channel "${emission.channel}" was emitted through "${emission.boundary}" but no receiver handled it.`,
    });
  }
}

function validateRuntimeRoute(trace: V4CommunicationTraceEntry, context: V3RuntimeContext): void {
  if (trace.endpointDomain !== "graph" && trace.endpointDomain !== "network") {
    pushTraceError(trace, context, "invalid_communication_endpoint", `Invalid communication endpoint "$/ ${trace.endpointDomain}".`);
    return;
  }

  if (trace.endpointDomain === "graph" && (!trace.endpoint || !context.graphs[trace.endpoint])) {
    pushTraceError(trace, context, "invalid_communication_endpoint", `Communication graph "${trace.endpoint}" does not exist.`);
  }
  if (trace.endpointDomain === "network" && (!trace.endpoint || !context.networks[trace.endpoint])) {
    pushTraceError(trace, context, "invalid_communication_endpoint", `Communication network "${trace.endpoint}" does not exist.`);
  }

  const boundaryName = trace.boundary;
  const boundary = boundaryName ? context.boundaries[boundaryName] : undefined;
  if (!boundaryName || !boundary) {
    pushTraceError(trace, context, "unknown_boundary", `Communication boundary "${boundaryName ?? ""}" does not exist.`);
    return;
  }

  if (trace.endpointDomain === "graph" && trace.endpoint && !boundary.graphs.includes(trace.endpoint)) {
    pushTraceError(trace, context, "graph_not_in_boundary", `Graph "${trace.endpoint}" is not listed in boundary "${boundaryName}".`);
  }
  if (trace.endpointDomain === "network" && trace.endpoint && !boundary.networks.includes(trace.endpoint)) {
    pushTraceError(trace, context, "network_not_in_boundary", `Network "${trace.endpoint}" is not listed in boundary "${boundaryName}".`);
  }

  if (!trace.channel) {
    pushTraceError(trace, context, "unknown_channel", "Communication statement requires a channel.");
    return;
  }

  if (trace.direction === "emit" && !boundary.exposes.includes(trace.channel)) {
    pushTraceError(trace, context, "channel_not_exposed", `Boundary "${boundaryName}" does not expose channel "${trace.channel}".`);
  }

  if (trace.direction === "receive") {
    if (!boundary.listens.includes(trace.channel)) {
      pushTraceError(trace, context, "channel_not_listened_for", `Boundary "${boundaryName}" does not listen for channel "${trace.channel}".`);
    }
    const fromBoundary = trace.from ? context.boundaries[trace.from] : undefined;
    if (!trace.from || !fromBoundary) {
      pushTraceError(trace, context, "unknown_boundary", `Source boundary "${trace.from ?? ""}" does not exist.`);
    } else if (!fromBoundary.exposes.includes(trace.channel)) {
      pushTraceError(trace, context, "channel_not_exposed", `Source boundary "${trace.from}" does not expose channel "${trace.channel}".`);
    } else {
      validateContract(trace, context);
    }
  }
}

function validateContract(trace: V4CommunicationTraceEntry, context: V3RuntimeContext): void {
  const contracts = Object.values(context.boundaryContracts ?? {}).filter(
    (contract) =>
      (contract.from === trace.from && contract.to === trace.boundary) ||
      (contract.from === trace.boundary && contract.to === trace.from),
  );
  if (contracts.length === 0) {
    pushTraceError(trace, context, "boundary_contract_missing", `No boundary contract allows "${trace.from}" to communicate with "${trace.boundary}".`);
    return;
  }

  const matching = contracts.find((contract) => contract.channels.includes(trace.channel));
  if (!matching) {
    pushTraceError(trace, context, "protocol_channel_mismatch", `No boundary contract from "${trace.from}" to "${trace.boundary}" allows channel "${trace.channel}".`);
    return;
  }

  for (const protocolName of matching.protocols) {
    const protocol = context.protocols?.[protocolName];
    if (!protocol) {
      pushTraceError(trace, context, "unknown_protocol", `Boundary contract references unknown protocol "${protocolName}".`);
      continue;
    }
    if (!protocol.channels.includes(trace.channel)) {
      pushTraceError(trace, context, "protocol_channel_mismatch", `Protocol "${protocolName}" does not allow channel "${trace.channel}".`);
    }
  }

  if (matching.conditionNode) {
    const result = evaluateV3Value(matching.conditionNode, { runtime: context });
    matching.condition = result;
    if (isFalseCondition(result)) {
      pushTraceError(trace, context, "boundary_condition_false", `Boundary contract "${matching.id}" condition is false.`);
    }
  }
}

function conditionNode(object: ObjectNode): TatNode | undefined {
  const entry = object.entries.find((member): member is ObjectEntryNode => member.kind === "ObjectEntry" && keyName(member.key) === "condition");
  return entry?.value;
}

function isFalseCondition(value: unknown): boolean {
  if (value === false) return true;
  if (value && typeof value === "object" && "result" in value) {
    return (value as { result?: unknown }).result === false;
  }
  return false;
}

function pushTraceError(trace: V4CommunicationTraceEntry, context: V3RuntimeContext, code: string, message: string): void {
  trace.diagnostics?.push(code);
  context.diagnostics.push({ severity: "error", message });
}

function stringArrayField(object: ObjectNode, field: string): string[] {
  const entry = object.entries.find((member) => member.kind === "ObjectEntry" && keyName(member.key) === field);
  if (!entry || entry.kind !== "ObjectEntry" || entry.value.kind !== "Array") return [];
  return entry.value.items.map(valueName).filter((value): value is string => Boolean(value));
}

function objectToRecord(object: ObjectNode): Record<string, TatNode> {
  const result: Record<string, TatNode> = {};
  for (const entry of object.entries) {
    if (entry.kind !== "ObjectEntry") continue;
    const key = keyName(entry.key);
    if (key) result[key] = entry.value;
  }
  return result;
}

function valueName(node: TatNode | undefined): string | undefined {
  if (!node) return undefined;
  if (node.kind === "Identifier") return node.name;
  if (node.kind === "Path") return node.parts.map((part) => part.name).join(".");
  if (node.kind === "Literal" && node.value !== null) return String(node.value);
  return undefined;
}

function referenceName(node: BoundaryContractNode["from"]): string {
  return node.kind === "Identifier" ? node.name : node.parts.map((part) => part.name).join(".");
}

function channelName(node: NonNullable<CommunicationStatementNode["channel"]>): string {
  return node.kind === "Identifier" ? node.name : node.parts.map((part) => part.name).join(".");
}
