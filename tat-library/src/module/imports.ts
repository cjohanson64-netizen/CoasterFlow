import type { BindingNode, DirectiveNode, ImportNode, LiteralNode, ObjectEntryNode, ProgramNode, TatNode } from "../ast/nodes.js";
import type { V3RuntimeContext, V3RuntimeResult, V3RuntimeValue } from "../runtime/context.js";

type RunModuleSource = (source: string, options?: V3RuntimeContext["options"]) => V3RuntimeResult;

export function importModules(
  imports: Array<ImportNode | DirectiveNode>,
  program: ProgramNode,
  context: V3RuntimeContext,
  runSource: RunModuleSource,
): void {
  if (imports.length === 0) return;

  const resolver = context.options?.moduleResolver;
  if (!resolver) {
    runtimeError(context, "A module resolver is required to import TAT modules.");
    return;
  }

  const localBindings = new Set(
    program.body
      .filter((node): node is BindingNode => node.kind === "Binding")
      .map((node) => node.name.name),
  );

  for (const importNode of imports) {
    const importPath = importPathFrom(importNode);
    if (!importPath) {
      runtimeError(context, "@import(domain) requires a string from value.");
      continue;
    }
    const resolvedPath = resolver.resolvePath
      ? resolver.resolvePath(importPath, context.options?.currentFile)
      : importPath;
    const moduleResult = executeImportedModule(resolvedPath, importPath, context, runSource);
    if (!moduleResult) continue;

    const domain = importDomain(importNode);
    for (const imported of importedNames(importNode)) {
      const name = imported;
      if (localBindings.has(name) || context.bindings[name]) {
        runtimeError(context, `Imported binding "${name}" conflicts with local binding.`);
        continue;
      }

      const value = exportedValue(moduleResult, domain, name);
      if (!value) {
        runtimeError(
          context,
          domain
            ? `Module "${importPath}" does not export "${name}" under domain "${domain}".`
            : `Module "${importPath}" does not export "${name}".`,
        );
        continue;
      }

      if (!canImportModule(moduleResult, context, importPath)) continue;
      materializeImport(context, name, value, domain);
    }
  }
}

function importDomain(importNode: ImportNode | DirectiveNode): string | undefined {
  if (importNode.kind !== "Directive") return undefined;
  return nameFromNode(importNode.args[0]);
}

function exportedValue(moduleResult: V3RuntimeResult, domain: string | undefined, name: string): V3RuntimeValue | undefined {
  if (!domain) return moduleResult.exports[name];
  return moduleResult.exportsByDomain?.[domain]?.[name];
}

function materializeImport(
  context: V3RuntimeContext,
  name: string,
  value: V3RuntimeValue,
  domain: string | undefined,
): void {
  context.bindings[name] = value;

  switch (domain) {
    case "graph":
      if (value.type === "graph") {
        context.graphs[name] = value;
        return;
      }
      runtimeError(context, `Imported binding "${name}" is not a graph.`);
      return;
    case "network":
      if (value.type === "network") {
        context.networks[name] = value;
        return;
      }
      runtimeError(context, `Imported binding "${name}" is not a network.`);
      return;
    case "boundary":
      if (value.type === "boundary") {
        context.boundaries[name] = value;
        return;
      }
      runtimeError(context, `Imported binding "${name}" is not a boundary.`);
      return;
    case "protocol":
      if (value.type === "protocol") {
        context.protocols[name] = value;
        return;
      }
      runtimeError(context, `Imported binding "${name}" is not a protocol.`);
      return;
    case "module":
      return;
    case "projection":
      if (value.type === "constructor" && value.constructorKind === "projection") {
        context.projections[name] = value;
        return;
      }
      runtimeError(context, `Imported binding "${name}" is not a projection.`);
      return;
    case "pattern":
      if (value.type === "patternConstructor") {
        context.patterns[name] = value;
        return;
      }
      runtimeError(context, `Imported binding "${name}" is not a pattern.`);
      return;
    default:
      materializeByRuntimeType(context, name, value);
  }
}

