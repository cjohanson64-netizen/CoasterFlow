import { parseV3Program } from "../parser/parseProgram";
import type { ProgramNode } from "../ast/nodes.js";
import { validateModuleDeclaration } from "./rules/moduleDeclarationValidator.js";
import { validateModuleRoleLint } from "./rules/moduleRoleLintValidators.js";
import { addBindingSymbol, addBoundarySymbol, addPatternSymbol } from "./symbolTable.js";
import { visitNode } from "./nodeVisitor.js";
import { collectFlowDirectiveContexts } from "./utils/validationTreeWalker.js";
import { withFlowDirectiveContext } from "./rules/directiveValidators.js";
import type {
  V3Diagnostic,
  V3DiagnosticSeverity,
  V3SymbolInfo,
  V3SymbolKind,
  V3SymbolTable,
  V3ValidationOptions,
  V3ValidationResult,
} from "./validationTypes.js";

export type {
  V3Diagnostic,
  V3DiagnosticSeverity,
  V3SymbolInfo,
  V3SymbolKind,
  V3SymbolTable,
  V3ValidationOptions,
  V3ValidationResult,
} from "./validationTypes.js";

export function validateV3Source(source: string, options: V3ValidationOptions = {}): V3ValidationResult {
  try {
    const program = parseV3Program(source);
    return validateV3Program(program, options);
  } catch (error) {
    return {
      valid: false,
      diagnostics: [
        {
          severity: "error",
          message: error instanceof Error ? error.message : "Unable to parse TAT v3 source.",
        },
      ],
      symbols: new Map(),
    };
  }
}

export function validateV3Program(program: ProgramNode, options: V3ValidationOptions = {}): V3ValidationResult {
  const diagnostics: V3Diagnostic[] = [];
  const symbols: V3SymbolTable = new Map();

  validateModuleDeclaration(program, options, diagnostics);

  for (const node of program.body) {
    if (node.kind === "PatternDeclaration") {
      addPatternSymbol(node, symbols, diagnostics);
    }

    if (node.kind === "Binding") {
      addBindingSymbol(node, symbols, diagnostics);
    }

    if (node.kind === "BoundaryDeclaration") {
      addBoundarySymbol(node, symbols, diagnostics);
    }

    if (node.kind === "Assignment" && !(node.target.kind === "Identifier" && node.value.kind === "Object")) {
      diagnostics.push({
        severity: "error",
        message: 'Top-level semantic bindings must use ":=". Only protocol-style authored contract objects may use "=".',
        source: node.source,
      });
    }
  }

  withFlowDirectiveContext(collectFlowDirectiveContexts(program), () => {
    visitNode(program, diagnostics);
  });

  validateModuleRoleLint(program, diagnostics);

  return {
    valid: diagnostics.every((diagnostic) => diagnostic.severity !== "error"),
    diagnostics,
    symbols,
  };
}
