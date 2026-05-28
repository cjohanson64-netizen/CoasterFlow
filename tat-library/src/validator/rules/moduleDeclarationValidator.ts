import type { ModuleRole, ProgramNode } from "../../ast/nodes.js";
import type { V3Diagnostic, V3ValidationOptions } from "../validationTypes.js";

const MODULE_ROLES = new Set<ModuleRole>(["graph", "network", "pattern", "projection", "boundary"]);
const MODULE_FILE_PATTERN = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.(graph|network|pattern|projection|boundary)\.tat$/;

export function validateModuleDeclaration(
  program: ProgramNode,
  options: V3ValidationOptions,
  diagnostics: V3Diagnostic[],
): void {
  if (!MODULE_ROLES.has(program.module.role)) {
    diagnostics.push({
      severity: "error",
      message: `Unknown module role "${program.module.role}". Use graph, network, pattern, projection, or boundary.`,
      source: program.module.source,
    });
  }

  validateModuleCapabilities(program, diagnostics);

  const currentFile = options.currentFile;
  if (!currentFile) return;

  const fileName = currentFile.split(/[\\/]/).pop() ?? currentFile;
  if (!fileName.endsWith(".tat")) return;

  const match = MODULE_FILE_PATTERN.exec(fileName);
  if (!match) {
    const parts = fileName.split(".");
    const maybeRole = parts.length >= 3 ? parts[parts.length - 2] : undefined;
    const roleList = "graph, network, pattern, projection, or boundary";

    diagnostics.push({
      severity: MODULE_ROLES.has(maybeRole as ModuleRole) ? "warning" : "error",
      message: `TAT module filename must use <module-name>.<role>.tat with a kebab-case module name and role ${roleList}.`,
      source: program.module.source,
    });
    return;
  }

  const [, , fileRole] = match;
  if (fileRole !== program.module.role) {
    diagnostics.push({
      severity: "error",
      message: `File role mismatch: filename declares ${fileRole}, but MODULE declares ${program.module.role}.`,
      source: program.module.source,
    });
  }
}


const READONLY_CAPABILITIES = new Set(["query", "derive", "select", "project", "who", "what", "where", "when", "why", "how"]);
const MUTABLE_CAPABILITIES = new Set([...READONLY_CAPABILITIES, "graft", "prune", "update", "apply"]);

function validateModuleCapabilities(program: ProgramNode, diagnostics: V3Diagnostic[]): void {
  const capabilities = program.module.capabilities;
  if (!capabilities) return;
  const mode = program.module.mode ?? "readonly";
  const allowed = mode === "mutable" ? MUTABLE_CAPABILITIES : READONLY_CAPABILITIES;
  for (const capability of capabilities) {
    if (!allowed.has(capability.name)) {
      diagnostics.push({
        severity: "error",
        message: `@${capability.name} is not allowed in ${mode} module capabilities.`,
        source: capability.source,
      });
    }
  }
}
