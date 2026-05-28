import type { V3RuntimeOptions, V3RuntimeResult } from "../context.js";

export interface TatSessionLoadRequest {
  source: string;
  options?: V3RuntimeOptions;
}

export interface TatSessionDispatchRequest {
  type?: string;
  injections?: V3RuntimeOptions["injections"];
  options?: Partial<V3RuntimeOptions>;
}

export interface TatSessionSnapshot {
  loaded: boolean;
  loadCount: number;
  dispatchCount: number;
  result: V3RuntimeResult;
}
