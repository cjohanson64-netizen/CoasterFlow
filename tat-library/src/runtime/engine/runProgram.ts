import type { AssignmentNode, BindingNode, BoundaryContractNode, BoundaryDeclarationNode, CommunicationStatementNode, DirectiveNode, ExportNode, FlowNode, ImportNode, ObjectNode, PatternDeclarationNode, ProgramNode } from "../../ast/nodes.js";
import { collectExports } from "../../module/exports.js";
import { importModules } from "../../module/imports.js";
import { validateV3Program } from "../../validator/validateProgram.js";
import { isReadDirective, isSeedDirective } from "../bindings/classifyBinding.js";
import { evaluateReadBinding } from "../bindings/evaluateReadBinding.js";
import { evaluateTopLevelBinding } from "../bindings/evaluateTopLevelBinding.js";
import type { V3RuntimeContext, V3RuntimeOptions, V3RuntimeResult } from "../context.js";
import { executeSeedBinding } from "../directives/seed.js";
import { createBoundaryContractInstance, createBoundaryInstance, createProtocolInstance, executeCommunicationStatement, finalizeCommunicationDiagnostics } from "../communication/index.js";
import { createWhenListener } from "../directives/when.js";
import { evaluateFlowBinding } from "../flow/evaluateFlowBinding.js";
import type { V3PatternConstructorValue } from "../patterns/patternValue.js";
import { createResult } from "./createResult.js";
import { runV3Source } from "./runSource.js";

