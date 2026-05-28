import type { DirectiveNode, ModuleAccess, ModuleDeclarationNode, ModuleMode, ModuleRole, ObjectEntryNode, ObjectNode, TatNode } from "../ast/nodes.js";
import { ParseError } from "./errors.js";
import type { V3Parser } from "./parser.js";

const MODULE_ROLES = new Set<ModuleRole>([
  "graph",
  "network",
  "pattern",
  "projection",
  "boundary",
]);
const MODULE_ACCESS = new Set<ModuleAccess>(["private", "internal", "public"]);
const MODULE_MODES = new Set<ModuleMode>(["readonly", "mutable"]);

export function parseModuleDeclaration(parser: V3Parser): ModuleDeclarationNode {
  const start = parser.consumeIdentifierValue("MODULE", 'TAT files must begin with MODULE ::: <role>.');
  parser.consume("ModuleRelation", 'MODULE declaration must use ":::".');
  parser.consume("Less", 'MODULE declaration must use a role in angle brackets, like MODULE ::: <graph>.');
  const roleToken = parser.consume("Identifier", "MODULE declaration requires a module role.");
  parser.consume("Greater", 'MODULE declaration must close the role with ">".');

  const role = roleToken.value as ModuleRole;
  if (!MODULE_ROLES.has(role)) {
    throw new ParseError(
      `Unknown module role "${role}". Use graph, network, pattern, projection, or boundary.`,
      roleToken,
    );
  }

  const body = parser.check("LeftBrace") ? parser.parseObject() : undefined;
  const parsed = body ? parseModuleBody(body, parser) : {};

  return {
    kind: "ModuleDeclaration",
    role,
    ...parsed,
    body,
    source: parser.spanFrom(start, body?.source ?? parser.previous()),
  };
}

function parseModuleBody(body: ObjectNode, parser: V3Parser): Pick<ModuleDeclarationNode, "id" | "access" | "mode" | "capabilities"> {
  const result: Pick<ModuleDeclarationNode, "id" | "access" | "mode" | "capabilities"> = {};
  for (const entry of body.entries) {
    if (entry.kind !== "ObjectEntry") continue;
    const key = keyName(entry.key);
    if (key === "id") {
      if (entry.value.kind !== "Identifier") throw new ParseError("MODULE id must be an identifier.", parser.tokenFromSpan(entry.value.source ?? entry.source!));
      result.id = entry.value;
    }
    if (key === "access") {
      const access = nameFromNode(entry.value) as ModuleAccess | undefined;
      if (!access || !MODULE_ACCESS.has(access)) throw new ParseError('MODULE access must be private, internal, or public.', parser.tokenFromSpan(entry.value.source ?? entry.source!));
      result.access = access;
    }
    if (key === "mode") {
      const mode = nameFromNode(entry.value) as ModuleMode | undefined;
      if (!mode || !MODULE_MODES.has(mode)) throw new ParseError('MODULE mode must be readonly or mutable.', parser.tokenFromSpan(entry.value.source ?? entry.source!));
      result.mode = mode;
    }
    if (key === "capabilities") {
      if (entry.value.kind !== "Array") throw new ParseError("MODULE capabilities must be an array of directives.", parser.tokenFromSpan(entry.value.source ?? entry.source!));
      const capabilities: DirectiveNode[] = [];
      for (const item of entry.value.items) {
        if (item.kind !== "Directive") throw new ParseError("MODULE capabilities entries must be directive references like @query.", parser.tokenFromSpan(item.source ?? entry.source!));
        capabilities.push(item);
      }
      result.capabilities = capabilities;
    }
  }
  return result;
}

function keyName(key: ObjectEntryNode["key"]): string | undefined {
  if (key.kind === "Identifier") return key.name;
  if (key.kind === "Path") return key.parts.map((part) => part.name).join(".");
  if (key.literalKind === "string") return key.value;
  return undefined;
}

function nameFromNode(node: TatNode): string | undefined {
  if (node.kind === "Identifier") return node.name;
  if (node.kind === "Path") return node.parts.map((part) => part.name).join(".");
  if (node.kind === "Literal" && node.value !== null) return String(node.value);
  return undefined;
}
