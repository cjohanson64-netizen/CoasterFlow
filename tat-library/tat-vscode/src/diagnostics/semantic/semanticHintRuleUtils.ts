import type { SourceSpan } from "../../../../src/diagnostics/sourceSpan";
import type { Declaration, BoundaryInfo, EdgeInfo, GraphSeed, Occurrence, PatternInfo, SemanticIndex } from "./semanticHintTypes";

export function allEdges(index: SemanticIndex): EdgeInfo[] {
  return [
    ...Array.from(index.edges.values()),
    ...index.graphSeeds.flatMap((seed) => seed.inlineEdges),
  ];
}

export function isDeclaredNodeOrImport(name: string, index: SemanticIndex): boolean {
  const declaration = index.declarations.get(name);
  return declaration?.kind === "node" || declaration?.kind === "import";
}

export function boundaryMap(index: SemanticIndex): Map<string, BoundaryInfo> {
  return new Map(index.boundaries.map((boundary) => [boundary.name, boundary]));
}


export function isActionDeclaration(name: string, index: SemanticIndex): boolean {
  return index.declarations.get(name)?.kind === "action";
}

export function patternForSource(source: SourceSpan | undefined, index: SemanticIndex): PatternInfo | undefined {
  if (!source) return undefined;
  for (const pattern of index.patterns.values()) {
    const body = pattern.bodySource ?? pattern.source;
    if (!body) continue;
    if (body.start <= source.start && source.end <= body.end) return pattern;
  }
  return undefined;
}

export function patternParamsForSource(source: SourceSpan | undefined, index: SemanticIndex): Set<string> {
  const pattern = patternForSource(source, index);
  return new Set(pattern?.params.map((param) => param.name) ?? []);
}

export function patternBindingsForSource(source: SourceSpan | undefined, index: SemanticIndex): Set<string> {
  const pattern = patternForSource(source, index);
  return new Set(pattern?.bindings.map((binding) => binding.name) ?? []);
}

export function isPatternParamTarget(target: string, source: SourceSpan | undefined, index: SemanticIndex): boolean {
  return patternParamsForSource(source, index).has(target);
}

export function isInertSeededNode(name: string, declaration: Declaration, seed: GraphSeed): boolean {
  if (declaration.hasLiteralState || declaration.hasLiteralMeta) return false;
  if (seed.stateNodes.has(name) || seed.metaNodes.has(name)) return false;
  return !seed.edgeNodes.has(name);
}

export function isReferencedAfterDeclaration(declaration: Declaration, references: Occurrence[]): boolean {
  const declarationEnd = declaration.nameSource?.end ?? -1;
  const declarationStart = declaration.source?.start ?? -1;
  const declarationFullEnd = declaration.source?.end ?? -1;
  return references.some((reference) => {
    if (reference.name !== declaration.name) return false;
    const start = reference.source?.start;
    if (start === undefined || start <= declarationEnd) return false;
    return !(declarationStart <= start && start <= declarationFullEnd);
  });
}

export function unusedMessage(declaration: Declaration): string {
  if (declaration.kind === "node") return `Unused TAT node "${declaration.name}".`;
  if (declaration.kind === "import") return `Unused TAT import "${declaration.name}".`;
  return `Unused TAT binding "${declaration.name}".`;
}

export function allSeededNodes(index: SemanticIndex): Set<string> {
  const seeded = new Set<string>();
  for (const seed of index.graphSeeds) {
    for (const name of seed.seededNodes.keys()) seeded.add(name);
  }
  return seeded;
}

export function isGraphLike(declaration: Declaration): boolean {
  return declaration.kind === "graph" || declaration.kind === "network" || declaration.kind === "import";
}
