import type { ProgramNode } from "../../ast/nodes.js";
import type { V3RuntimeOptions, V3RuntimeResult, V4CommunicationTraceEntry } from "../context.js";

export interface TatRuntimeSessionState {
  source: string;
  program: ProgramNode;
  options: V3RuntimeOptions;
  latestResult: V3RuntimeResult;
  communicationTrace: V4CommunicationTraceEntry[];
  loadCount: number;
  dispatchCount: number;
}
