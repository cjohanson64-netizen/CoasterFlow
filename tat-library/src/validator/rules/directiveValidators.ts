import type { DirectiveNode, FlowBodyNode, FlowStepNode, ObjectNode, TatNode } from "../../ast/nodes.js";
import {
  ACTION_FORBIDDEN_DIRECTIVES,
  ACTIVE_DIRECTIVES,
  ALLOWED_DOMAINS,
  CONDITION_KEYS,
  DOMAIN_DIRECTIVES,
  EXPLANATION_DIRECTIVES,
  EXPLANATION_INCLUDES,
  MUTATION_DOMAINS,
  NETWORK_SEED_KEYS,
  GRAPH_SEED_KEYS,
  MUTATION_FLOW_DIRECTIVES,
  PLURAL_DOMAIN_SUGGESTIONS,
  PROJECT_FORBIDDEN_DIRECTIVES,
  PURE_EXPRESSION_FORBIDDEN_DIRECTIVES,
  QUERY_FORBIDDEN_DIRECTIVES,
  SEED_FORBIDDEN_DIRECTIVES,
  TRAVERSE_KEYS,
  UPDATE_DOMAINS,
} from "../domains.js";
import type { V3Diagnostic } from "../validationTypes.js";
import { findObjectEntry, getFirstIdentifierArg, isNumberLiteral, keyName, valueName } from "../utils/astUtils.js";
import { collectDirectives, containsBinding, containsFlow } from "../utils/validationTreeWalker.js";

let activeFlowDirectiveContext = new WeakMap<DirectiveNode, FlowStepNode["operator"]>();

export function withFlowDirectiveContext<T>(
  context: WeakMap<DirectiveNode, FlowStepNode["operator"]>,
  callback: () => T,
): T {
  const previousFlowDirectiveContext = activeFlowDirectiveContext;
  activeFlowDirectiveContext = context;
  try {
    return callback();
  } finally {
    activeFlowDirectiveContext = previousFlowDirectiveContext;
  }
}

export function validateDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  if (!ACTIVE_DIRECTIVES.has(node.name)) {
    diagnostics.push({
      severity: "error",
      message: `Unknown TAT directive "@${node.name}".`,
      source: node.source,
    });
  }

  if (DOMAIN_DIRECTIVES.has(node.name)) {
    validateDomainArgument(node, diagnostics);
  }

  if (node.name === "inject" && activeFlowDirectiveContext.get(node) !== "<-") {
    diagnostics.push({
      severity: "error",
      message: '@inject(...) must be used in injection flow with "<-".',
      source: node.source,
    });
  }

  // V4.2 interrogatives are read-only explanation directives and may be bound directly or used in projection flow.

  switch (node.name) {
    case "seed":
      validateSeedDirective(node, diagnostics);
      break;
    case "query":
      validateQueryDirective(node, diagnostics);
      break;
    case "derive":
      validateDeriveDirective(node, diagnostics);
      break;
    case "graft":
      validateGraftDirective(node, diagnostics);
      break;
    case "prune":
      validatePruneDirective(node, diagnostics);
      break;
    case "update":
      validateUpdateDirective(node, diagnostics);
      break;
    case "traverse":
      validateTraverseDirective(node, diagnostics);
      break;
    case "match":
      validateMatchDirective(node, diagnostics);
      break;
    case "select":
      validateSelectDirective(node, diagnostics);
      break;
    case "import":
      validateImportDirective(node, diagnostics);
      break;
    case "export":
      validateExportDirective(node, diagnostics);
      break;
    case "action":
      validateActionDirective(node, diagnostics);
      break;
    case "project":
      validateProjectDirective(node, diagnostics);
      break;
    case "inject":
      validateInjectDirective(node, diagnostics);
      break;
    case "repeat":
      validateRepeatDirective(node, diagnostics);
      break;
    case "weigh":
      validateWeighDirective(node, diagnostics);
      break;
    case "who":
    case "what":
    case "where":
    case "when":
    case "why":
    case "how":
      validateExplanationDirective(node, diagnostics);
      break;
  }
}

