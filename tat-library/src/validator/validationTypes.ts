import type { BindingNode } from "../ast/nodes.js";
import type { SourceSpan } from "../diagnostics/sourceSpan.js";

export type V3DiagnosticSeverity = "error" | "warning";

export interface V3Diagnostic {
  severity: V3DiagnosticSeverity;
  message: string;
  source?: SourceSpan;
}

export type V3SymbolKind =
  | "network"
  | "pattern"
  | "node"
  | "edge"
  | "action"
  | "projection"
  | "graph"
  | "boundary"
  | "traversal"
  | "match"
  | "value"
  | "unknown";

export interface V3SymbolInfo {
  name: string;
  symbolKind: V3SymbolKind;
  node: BindingNode;
  scope: "module";
}

export type V3SymbolTable = Map<string, V3SymbolInfo>;

export interface V3ValidationOptions {
  currentFile?: string;
}

export interface V3ValidationResult {
  valid: boolean;
  diagnostics: V3Diagnostic[];
  symbols: V3SymbolTable;
}
