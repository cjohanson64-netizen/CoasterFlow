import type {
  AssignmentNode,
  BindingNode,
  BoundaryDeclarationNode,
  CommunicationStatementNode,
  DirectiveNode,
  FlowBodyNode,
  FlowStepNode,
  ObjectEntryNode,
  ObjectMemberNode,
  ObjectNode,
  PatternDeclarationNode,
  ProgramNode,
  RelationshipNode,
  TatNode,
} from "../../../../src/ast/nodes";
import type { BoundaryInfo, CommunicationInfo, Declaration, EdgeInfo, GraphSeed, ImportInfo, Occurrence, PatternBindingInfo, PatternInfo, ScopedPathInfo, SemanticIndex } from "./semanticHintTypes";
import {
  addOccurrence,
  directiveDomain,
  findObjectEntry,
  firstOccurrenceFromEntry,
  firstReferenceOccurrence,
  keyName,
  occurrencesFromNode,
  referenceName,
  referenceOccurrence,
  statePathFromKey,
  statePathFromTarget,
} from "./semanticHintAstUtils";
import { collectReferences } from "./semanticReferenceCollector";
import {
  collectSemanticFacts,
} from "./semanticFactCollector";
import { edgeInfoFromRelationship, importInfoFromDirective } from "./semanticRelationshipFacts";
import { collectScopedPathsFromObject, connectSeededEdgeFacts } from "./semanticSeedFacts";
import { collectInlineStateLikeEntries, collectStateMetaObjectPaths, hasInlineStateLikeEntry, isInlineStateLikeKey } from "./semanticStateFacts";

export function buildSemanticIndex(program: ProgramNode): SemanticIndex {
  const index: SemanticIndex = {
    program,
    declarations: new Map(),
    duplicateDeclarations: [],
    references: [],
    edges: new Map(),
    graphSeeds: [],
    stateInitializations: new Set(),
    metaDeclarations: new Set(),
    statePathDeclarations: [],
    metaPathDeclarations: [],
    stateUses: [],
    metaQueries: [],
    mutationTargets: [],
    queryTargets: [],
    queryRelations: [],
    actionInvocations: [],
    actionExposures: [],
    projectionUses: [],
    boundaries: [],
    communicationStatements: [],
    receiveChannels: new Set(),
    imports: [],
    exports: [],
    patterns: new Map(),
    patternCalls: [],
    patternInstances: new Map(),
    pathReferences: [],
  };

  collectDeclarations(program, index);
  collectReferences(program, index.references);
  collectSemanticFacts(program, index);
  connectSeededEdgeFacts(index);
  return index;
}

function addDeclaration(index: SemanticIndex, declaration: Declaration): void {
  const existing = index.declarations.get(declaration.name);
  if (existing) {
    index.duplicateDeclarations.push({
      name: declaration.name,
      first: existing.nameSource ?? existing.source,
      duplicate: declaration.nameSource ?? declaration.source,
    });
  }
  index.declarations.set(declaration.name, declaration);
}

