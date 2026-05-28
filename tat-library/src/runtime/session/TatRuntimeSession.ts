import { parseV3Program } from "../../parser/parseProgram.js";
import type { V3RuntimeOptions, V3RuntimeResult, V4CommunicationTraceEntry } from "../context.js";
import { runV3Program } from "../engine/runProgram.js";
import type { TatRuntimeSessionState } from "./sessionState.js";
import type { TatSessionDispatchRequest, TatSessionLoadRequest, TatSessionSnapshot } from "./sessionTypes.js";

function mergeOptions(base: V3RuntimeOptions, next?: Partial<V3RuntimeOptions>): V3RuntimeOptions {
  return {
    ...base,
    ...(next ?? {}),
    moduleResolver: next?.moduleResolver ?? base.moduleResolver,
    injections: next?.injections ?? base.injections,
    moduleCache: next?.moduleCache ?? base.moduleCache,
    importStack: next?.importStack ?? base.importStack,
  };
}

function mergeCommunicationTrace(
  previous: V4CommunicationTraceEntry[],
  current: V4CommunicationTraceEntry[],
): V4CommunicationTraceEntry[] {
  if (previous.length === 0) {
    return current;
  }

  return [...previous, ...current];
}

export class TatRuntimeSession {
  private state?: TatRuntimeSessionState;

  load(request: TatSessionLoadRequest): TatSessionSnapshot {
    const source = request.source;
    const program = parseV3Program(source);
    const options: V3RuntimeOptions = {
      ...(request.options ?? {}),
      moduleCache: request.options?.moduleCache ?? new Map(),
      importStack: request.options?.importStack ?? [],
    };
    const latestResult = runV3Program(program, options);

    this.state = {
      source,
      program,
      options,
      latestResult,
      communicationTrace: [...(latestResult.communicationTrace ?? [])],
      loadCount: (this.state?.loadCount ?? 0) + 1,
      dispatchCount: 0,
    };

    return this.snapshot();
  }

  dispatch(request: TatSessionDispatchRequest = {}): TatSessionSnapshot {
    if (!this.state) {
      throw new Error("TAT runtime session has not been loaded.");
    }

    const nextOptions = mergeOptions(this.state.options, {
      ...(request.options ?? {}),
      injections: request.injections ?? request.options?.injections ?? this.state.options.injections,
      moduleCache: request.options?.moduleCache ?? new Map(),
      importStack: request.options?.importStack ?? [],
    });

    const latestResult = runV3Program(this.state.program, nextOptions);
    const communicationTrace = mergeCommunicationTrace(
      this.state.communicationTrace,
      latestResult.communicationTrace ?? [],
    );
    latestResult.communicationTrace = communicationTrace;

    this.state = {
      ...this.state,
      options: nextOptions,
      latestResult,
      communicationTrace,
      dispatchCount: this.state.dispatchCount + 1,
    };

    return this.snapshot();
  }

  result(): V3RuntimeResult {
    if (!this.state) {
      throw new Error("TAT runtime session has not been loaded.");
    }

    return this.state.latestResult;
  }

  reset(): void {
    this.state = undefined;
  }

  snapshot(): TatSessionSnapshot {
    if (!this.state) {
      throw new Error("TAT runtime session has not been loaded.");
    }

    return {
      loaded: true,
      loadCount: this.state.loadCount,
      dispatchCount: this.state.dispatchCount,
      result: this.state.latestResult,
    };
  }
}