function validateDomainArgument(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  const domainArg = node.args[0];
  if (!domainArg || domainArg.kind !== "Identifier") return;

  const domain = domainArg.name;
  if (ALLOWED_DOMAINS.has(domain)) return;

  const singular = PLURAL_DOMAIN_SUGGESTIONS.get(domain);
  if (singular) {
    diagnostics.push({
      severity: "error",
      message: `Use singular domain "${singular}" instead of "${domain}".`,
      source: domainArg.source,
    });
  }
}

function validateSeedDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@seed(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, new Set(["graph", "network"]), diagnostics);
  const body = requireObjectBody(node, "@seed(domain) requires a body.", diagnostics);
  if (!body) return;

  const domain = getFirstIdentifierArg(node) ?? "graph";
  const allowedKeys = domain === "network" ? NETWORK_SEED_KEYS : GRAPH_SEED_KEYS;
  validateAllowedBodyKeys(body, allowedKeys, `@seed(${domain})`, diagnostics);

  const requiredKey = domain === "network" ? "anchor" : "root";
  if (!findObjectEntry(body, requiredKey)) {
    diagnostics.push({
      severity: "error",
      message: domain === "network" ? `@seed(network) requires an anchor value.` : "@seed(graph) requires a root value.",
      source: node.source,
    });
  }

  reportForbiddenDirectives(body, SEED_FORBIDDEN_DIRECTIVES, `@seed(${domain})`, diagnostics);

  if (containsFlow(body)) {
    diagnostics.push({
      severity: "error",
      message: `@seed(${domain}) may not contain flow operators.`,
      source: body.source,
    });
  }
}

function validateQueryDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@query(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, ALLOWED_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@query(...) should have a body.", diagnostics);
  if (!body) return;

  for (const entry of body.entries) {
    if (entry.kind !== "ObjectEntry" || keyName(entry.key) !== "query") continue;

    const domain = getFirstIdentifierArg(node) ?? "domain";
    diagnostics.push({
      severity: "error",
      message: `@query(${domain}) uses canonical direct fields. Remove the query: { ... } wrapper.`,
      source: entry.source,
    });
  }

  reportForbiddenDirectives(body, QUERY_FORBIDDEN_DIRECTIVES, "@query()", diagnostics);
}

function validateDeriveDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@derive(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, ALLOWED_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@derive(domain) requires a body.", diagnostics);
  if (!body) return;

  const formula = findObjectEntry(body, "formula") ?? findObjectEntry(body, "value");
  if (!formula) {
    diagnostics.push({
      severity: "error",
      message: "@derive(domain) requires a formula or inline value expression.",
      source: node.source,
    });
  } else {
    reportForbiddenDirectives(formula.value, PURE_EXPRESSION_FORBIDDEN_DIRECTIVES, "@derive(...).value", diagnostics);
  }
}

function validateGraftDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@graft(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, MUTATION_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@graft(...) requires a body.", diagnostics);
  if (!body) return;

  validateNoConditionKeys(body, "@graft(...)", diagnostics);
}

function validatePruneDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@prune(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, MUTATION_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@prune(...) requires a body.", diagnostics);
  if (!body) return;

  validateNoConditionKeys(body, "@prune(...)", diagnostics);
}

function validateUpdateDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@update(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, UPDATE_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@update(...) requires a body.", diagnostics);
  if (!body) return;

  validateNoConditionKeys(body, "@update(...)", diagnostics);

  for (const entry of body.entries) {
    if (entry.kind === "ObjectEntry" && keyName(entry.key) === "updates") {
      const domain = getFirstIdentifierArg(node) ?? "domain";
      diagnostics.push({
        severity: "error",
        message: `@update(${domain}) uses direct assignments. Remove the updates: [] wrapper.`,
        source: entry.source,
      });
      continue;
    }

    if (entry.kind !== "Assignment") {
      diagnostics.push({
        severity: "error",
        message: '@update(...) body entries must be direct assignments using "=".',
        source: entry.source,
      });
    }
  }
}

function validateTraverseDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@traverse(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, new Set(["graph", "network"]), diagnostics);
  const body = requireObjectBody(node, "@traverse(domain) requires a body.", diagnostics);
  if (!body) return;

  validateAllowedBodyKeys(body, new Set([...TRAVERSE_KEYS, "target"]), "@traverse(domain)", diagnostics);

  if (!findObjectEntry(body, "target")) {
    diagnostics.push({
      severity: "error",
      message: "@traverse(domain) requires a target value.",
      source: node.source,
    });
  }

  for (const key of ["from", "to"] as const) {
    if (!findObjectEntry(body, key)) {
      diagnostics.push({
        severity: "error",
        message: `@traverse(domain) requires a "${key}" value.`,
        source: node.source,
      });
    }
  }

  for (const key of ["depth", "limit"] as const) {
    const entry = findObjectEntry(body, key);
    if (entry && isNumberLiteral(entry.value) && (!Number.isFinite(entry.value.value) || entry.value.value <= 0)) {
      diagnostics.push({
        severity: "error",
        message: `@traverse(domain) "${key}" must be a positive number.`,
        source: entry.value.source,
      });
    }
  }

  const returnEntry = findObjectEntry(body, "return");
  const returnValue = returnEntry ? valueName(returnEntry.value) : undefined;
  if (returnValue && returnValue !== "first" && returnValue !== "all") {
    diagnostics.push({
      severity: "error",
      message: '@traverse(domain) return value must be "first" or "all".',
      source: returnEntry?.value.source,
    });
  }
}

function validateMatchDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@match(domain) requires exactly one return-domain argument.", diagnostics);
  validateDomainAllowed(node, ALLOWED_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@match(domain) requires a body.", diagnostics);
  if (!body) return;

  const whereEntry = findObjectEntry(body, "where");
  if (!whereEntry) {
    const domain = getFirstIdentifierArg(node) ?? "domain";
    diagnostics.push({
      severity: "error",
      message: `@match(${domain}) requires a where block.`,
      source: node.source,
    });
    return;
  }

  reportForbiddenDirectives(whereEntry.value, QUERY_FORBIDDEN_DIRECTIVES, "@match() where", diagnostics);
}

function validateSelectDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@select(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, ALLOWED_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@select(domain) requires a body.", diagnostics);
  if (!body) return;

  if (!findObjectEntry(body, "from")) {
    diagnostics.push({
      severity: "error",
      message: "@select(domain) requires a from value.",
      source: node.source,
    });
  }

  const limit = findObjectEntry(body, "limit")?.value;
  if (limit && !isNumberLiteral(limit)) {
    diagnostics.push({
      severity: "error",
      message: "@select(domain) limit must be a number.",
      source: limit.source,
    });
  }
}

function validateImportDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@import(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, ALLOWED_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@import(domain) requires a body.", diagnostics);
  if (!body) return;
  const from = findObjectEntry(body, "from")?.value;
  if (!(from?.kind === "Literal" && from.literalKind === "string") && from?.kind !== "Identifier") {
    diagnostics.push({
      severity: "error",
      message: '@import(domain) requires from: "fileName.tat" or a sourceFile parameter.',
      source: node.source,
    });
  }
  const imports = findObjectEntry(body, "imports")?.value;
  if (imports?.kind !== "Array") {
    diagnostics.push({
      severity: "error",
      message: "@import(domain) requires imports: [...].",
      source: node.source,
    });
  }
}

function validateExportDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@export(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, ALLOWED_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@export(domain) requires a body.", diagnostics);
  if (!body) return;
  const exports = findObjectEntry(body, "exports")?.value;
  if (exports?.kind !== "Array") {
    diagnostics.push({
      severity: "error",
      message: "@export(domain) requires exports: [...].",
      source: node.source,
    });
  }
}

function validateActionDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@action(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, new Set(["graph", "network"]), diagnostics);

  const body = requireAnyBody(node, "@action(domain) requires a body.", diagnostics);
  if (!body) return;

  if (containsBinding(body)) {
    diagnostics.push({
      severity: "error",
      message: "Top-level bindings are not allowed inside @action(...).",
      source: body.source,
    });
  }

  reportForbiddenDirectives(body, ACTION_FORBIDDEN_DIRECTIVES, "@action()", diagnostics);
}

function validateProjectDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@project(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, new Set(["graph", "network"]), diagnostics);
  requireObjectBody(node, "@project(domain) requires a body.", diagnostics);
  collectDirectives(node, (directive) => {
    if (directive === node || !PROJECT_FORBIDDEN_DIRECTIVES.has(directive.name)) return;

    diagnostics.push({
      severity: "error",
      message: "Mutation directives are not allowed inside @project(...).",
      source: directive.source,
    });
  });
}

function validateInjectDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  if (node.args.length !== 2) {
    diagnostics.push({
      severity: "error",
      message: "@inject(...) requires hookRef and fileName arguments.",
      source: node.source,
    });
  }

  const fileName = node.args[1];
  if (fileName && !(fileName.kind === "Literal" && fileName.literalKind === "string")) {
    diagnostics.push({
      severity: "error",
      message: "@inject(...) fileName must be a string literal.",
      source: fileName.source,
    });
  }
}

function validateRepeatDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@repeat(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, new Set(["graph", "network", "pattern"]), diagnostics);

  const body = requireObjectBody(node, "@repeat(domain) requires a body.", diagnostics);
  if (!body) return;

  for (const key of ["target", "maxIterations", "while", "over", "action"] as const) {
    if (!findObjectEntry(body, key)) {
      diagnostics.push({
        severity: "error",
        message: `@repeat(domain) requires a ${key} value.`,
        source: node.source,
      });
    }
  }

  const maxIterations = findObjectEntry(body, "maxIterations")?.value;
  if (maxIterations && isNumberLiteral(maxIterations) && (!Number.isFinite(maxIterations.value) || maxIterations.value <= 0)) {
    diagnostics.push({
      severity: "error",
      message: "@repeat(domain) maxIterations must be a positive number.",
      source: maxIterations.source,
    });
  }
}

function validateWeighDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  validateExactArgCount(node, 1, "@weigh(domain) requires exactly one domain argument.", diagnostics);
  validateDomainAllowed(node, ALLOWED_DOMAINS, diagnostics);
  const body = requireObjectBody(node, "@weigh(domain) requires a body.", diagnostics);
  if (!body) return;
  for (const key of ["target", "options", "factors"] as const) {
    if (!findObjectEntry(body, key)) {
      diagnostics.push({ severity: "error", message: `@weigh(domain) requires a ${key} value.`, source: node.source });
    }
  }
}

function validateExplanationDirective(node: DirectiveNode, diagnostics: V3Diagnostic[]): void {
  if ((node.name === "when" || node.name === "where") && node.args.length !== 0) {
    diagnostics.push({
      severity: "error",
      message: node.name === "when"
        ? "@when(domain) event listeners were retired in V4.2. Use boundary receive ../ or boundary contract ::/ instead; use @when() for temporal explanation."
        : "@where() does not accept a domain argument. Use @where() { target: ... } for location/route explanation.",
      source: node.source,
    });
  }
  const includes = EXPLANATION_INCLUDES[node.name as keyof typeof EXPLANATION_INCLUDES];
  if (!includes || node.body?.kind !== "Object") return;

  const includeEntry = findObjectEntry(node.body, "include");
  if (!includeEntry || includeEntry.value.kind !== "Array") return;

  for (const item of includeEntry.value.items) {
    const includeValue = valueName(item);
    if (includeValue && !includes.has(includeValue)) {
      diagnostics.push({
        severity: "error",
        message: `Invalid @${node.name}() include value "${includeValue}".`,
        source: item.source,
      });
    }
  }

  if (node.name === "how") {
    const depthEntry = findObjectEntry(node.body, "depth");
    if (!depthEntry) return;
    const depthValue = depthEntry.value;
    const depthName = valueName(depthValue);
    if (depthName === "full") return;
    if (isNumberLiteral(depthValue) && Number.isFinite(depthValue.value) && depthValue.value > 0) return;
    diagnostics.push({
      severity: "error",
      message: '@how() depth must be a positive number or "full".',
      source: depthValue.source,
    });
  }
}

