import type { DirectiveNode, ObjectEntryNode, TatNode } from "../../ast/nodes.js";
import type { V3GraphInstance, V3NetworkInstance } from "../context.js";
import { evaluateV3Value, type V3EvaluationContext, type V3MatchResult } from "../evaluation/evaluateValue.js";
import {
  argName,
  findEntryValue,
  keyName,
  matchesExpected,
  pathParts,
  readProperty,
  recordEvent,
} from "../evaluation/readHelpers.js";

export interface V3SelectResult {
  domain: string;
  items: unknown[];
  count: number;
}

export function evaluateSelect(node: DirectiveNode, context: V3EvaluationContext): V3SelectResult {
  const domain = argName(node.args[0]) ?? "unknown";
  const body = node.body?.kind === "Object" ? node.body : undefined;
  const fromValue = body ? findEntryValue(body, "from") : undefined;
  const source = fromValue ? evaluateV3Value(fromValue, context) : undefined;
  const candidates = selectCandidates(domain, source, context.graph, context.network);
  const where = body ? findEntryValue(body, "where") : undefined;
  const filters = where?.kind === "Object" ? where.entries.filter((entry): entry is ObjectEntryNode => entry.kind === "ObjectEntry") : [];
  let items = candidates.filter((candidate) => candidateMatches(candidate, filters, context));

  const orderBy = body ? findEntryValue(body, "orderBy") : undefined;
  if (orderBy) {
    const key = orderKey(orderBy);
    if (key) items = [...items].sort((a, b) => compareOrder(readProperty(a, key), readProperty(b, key)));
  }

  const limitValue = body ? findEntryValue(body, "limit") : undefined;
  const limit = limitValue ? Number(evaluateV3Value(limitValue, context)) : undefined;
  if (Number.isFinite(limit) && limit !== undefined) items = items.slice(0, Math.max(0, limit));

  const result = { domain, items, count: items.length };
  recordEvent(context, {
    type: "select",
    domain,
    detail: { count: result.count },
  });
  return result;
}

function selectCandidates(
  domain: string,
  source: unknown,
  graph: V3GraphInstance | undefined,
  network: V3NetworkInstance | undefined,
): unknown[] {
  if (Array.isArray(source)) return source;
  if (isSelectionLike(source)) return source.items;
  if (source && typeof source === "object" && "type" in source) {
    const typed = source as { type?: string };
    if (typed.type === "graph") return graphDomainCandidates(domain, source as V3GraphInstance);
    if (typed.type === "network") return networkDomainCandidates(domain, source as V3NetworkInstance);
    if (typed.type === "patternInstance" && "bindings" in source) return Object.values((source as { bindings: Record<string, unknown> }).bindings);
  }
  if (domain === "graph" && graph) return [graph];
  if (domain === "network" && network) return [network];
  if (graph) return graphDomainCandidates(domain, graph);
  if (network) return networkDomainCandidates(domain, network);
  return [];
}

function graphDomainCandidates(domain: string, graph: V3GraphInstance): unknown[] {
  if (domain === "node") return Object.values(graph.nodes).map((node) => enrichGraphNodeCandidate(node, graph));
  if (domain === "edge") return Object.values(graph.edges);
  if (domain === "state") return Object.entries(graph.state).flatMap(([target, values]) => Object.entries(values).map(([key, value]) => ({ target, key, value })));
  if (domain === "meta") return Object.entries(graph.meta).flatMap(([target, values]) => Object.entries(values).map(([key, value]) => ({ target, key, value })));
  if (domain === "graph") return [graph];
  return [];
}

function enrichGraphNodeCandidate(node: V3GraphInstance["nodes"][string], graph: V3GraphInstance): Record<string, unknown> {
  const state = graph.state[node.id] ?? {};
  const meta = graph.meta[node.id] ?? {};
  return {
    id: node.id,
    ...node.data,
    ...state,
    ...meta,
    state,
    meta,
    node,
  };
}

function networkDomainCandidates(domain: string, network: V3NetworkInstance): unknown[] {
  if (domain === "graph") return network.graphs;
  if (domain === "network") return [network];
  if (domain === "edge") return network.bridges;
  if (domain === "state") return Object.entries(network.state).map(([key, value]) => ({ key, value }));
  if (domain === "meta") return Object.entries(network.meta).map(([key, value]) => ({ key, value }));
  return [];
}

function candidateMatches(candidate: unknown, filters: ObjectEntryNode[], context: V3EvaluationContext): boolean {
  if (filters.length === 0) return true;
  return filters.every((filter) => {
    const key = pathParts(filter.key).join(".");
    const actual = readProperty(candidate, key);
    const expected = evaluateV3Value(filter.value, context);
    return matchesExpected(actual, expected);
  });
}

function isSelectionLike(value: unknown): value is V3MatchResult | V3SelectResult {
  return typeof value === "object" && value !== null && "items" in value && Array.isArray((value as { items: unknown }).items);
}

function orderKey(node: TatNode): string | undefined {
  if (node.kind === "Identifier") return node.name;
  if (node.kind === "Path") return node.parts.map((part) => part.name).join(".");
  if (node.kind === "Literal" && node.literalKind === "string") return node.value;
  return undefined;
}

function compareOrder(left: unknown, right: unknown): number {
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left ?? "").localeCompare(String(right ?? ""));
}
