import type { PatternDeclarationNode, ProgramNode, TatNode } from "../../../../src/ast/nodes";
import type { SourceSpan } from "../../../../src/diagnostics/sourceSpan";

export type DeclarationKind =
  | "node"
  | "edge"
  | "action"
  | "derive"
  | "import"
  | "graph"
  | "network"
  | "boundary"
  | "binding"
  | "pattern"
  | "patternInstance";

export interface Declaration {
  name: string;
  kind: DeclarationKind;
  nameSource?: SourceSpan;
  source?: SourceSpan;
  hasLiteralState?: boolean;
  hasLiteralMeta?: boolean;
  importInfo?: ImportInfo;
}

export interface EdgeInfo {
  name?: string;
  source?: SourceSpan;
  from?: string;
  fromSource?: SourceSpan;
  relation?: string;
  relationSource?: SourceSpan;
  to?: string;
  toSource?: SourceSpan;
  seededInGraphs: Set<string>;
  grafted: boolean;
}

export interface Occurrence {
  name: string;
  source?: SourceSpan;
}

export interface GraphSeed {
  name?: string;
  source?: SourceSpan;
  seededNodes: Map<string, SourceSpan[]>;
  explicitSeededNodes: Map<string, SourceSpan[]>;
  rootNodes: Map<string, SourceSpan[]>;
  seededEdgeRefs: Map<string, SourceSpan[]>;
  inlineEdges: EdgeInfo[];
  stateNodes: Set<string>;
  metaNodes: Set<string>;
  statePaths: ScopedPathInfo[];
  metaPaths: ScopedPathInfo[];
  edgeNodes: Set<string>;
}

export interface StatePathUse {
  target: string;
  key: string;
  source?: SourceSpan;
  kind: "read" | "update";
}

export interface MetaQuery {
  target: string;
  key: string;
  source?: SourceSpan;
}

export interface QueryTargetUse {
  target: string;
  source?: SourceSpan;
}

export interface MutationTargetUse {
  actionName?: string;
  target: string;
  source?: SourceSpan;
}

export interface ProjectionUse {
  sourceName: string;
  source?: SourceSpan;
  domain?: string;
}

export interface BoundaryInfo {
  name: string;
  source?: SourceSpan;
  graphs: Occurrence[];
  networks: Occurrence[];
  exposes: Occurrence[];
  listens: Occurrence[];
}

export interface ImportInfo {
  bindingName?: string;
  from: string;
  fromSource?: SourceSpan;
  imports: Occurrence[];
  domain?: string;
}

export interface ExportInfo {
  name: string;
  source?: SourceSpan;
}
export interface PatternBindingInfo {
  name: string;
  source?: SourceSpan;
}

export interface PatternInfo {
  node: PatternDeclarationNode;
  name: string;
  source?: SourceSpan;
  nameSource?: SourceSpan;
  params: Occurrence[];
  bindings: PatternBindingInfo[];
  bodySource?: SourceSpan;
}

export interface PatternCallInfo {
  name: string;
  source?: SourceSpan;
  args: TatNode[];
}

export interface PatternInstanceInfo {
  name: string;
  patternName: string;
  nameSource?: SourceSpan;
  source?: SourceSpan;
}

export interface PathReferenceInfo {
  root: string;
  member?: string;
  source?: SourceSpan;
}

export interface DuplicateDeclarationInfo {
  name: string;
  first?: SourceSpan;
  duplicate?: SourceSpan;
}

export interface ScopedPathInfo {
  target: string;
  key: string;
  source?: SourceSpan;
  graphName?: string;
}

export interface QueryRelationUse {
  relation: string;
  source?: SourceSpan;
}

export interface CommunicationInfo {
  direction: "emit" | "receive";
  channel: string;
  channelSource?: SourceSpan;
  endpointDomain: string;
  endpointTargets: Occurrence[];
  boundary?: Occurrence;
  fromBoundary?: Occurrence;
  action?: Occurrence;
  payloadRefs: Occurrence[];
}


export interface SemanticIndex {
  program: ProgramNode;
  declarations: Map<string, Declaration>;
  duplicateDeclarations: DuplicateDeclarationInfo[];
  references: Occurrence[];
  edges: Map<string, EdgeInfo>;
  graphSeeds: GraphSeed[];
  stateInitializations: Set<string>;
  metaDeclarations: Set<string>;
  statePathDeclarations: ScopedPathInfo[];
  metaPathDeclarations: ScopedPathInfo[];
  stateUses: StatePathUse[];
  metaQueries: MetaQuery[];
  mutationTargets: MutationTargetUse[];
  queryTargets: QueryTargetUse[];
  queryRelations: QueryRelationUse[];
  actionInvocations: Occurrence[];
  actionExposures: Occurrence[];
  projectionUses: ProjectionUse[];
  boundaries: BoundaryInfo[];
  communicationStatements: CommunicationInfo[];
  receiveChannels: Set<string>;
  imports: ImportInfo[];
  exports: ExportInfo[];
  patterns: Map<string, PatternInfo>;
  patternCalls: PatternCallInfo[];
  patternInstances: Map<string, PatternInstanceInfo>;
  pathReferences: PathReferenceInfo[];
}