function validateExactArgCount(
  node: DirectiveNode,
  expected: number,
  message: string,
  diagnostics: V3Diagnostic[],
): void {
  if (node.args.length === expected) return;

  diagnostics.push({
    severity: "error",
    message,
    source: node.source,
  });
}

function validateDomainAllowed(
  node: DirectiveNode,
  allowedDomains: ReadonlySet<string>,
  diagnostics: V3Diagnostic[],
): void {
  const domainArg = node.args[0];
  if (!domainArg || domainArg.kind !== "Identifier") return;

  const domain = domainArg.name;
  if (allowedDomains.has(domain)) return;
  if (PLURAL_DOMAIN_SUGGESTIONS.has(domain)) return;

  diagnostics.push({
    severity: "error",
    message: `Unknown domain "${domain}" for @${node.name}(...).`,
    source: domainArg.source,
  });
}

function requireObjectBody(
  node: DirectiveNode,
  message: string,
  diagnostics: V3Diagnostic[],
): ObjectNode | undefined {
  if (node.body?.kind === "Object") return node.body;

  diagnostics.push({
    severity: "error",
    message,
    source: node.source,
  });
  return undefined;
}

function requireAnyBody(
  node: DirectiveNode,
  message: string,
  diagnostics: V3Diagnostic[],
): ObjectNode | FlowBodyNode | undefined {
  if (node.body) return node.body;

  diagnostics.push({
    severity: "error",
    message,
    source: node.source,
  });
  return undefined;
}

export function validateAllowedBodyKeys(
  body: ObjectNode,
  allowedKeys: ReadonlySet<string>,
  directiveLabel: string,
  diagnostics: V3Diagnostic[],
): void {
  for (const entry of body.entries) {
    if (entry.kind !== "ObjectEntry") continue;

    const key = keyName(entry.key);
    if (key && !allowedKeys.has(key)) {
      diagnostics.push({
        severity: "error",
        message: `${directiveLabel} body key "${key}" is not allowed.`,
        source: entry.source,
      });
    }
  }
}

function validateNoConditionKeys(
  body: ObjectNode,
  directiveLabel: string,
  diagnostics: V3Diagnostic[],
): void {
  for (const entry of body.entries) {
    if (entry.kind !== "ObjectEntry") continue;

    const key = keyName(entry.key);
    if (key && CONDITION_KEYS.has(key)) {
      diagnostics.push({
        severity: "error",
        message: `Conditions belong in flow gates, not inside ${directiveLabel}.`,
        source: entry.source,
      });
    }
  }
}

function reportForbiddenDirectives(
  node: TatNode | ObjectNode | FlowBodyNode,
  forbiddenDirectives: ReadonlySet<string>,
  contextLabel: string,
  diagnostics: V3Diagnostic[],
  options: { skipRoot?: boolean } = {},
): void {
  collectDirectives(node, (directive) => {
    if (options.skipRoot && directive === node) return;
    if (!forbiddenDirectives.has(directive.name)) return;

    diagnostics.push({
      severity: "error",
      message: `@${directive.name}(...) is not allowed inside ${contextLabel}.`,
      source: directive.source,
    });
  });
}
