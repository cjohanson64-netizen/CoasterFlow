import { existsSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, extname, resolve } from "node:path";
import { getSession, resetSession } from "./sessionRegistry.js";
import { serializeRuntimeResult } from "./serializeResult.js";

interface InjectionSpec {
  fileName: string;
  source?: string;
  filePath?: string;
}

interface JsonPayload {
  sessionId?: string;
  source?: string;
  modulePath?: string;
  currentFile?: string;
  injections?: Record<string, InjectionSpec>;
  graph?: string;
  network?: string;
  projection?: string;
}

function sendJson(response: ServerResponse, statusCode: number, payload: unknown): void {
  response.writeHead(statusCode, { "content-type": "application/json" });
  response.end(`${JSON.stringify(payload)}\n`);
}

function readJson(request: IncomingMessage): Promise<JsonPayload> {
  return new Promise((resolvePayload, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      if (!body.trim()) {
        resolvePayload({});
        return;
      }
      try {
        resolvePayload(JSON.parse(body) as JsonPayload);
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function resolveTatImport(importPath: string, currentFile?: string): string {
  const baseDir = currentFile ? dirname(currentFile) : process.cwd();
  const resolvedPath = resolve(baseDir, importPath);
  if (existsSync(resolvedPath)) return resolvedPath;
  if (!extname(resolvedPath)) {
    const withTat = `${resolvedPath}.tat`;
    if (existsSync(withTat)) return withTat;
  }
  return resolvedPath;
}

function readTatModule(resolvedPath: string): string {
  if (!existsSync(resolvedPath)) {
    throw new Error(`Unable to read TAT module. File does not exist: ${resolvedPath}`);
  }
  return readFileSync(resolvedPath, "utf8");
}

function buildInjections(injections?: Record<string, InjectionSpec>) {
  const registry: Record<string, { fileName: string; run: () => string }> = {};
  for (const [hookRef, injection] of Object.entries(injections ?? {})) {
    registry[hookRef] = {
      fileName: injection.fileName,
      run: () => {
        if (typeof injection.source === "string") return injection.source;
        if (injection.filePath) return readFileSync(resolve(process.cwd(), injection.filePath), "utf8");
        return "";
      },
    };
  }
  return registry;
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  if (request.method === "GET" && url.pathname === "/health") {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "POST" && url.pathname === "/session/load") {
    const payload = await readJson(request);
    const session = getSession(payload.sessionId);
    const modulePath = payload.modulePath ? resolve(process.cwd(), payload.modulePath) : undefined;
    const source = payload.source ?? (modulePath ? readFileSync(modulePath, "utf8") : undefined);
    if (!source) {
      sendJson(response, 400, { success: false, diagnostics: [{ severity: "error", message: "Missing source or modulePath." }] });
      return;
    }
    const currentFile = payload.currentFile ?? modulePath;
    const snapshot = session.load({
      source,
      options: {
        currentFile,
        moduleResolver: { resolvePath: resolveTatImport, readModule: readTatModule },
        injections: buildInjections(payload.injections),
        moduleCache: new Map(),
        importStack: [],
      },
    });
    sendJson(response, 200, { ...serializeRuntimeResult(snapshot.result, payload), session: { loaded: true, loadCount: snapshot.loadCount, dispatchCount: snapshot.dispatchCount } });
    return;
  }

  if (request.method === "POST" && url.pathname === "/session/dispatch") {
    const payload = await readJson(request);
    const session = getSession(payload.sessionId);
    const snapshot = session.dispatch({
      injections: buildInjections(payload.injections),
      options: { moduleCache: new Map(), importStack: [] },
    });
    sendJson(response, 200, { ...serializeRuntimeResult(snapshot.result, payload), session: { loaded: true, loadCount: snapshot.loadCount, dispatchCount: snapshot.dispatchCount } });
    return;
  }

  if (request.method === "GET" && url.pathname === "/session/result") {
    const sessionId = url.searchParams.get("sessionId") ?? undefined;
    const session = getSession(sessionId);
    sendJson(response, 200, serializeRuntimeResult(session.result(), {
      graph: url.searchParams.get("graph") ?? undefined,
      network: url.searchParams.get("network") ?? undefined,
      projection: url.searchParams.get("projection") ?? undefined,
    }));
    return;
  }

  if (request.method === "POST" && url.pathname === "/session/reset") {
    const payload = await readJson(request);
    resetSession(payload.sessionId);
    sendJson(response, 200, { success: true, status: "reset" });
    return;
  }

  sendJson(response, 404, { success: false, diagnostics: [{ severity: "error", message: `Unknown route: ${request.method} ${url.pathname}` }] });
}

export function startServer(port = Number(process.env.TAT_SESSION_PORT ?? 5179)): void {
  const server = createServer((request, response) => {
    handle(request, response).catch((error) => {
      sendJson(response, 500, { success: false, diagnostics: [{ severity: "error", message: error instanceof Error ? error.message : String(error) }] });
    });
  });
  server.listen(port, "127.0.0.1", () => {
    process.stderr.write(`TAT runtime session server listening on ${port}\n`);
  });
}