function materializeByRuntimeType(context: V3RuntimeContext, name: string, value: V3RuntimeValue): void {
  if (value.type === "graph") {
    context.graphs[name] = value;
  }
  if (value.type === "network") {
    context.networks[name] = value;
  }
  if (value.type === "boundary") {
    context.boundaries[name] = value;
  }
  if (value.type === "protocol") {
    context.protocols[name] = value;
  }
  if (value.type === "boundaryContract") {
    context.boundaryContracts[name] = value;
  }
  if (value.type === "constructor" && value.constructorKind === "projection") {
    context.projections[name] = value;
  }
  if (value.type === "patternConstructor") {
    context.patterns[name] = value;
  }
}

function importPathFrom(importNode: ImportNode | DirectiveNode): string | undefined {
  if (importNode.kind === "Import") return importNode.from.value;
  const body = importNode.body?.kind === "Object" ? importNode.body : undefined;
  const from = body?.entries.find((entry): entry is ObjectEntryNode => entry.kind === "ObjectEntry" && keyName(entry.key) === "from")?.value;
  return from?.kind === "Literal" && from.literalKind === "string" ? from.value : undefined;
}

function importedNames(importNode: ImportNode | DirectiveNode): string[] {
  if (importNode.kind === "Import") return importNode.imports.map((item) => item.name);
  const body = importNode.body?.kind === "Object" ? importNode.body : undefined;
  const imports = body?.entries.find((entry): entry is ObjectEntryNode => entry.kind === "ObjectEntry" && keyName(entry.key) === "imports")?.value;
  if (imports?.kind !== "Array") return [];
  return imports.items.map(nameFromNode).filter((name): name is string => Boolean(name));
}

function nameFromNode(node: TatNode): string | undefined {
  if (node.kind === "Identifier") return node.name;
  if (node.kind === "Path") return node.parts.map((part) => part.name).join(".");
  if (node.kind === "Literal" && node.literalKind === "string") return node.value;
  return undefined;
}

function keyName(key: ObjectEntryNode["key"]): string | undefined {
  if (key.kind === "Identifier") return key.name;
  if (key.kind === "Path") return key.parts.map((part) => part.name).join(".");
  if (key.literalKind === "string") return key.value;
  return undefined;
}

function executeImportedModule(
  resolvedPath: string,
  importPath: string,
  context: V3RuntimeContext,
  runSource: RunModuleSource,
): V3RuntimeResult | undefined {
  const resolver = context.options?.moduleResolver;
  if (!resolver) return undefined;
  const options = context.options;
  if (!options) return undefined;

  const cache = options.moduleCache ?? new Map<string, V3RuntimeResult>();
  options.moduleCache = cache;

  if (cache.has(resolvedPath)) {
    return cache.get(resolvedPath);
  }

  const stack = options.importStack ?? [];
  const currentFile = options.currentFile;
  const activeStack = currentFile && stack[stack.length - 1] !== currentFile ? [...stack, currentFile] : stack;
  if (activeStack.includes(resolvedPath)) {
    runtimeError(context, `Circular TAT import detected: ${[...activeStack, resolvedPath].join(" -> ")}.`);
    return undefined;
  }

  let source: string;
  try {
    source = resolver.readModule(resolvedPath, currentFile);
  } catch (error) {
    const message = error instanceof Error ? error.message : `Unable to read module "${importPath}".`;
    runtimeError(context, message);
    return undefined;
  }

  const result = runSource(source, {
    ...context.options,
    currentFile: resolvedPath,
    moduleCache: cache,
    importStack: [...activeStack, resolvedPath],
  });
  cache.set(resolvedPath, result);
  context.diagnostics.push(...result.diagnostics);

  return result;
}

function runtimeError(context: V3RuntimeContext, message: string): void {
  context.diagnostics.push({
    severity: "error",
    message,
  });
}

function canImportModule(moduleResult: V3RuntimeResult, context: V3RuntimeContext, importPath: string): boolean {
  if (moduleResult.module.access === "private" && moduleResult.module.fileName !== context.options?.currentFile) {
    runtimeError(context, `Module "${importPath}" is private and cannot be imported by another module.`);
    return false;
  }
  return true;
}