export function runV3Program(program: ProgramNode, options: V3RuntimeOptions = {}): V3RuntimeResult {
  const validation = validateV3Program(program, { currentFile: options.currentFile });
  const context: V3RuntimeContext = {
    bindings: {},
    graphs: {},
    bridges: {},
    networks: {},
    boundaries: {},
    protocols: {},
    boundaryContracts: {},
    patterns: {},
    communicationTrace: [],
    projections: {},
    events: [],
    diagnostics: [...validation.diagnostics],
    options,
    module: moduleInfo(program, options.currentFile),
    whenListeners: [],
    triggerDepth: 0,
    exports: {},
    exportsByDomain: {},
  };

  if (program.module.id) {
    context.bindings[program.module.id.name] = { type: "primitive", value: program.module.id.name, node: program.module };
  }

  if (!validation.valid) {
    return createResult(context);
  }

  const graphBindings: BindingNode[] = [];
  const readBindings: BindingNode[] = [];
  const flowBindings: BindingNode[] = [];
  const imports: Array<ImportNode | DirectiveNode> = [];
  const exports: Array<ExportNode | DirectiveNode> = [];
  const patterns: PatternDeclarationNode[] = [];
  const boundaries: BoundaryDeclarationNode[] = [];
  const boundaryContracts: BoundaryContractNode[] = [];
  const communications: CommunicationStatementNode[] = [];
  const assignments: AssignmentNode[] = [];

  for (const statement of program.body) {
    if (statement.kind === "Import") {
      imports.push(statement);
      continue;
    }

    if (statement.kind === "Export") {
      exports.push(statement);
      continue;
    }

    if (statement.kind === "PatternDeclaration") {
      patterns.push(statement);
      continue;
    }

    if (statement.kind === "BoundaryDeclaration") {
      boundaries.push(statement);
      continue;
    }

    if (statement.kind === "BoundaryContract") {
      boundaryContracts.push(statement);
      continue;
    }

    if (statement.kind === "Assignment") {
      assignments.push(statement);
      continue;
    }

    if (statement.kind === "CommunicationStatement") {
      communications.push(statement);
      continue;
    }

    if (statement.kind === "Directive" && statement.name === "import") {
      imports.push(statement);
      continue;
    }

    if (statement.kind === "Directive" && statement.name === "export") {
      exports.push(statement);
      continue;
    }

    if (statement.kind === "Directive" && statement.name === "when") {
      context.whenListeners?.push(createWhenListener(statement));
      continue;
    }

    if (statement.kind !== "Binding") continue;

    if (statement.value.kind === "Directive" && statement.value.name === "import") {
      imports.push(statement.value);
      continue;
    }

    if (isSeedDirective(statement.value)) {
      graphBindings.push(statement);
      continue;
    }

    if (isReadDirective(statement.value) || statement.value.kind === "Invocation" || statement.value.kind === "Path") {
      readBindings.push(statement);
      continue;
    }

    if (statement.value.kind === "Flow") {
      flowBindings.push(statement);
      continue;
    }

    const value = evaluateTopLevelBinding(statement);
    context.bindings[statement.name.name] = value;
    if (value.type === "bridge") {
      context.bridges[statement.name.name] = value;
    }
  }

  for (const assignment of assignments) {
    if (assignment.target.kind === "Identifier" && assignment.value.kind === "Object" && hasChannelsField(assignment.value)) {
      const protocol = createProtocolInstance(assignment.target.name, assignment.value);
      context.protocols[protocol.id] = protocol;
      context.bindings[protocol.id] = protocol;
    }
  }

  for (const boundary of boundaries) {
    const instance = createBoundaryInstance(boundary);
    context.boundaries[boundary.name.name] = instance;
    context.bindings[boundary.name.name] = instance;
  }

  for (const contract of boundaryContracts) {
    const instance = createBoundaryContractInstance(contract, context);
    context.boundaryContracts[instance.id] = instance;
    context.bindings[instance.id] = instance;
  }

  for (const pattern of patterns) {
    const constructor: V3PatternConstructorValue = {
      type: "patternConstructor",
      name: pattern.name.name,
      params: pattern.params.map((param) => param.name),
      node: pattern,
    };
    context.bindings[pattern.name.name] = constructor;
    context.patterns[pattern.name.name] = constructor;
  }

  importModules(imports, program, context, runV3Source);

  for (const binding of graphBindings) {
    const seeded = executeSeedBinding(binding, binding.value as DirectiveNode, context);
    context.bindings[binding.name.name] = seeded;
    if (seeded.type === "graph") {
      context.graphs[binding.name.name] = seeded;
    } else {
      context.networks[binding.name.name] = seeded;
    }
  }

  for (const binding of readBindings) {
    context.bindings[binding.name.name] = evaluateReadBinding(binding, context);
  }

  for (const binding of flowBindings) {
    context.bindings[binding.name.name] = evaluateFlowBinding(binding, binding.value as FlowNode, context);
  }

  for (const [name, value] of Object.entries(context.bindings)) {
    if (value.type === "constructor" && value.constructorKind === "projection") {
      context.projections[name] = value;
    }
  }

  for (const communication of communications) {
    executeCommunicationStatement(communication, context);
  }

  for (const binding of readBindings) {
    if (binding.value.kind === "Directive" && isInterrogativeDirective(binding.value.name)) {
      context.bindings[binding.name.name] = evaluateReadBinding(binding, context);
    }
  }

  finalizeCommunicationDiagnostics(context);

  collectExports(exports, context);

  return createResult(context);
}


const READONLY_DEFAULT_CAPABILITIES = ["@query", "@derive", "@select", "@project", "@who", "@what", "@where", "@when", "@why", "@how"];
const MUTABLE_DEFAULT_CAPABILITIES = [...READONLY_DEFAULT_CAPABILITIES, "@graft", "@prune", "@update", "@apply"];

function moduleInfo(program: ProgramNode, fileName: string | undefined) {
  const mode = program.module.mode ?? "readonly";
  const capabilities = program.module.capabilities?.map((capability) => `@${capability.name}`) ?? (mode === "mutable" ? MUTABLE_DEFAULT_CAPABILITIES : READONLY_DEFAULT_CAPABILITIES);
  return {
    role: program.module.role,
    id: program.module.id?.name,
    access: program.module.access ?? "private",
    mode,
    capabilities,
    fileName,
  };
}

function hasChannelsField(object: ObjectNode): boolean {
  return object.entries.some((entry) => entry.kind === "ObjectEntry" && entry.key.kind === "Identifier" && entry.key.name === "channels");
}

function isInterrogativeDirective(name: string): boolean {
  return name === "who" || name === "what" || name === "where" || name === "when" || name === "why" || name === "how";
}