function collectDeclarations(program: ProgramNode, index: SemanticIndex): void {
  for (const node of program.body) {
    if (node.kind === "PatternDeclaration") {
      const pattern = patternInfoFromDeclaration(node);
      index.patterns.set(pattern.name, pattern);
      addDeclaration(index, {
        name: pattern.name,
        kind: "pattern",
        nameSource: pattern.nameSource,
        source: pattern.source,
      });
      continue;
    }

    if (node.kind === "Binding") {
      const declaration = declarationFromBinding(node);
      addDeclaration(index, declaration);

      if (node.value.kind === "Invocation") {
        const patternName = referenceName(node.value.callee);
        if (patternName) {
          index.patternInstances.set(node.name.name, {
            name: node.name.name,
            patternName,
            nameSource: node.name.source,
            source: node.source,
          });
          index.declarations.set(node.name.name, {
            name: node.name.name,
            kind: "patternInstance",
            nameSource: node.name.source,
            source: node.source,
          });
        }
      }

      if (node.value.kind === "NodeDefinition" && node.value.entityType === "node") {
        collectInlineStateLikeEntries(node.value.body, node.name.name, index.stateInitializations);
        collectStateMetaObjectPaths(findObjectEntry(node.value.body, "state")?.value, node.name.name, index.stateInitializations);
        collectStateMetaObjectPaths(findObjectEntry(node.value.body, "meta")?.value, node.name.name, index.metaDeclarations);
        index.statePathDeclarations.push(...collectScopedPathsFromObject(findObjectEntry(node.value.body, "state")?.value, node.name.name));
        index.metaPathDeclarations.push(...collectScopedPathsFromObject(findObjectEntry(node.value.body, "meta")?.value, node.name.name));
        for (const entry of node.value.body.entries) {
          if (entry.kind !== "ObjectEntry" || !isInlineStateLikeKey(entry.key)) continue;
          const key = keyName(entry.key);
          if (key) index.statePathDeclarations.push({ target: node.name.name, key, source: entry.key.source });
        }
      }

      if (declaration.kind === "edge" && node.value.kind === "Relationship") {
        index.edges.set(declaration.name, {
          ...edgeInfoFromRelationship(node.value),
          name: declaration.name,
          source: node.name.source,
          seededInGraphs: new Set(),
          grafted: false,
        });
      }

      if (declaration.importInfo) {
        index.imports.push(declaration.importInfo);
      }
    }

    if (node.kind === "BoundaryDeclaration") {
      addDeclaration(index, {
        name: node.name.name,
        kind: "boundary",
        nameSource: node.name.source,
        source: node.source,
      });
    }
  }
}

function declarationFromBinding(node: BindingNode): Declaration {
  const value = node.value;
  const base: Declaration = {
    name: node.name.name,
    kind: "binding",
    nameSource: node.name.source,
    source: node.source,
  };

  if (value.kind === "NodeDefinition") {
    return {
      ...base,
      kind: value.entityType === "node" ? "node" : "binding",
      hasLiteralState: Boolean(findObjectEntry(value.body, "state")) || hasInlineStateLikeEntry(value.body),
      hasLiteralMeta: Boolean(findObjectEntry(value.body, "meta")),
    };
  }

  if (value.kind === "Relationship" && value.relationshipKind === "edge") return { ...base, kind: "edge" };

  if (value.kind === "Directive") {
    if (value.name === "action") return { ...base, kind: "action" };
    if (value.name === "derive") return { ...base, kind: "derive" };
    if (value.name === "import") {
      const importInfo = importInfoFromDirective(value, node.name.name);
      return { ...base, kind: "import", importInfo };
    }
    if (value.name === "seed") {
      const domain = directiveDomain(value);
      if (domain === "graph") return { ...base, kind: "graph" };
      if (domain === "network") return { ...base, kind: "network" };
    }
  }

  if (value.kind === "Flow") {
    return { ...base, kind: "graph" };
  }

  return base;
}


function patternInfoFromDeclaration(node: PatternDeclarationNode): PatternInfo {
  const bindObject = patternBindObject(node);
  return {
    node,
    name: node.name.name,
    source: node.source,
    nameSource: node.name.source,
    params: node.params.map((param) => ({ name: param.name, source: param.source })),
    bindings: bindObject ? patternBindingsFromBindObject(bindObject) : [],
    bodySource: node.body.source,
  };
}

function patternBindObject(node: PatternDeclarationNode): ObjectNode | undefined {
  const bind = findObjectEntry(node.body, "bind");
  return bind?.value.kind === "Object" ? bind.value : undefined;
}

function patternBindingsFromBindObject(bind: ObjectNode): PatternBindingInfo[] {
  const bindings: PatternBindingInfo[] = [];
  for (const entry of bind.entries) {
    if (entry.kind !== "Assignment") continue;
    const name = referenceName(entry.target);
    if (name) bindings.push({ name, source: entry.target.source });
  }
  return bindings;
}
