import type { DirectiveNode, ExportNode, ObjectEntryNode, TatNode } from "../ast/nodes.js";
import type { V3RuntimeBindings, V3RuntimeContext } from "../runtime/context.js";

export type { V3RuntimeBindings };

export function collectExports(exports: Array<ExportNode | DirectiveNode>, context: V3RuntimeContext): void {
  if (!context.exports) context.exports = {};
  if (!context.exportsByDomain) context.exportsByDomain = {};

  for (const exportNode of exports) {
    const domain = exportDomain(exportNode);
    const domainExports = domain ? (context.exportsByDomain[domain] ??= {}) : undefined;

    for (const name of exportedNames(exportNode)) {
      const value = context.bindings[name];
      if (!value) {
        runtimeError(context, `Cannot export unknown binding "${name}".`);
        continue;
      }
      context.exports[name] = value;
      if (domainExports) {
        domainExports[name] = value;
      }
    }
  }
}

function exportDomain(exportNode: ExportNode | DirectiveNode): string | undefined {
  if (exportNode.kind !== "Directive") return undefined;
  const domain = exportNode.args[0];
  return nameFromNode(domain);
}

function exportedNames(exportNode: ExportNode | DirectiveNode): string[] {
  if (exportNode.kind === "Export") return exportNode.names.map((item) => item.name);
  const body = exportNode.body?.kind === "Object" ? exportNode.body : undefined;
  const exports = body?.entries.find((entry): entry is ObjectEntryNode => entry.kind === "ObjectEntry" && keyName(entry.key) === "exports")?.value;
  if (exports?.kind !== "Array") return [];
  return exports.items.map(nameFromNode).filter((name): name is string => Boolean(name));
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

function runtimeError(context: V3RuntimeContext, message: string): void {
  context.diagnostics.push({
    severity: "error",
    message,
  });
}
