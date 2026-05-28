import type { V3RuntimeResult } from "../src/runtime/context.js";

type JsonRecord = Record<string, unknown>;

export interface ResultFilters {
  graph?: string;
  network?: string;
  projection?: string;
}

export function serializeRuntimeResult(result: V3RuntimeResult, filters: ResultFilters = {}): Record<string, unknown> {
  return {
    success: result.status === "success",
    status: result.status,
    diagnostics: result.diagnostics ?? [],
    graphs: serializeGraphs(result.graphs ?? {}, filters.graph),
    networks: filterRecord(result.networks ?? {}, filters.network),
    boundaries: result.boundaries ?? {},
    communicationTrace: result.communicationTrace ?? [],
    projections: filterRecord(result.projections ?? {}, filters.projection),
    exports: {},
    events: result.events ?? [],
  };
}

function filterRecord<T>(record: Record<string, T>, keyToKeep?: string): Record<string, T> {
  if (!keyToKeep) return record;
  const value = record[keyToKeep];
  return value ? { [keyToKeep]: value } : {};
}

function serializeGraphs(graphs: Record<string, unknown>, graphFilter?: string): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [name, graph] of Object.entries(filterRecord(graphs, graphFilter))) {
    output[name] = serializeGraph(graph);
  }
  return output;
}

function serializeGraph(graph: unknown): unknown {
  if (!graph || typeof graph !== "object") return graph;
  const graphRecord = graph as JsonRecord;
  return {
    type: graphRecord.type,
    id: graphRecord.id,
    root: graphRecord.root,
    nodes: serializeGraphNodes(graphRecord.nodes),
    edges: serializeGraphEdges(graphRecord.edges),
    state: plainValue(graphRecord.state ?? {}),
    meta: plainValue(graphRecord.meta ?? {}),
  };
}

function serializeGraphNodes(nodes: unknown): Record<string, unknown> {
  if (!nodes || typeof nodes !== "object") return {};
  const output: Record<string, unknown> = {};
  for (const [nodeId, nodeValue] of Object.entries(nodes as JsonRecord)) {
    if (!nodeValue || typeof nodeValue !== "object") continue;
    const nodeRecord = nodeValue as JsonRecord;
    const dataSource = nodeRecord.data ?? nodeRecord;
    output[nodeId] = { id: nodeRecord.id ?? nodeId, data: plainValue(dataSource) };
  }
  return output;
}

function serializeGraphEdges(edges: unknown): Record<string, unknown> {
  if (!edges || typeof edges !== "object") return {};
  const output: Record<string, unknown> = {};
  for (const [edgeId, edgeValue] of Object.entries(edges as JsonRecord)) {
    if (!edgeValue || typeof edgeValue !== "object") continue;
    const edgeRecord = edgeValue as JsonRecord;
    output[edgeId] = {
      id: edgeRecord.id ?? edgeId,
      from: plainValue(edgeRecord.from),
      relation: plainValue(edgeRecord.relation),
      to: plainValue(edgeRecord.to),
      explicit: edgeRecord.explicit,
    };
  }
  return output;
}

function plainValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(plainValue);
  if (!value || typeof value !== "object") return value;
  const record = value as JsonRecord;
  if (record.kind === "Literal" && "value" in record) return record.value;
  if (record.kind === "Identifier" && typeof record.name === "string") return record.name;
  if (record.kind === "Object" && Array.isArray(record.entries)) {
    const output: Record<string, unknown> = {};
    for (const entry of record.entries) {
      if (!entry || typeof entry !== "object") continue;
      const entryRecord = entry as JsonRecord;
      const key = plainValue(entryRecord.key);
      if (typeof key === "string") output[key] = plainValue(entryRecord.value);
    }
    return output;
  }
  if (record.kind === "ObjectEntry") return plainValue(record.value);
  const output: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(record)) {
    if (["source", "node", "localBindings", "relationships", "history"].includes(key)) continue;
    output[key] = plainValue(child);
  }
  return output;
}
