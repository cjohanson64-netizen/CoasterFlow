import { describe, expect, it, vi } from "vitest";

import { runV3Source, type V3ModuleResolver } from "../src/runtime/index";

function resolverFor(modules: Record<string, string>, readSpy = vi.fn()): V3ModuleResolver {
  return {
    resolvePath(importPath: string, fromFile?: string): string {
      const base = fromFile?.replace(/\/[^/]*$/, "") || "";
      const resolved = importPath.startsWith("/")
        ? importPath
        : `${base}/${importPath}`.replace(/\/\.\//g, "/");
      const parts: string[] = [];
      for (const part of resolved.split("/")) {
        if (!part || part === ".") continue;
        if (part === "..") {
          parts.pop();
          continue;
        }
        parts.push(part);
      }
      return `/${parts.join("/")}`;
    },
    readModule(filePath: string): string {
      readSpy(filePath);
      const source = modules[filePath];
      if (!source) throw new Error(`Unknown module path "${filePath}".`);
      return source;
    },
  };
}

describe("runtime import/export materialization", () => {
  it("materializes imported boundaries, projections, patterns, graphs, and networks by domain", () => {
    const modules = {
      "/shared-boundary.boundary.tat": `
        MODULE ::: <boundary>
        boundaryGraphRoot := <node { id: boundaryGraphRoot }>
        boundaryGraph := @seed(graph) {
          node: [boundaryGraphRoot],
          root: boundaryGraphRoot
        }
        sharedBoundary :/ {
          networks: [],
          graphs: [boundaryGraph],
          listens: [],
          exposes: []
        }
        @export(boundary) {
          exports: [sharedBoundary]
        }
      `,
      "/shared-projection.projection.tat": `
        MODULE ::: <projection>
        sharedProjection := @project(graph) {
          format: summary
        }
        @export(projection) {
          exports: [sharedProjection]
        }
      `,
      "/shared-pattern.pattern.tat": `
        MODULE ::: <pattern>
        sharedPattern(subject) = {
          bind: {
            subjectRef := subject
          }
        }
        @export(pattern) {
          exports: [sharedPattern]
        }
      `,
      "/shared-graph.graph.tat": `
        MODULE ::: <graph>
        importedRoot := <node { id: importedRoot }>
        importedGraph := @seed(graph) {
          node: [importedRoot],
          root: importedRoot
        }
        @export(graph) {
          exports: [importedGraph]
        }
      `,
      "/shared-network.network.tat": `
        MODULE ::: <network>
        networkAnchor := <node { id: networkAnchor }>
        networkGraph := @seed(graph) {
          node: [networkAnchor],
          root: networkAnchor
        }
        importedNetwork := @seed(network) {
          graphs: [networkGraph],
          bridges: [],
          contexts: [],
          hooks: [],
          state: {},
          meta: {},
          anchor: networkGraph
        }
        @export(network) {
          exports: [importedNetwork]
        }
      `,
    };

    const result = runV3Source(`
      MODULE ::: <network>
      boundaryModule := @import(boundary) {
        from: "./shared-boundary.boundary.tat",
        imports: [sharedBoundary]
      }
      projectionModule := @import(projection) {
        from: "./shared-projection.projection.tat",
        imports: [sharedProjection]
      }
      patternModule := @import(pattern) {
        from: "./shared-pattern.pattern.tat",
        imports: [sharedPattern]
      }
      graphModule := @import(graph) {
        from: "./shared-graph.graph.tat",
        imports: [importedGraph]
      }
      networkModule := @import(network) {
        from: "./shared-network.network.tat",
        imports: [importedNetwork]
      }

      localRoot := <node { id: localRoot }>
      localGraph := @seed(graph) {
        node: [localRoot],
        root: localRoot
      }
      systemNetwork := @seed(network) {
        graphs: [localGraph, importedGraph],
        bridges: [sharedBoundary],
        contexts: [importedNetwork],
        hooks: [],
        state: {},
        meta: {},
        anchor: localGraph
      }
      patternInstance := sharedPattern(localRoot)
      view := localGraph <> sharedProjection(localGraph)
    `, {
      moduleResolver: resolverFor(modules),
      currentFile: "/main.network.tat",
      moduleCache: new Map(),
      importStack: [],
    });

    expect(result.status, JSON.stringify(result.diagnostics, null, 2)).toBe("success");
    expect(result.boundaries.sharedBoundary).toMatchObject({ type: "boundary" });
    expect(result.projections.sharedProjection).toMatchObject({ type: "constructor", constructorKind: "projection" });
    expect(result.patterns.sharedPattern).toMatchObject({ type: "patternConstructor" });
    expect(result.graphs.importedGraph).toMatchObject({ type: "graph" });
    expect(result.networks.importedNetwork).toMatchObject({ type: "network" });
    expect(result.bindings.patternInstance).toMatchObject({ type: "patternInstance" });
    expect(result.diagnostics.map((diagnostic) => diagnostic.message).join("\n")).not.toContain("references missing bridge");
  });

  it("requires imports to be exported under the requested domain", () => {
    const result = runV3Source(`
      MODULE ::: <network>
      wrongDomain := @import(network) {
        from: "./shared-graph.graph.tat",
        imports: [sharedGraph]
      }
    `, {
      moduleResolver: resolverFor({
        "/shared-graph.graph.tat": `
          MODULE ::: <graph>
          root := <node { id: root }>
          sharedGraph := @seed(graph) {
            node: [root],
            root: root
          }
          @export(graph) {
            exports: [sharedGraph]
          }
        `,
      }),
      currentFile: "/main.network.tat",
    });

    expect(result.status, JSON.stringify(result.diagnostics, null, 2)).toBe("error");
    expect(result.diagnostics.map((diagnostic) => diagnostic.message)).toContain(
      'Module "./shared-graph.graph.tat" does not export "sharedGraph" under domain "network".',
    );
  });

  it("reuses cached recursive imports", () => {
    const readSpy = vi.fn();
    const result = runV3Source(`
      MODULE ::: <network>
      first := @import(graph) {
        from: "./shared-graphs.graph.tat",
        imports: [sharedGraph]
      }
      second := @import(graph) {
        from: "./shared-graphs.graph.tat",
        imports: [otherGraph]
      }
    `, {
      moduleResolver: resolverFor({
        "/shared-graphs.graph.tat": `
          MODULE ::: <graph>
          sharedRoot := <node { id: sharedRoot }>
          otherRoot := <node { id: otherRoot }>
          sharedGraph := @seed(graph) {
            node: [sharedRoot],
            root: sharedRoot
          }
          otherGraph := @seed(graph) {
            node: [otherRoot],
            root: otherRoot
          }
          @export(graph) {
            exports: [sharedGraph, otherGraph]
          }
        `,
      }, readSpy),
      currentFile: "/main.network.tat",
      moduleCache: new Map(),
    });

    expect(result.status, JSON.stringify(result.diagnostics, null, 2)).toBe("success");
    expect(readSpy).toHaveBeenCalledTimes(1);
    expect(result.graphs.sharedGraph).toMatchObject({ type: "graph" });
    expect(result.graphs.otherGraph).toMatchObject({ type: "graph" });
  });
});
