import { createTatRuntimeSession, TatRuntimeSession } from "../src/runtime/session/index.js";

const sessions = new Map<string, TatRuntimeSession>();

export function getSession(id = "default"): TatRuntimeSession {
  let session = sessions.get(id);
  if (!session) {
    session = createTatRuntimeSession();
    sessions.set(id, session);
  }
  return session;
}

export function resetSession(id = "default"): void {
  sessions.get(id)?.reset();
  sessions.delete(id);
}
