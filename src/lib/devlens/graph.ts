import type { CodeSymbol } from "./extract";
import { detectLanguage } from "./extract";
import type { FetchedFile, RepoMeta } from "./github";

export type NodeKind =
  "Repository" | "File" | "Class" | "Function" | "Method" | "Module";
export type EdgeKind = "CONTAINS" | "DEFINES" | "IMPORTS" | "CALLS";

export interface GraphNode {
  id: string;
  label: string;
  kind: NodeKind;
  file?: string;
  line?: number;
  degree: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  ambiguous?: boolean;
}

export interface KnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface AnalysisResult {
  meta: RepoMeta;
  files: FetchedFile[];
  symbols: CodeSymbol[];
  graph: KnowledgeGraph;
  stats: {
    filesAnalyzed: number;
    totalSourceFiles: number;
    totalTreeFiles: number;
    classes: number;
    functions: number;
    methods: number;
    imports: number;
    calls: number;
    unresolvedCalls: number;
    ambiguousCalls: number;
    languages: Record<string, number>;
    healthScore: number;
    loc: number;
  };
}

export function buildGraph(
  meta: RepoMeta,
  symbols: CodeSymbol[],
  files: FetchedFile[],
): {
  graph: KnowledgeGraph;
  unresolvedCalls: number;
  ambiguousCalls: number;
} {
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];

  const addNode = (n: Omit<GraphNode, "degree">) => {
    if (!nodes.has(n.id)) nodes.set(n.id, { ...n, degree: 0 });
    return nodes.get(n.id)!;
  };
  const addEdge = (
    source: string,
    target: string,
    kind: EdgeKind,
    ambiguous = false,
  ) => {
    const id = `${kind}:${source}->${target}`;
    if (edges.some((e) => e.id === id)) return;
    edges.push({ id, source, target, kind, ambiguous });
    const s = nodes.get(source);
    const t = nodes.get(target);
    if (s) s.degree += 1;
    if (t) t.degree += 1;
  };

  const repoId = `repo:${meta.owner}/${meta.name}`;
  addNode({
    id: repoId,
    label: `${meta.owner}/${meta.name}`,
    kind: "Repository",
  });

  for (const f of files) {
    const fileId = `file:${f.path}`;
    addNode({
      id: fileId,
      label: f.path.split("/").pop() ?? f.path,
      kind: "File",
      file: f.path,
    });
    addEdge(repoId, fileId, "CONTAINS");
  }

  // definitions
  const byName = new Map<string, string[]>();
  for (const s of symbols) {
    const fileId = `file:${s.file}`;
    if (s.type === "class") {
      const id = `class:${s.file}:${s.name}`;
      addNode({
        id,
        label: s.name,
        kind: "Class",
        file: s.file,
        line: s.line_start,
      });
      addEdge(fileId, id, "DEFINES");
    } else if (s.type === "function") {
      const id = `fn:${s.file}:${s.name}`;
      addNode({
        id,
        label: s.name,
        kind: "Function",
        file: s.file,
        line: s.line_start,
      });
      addEdge(fileId, id, "DEFINES");
    } else if (s.type === "method") {
      const id = `method:${s.file}:${s.parent}.${s.name}`;
      addNode({
        id,
        label: `${s.parent}.${s.name}`,
        kind: "Method",
        file: s.file,
        line: s.line_start,
      });
      const classId = `class:${s.file}:${s.parent}`;
      if (nodes.has(classId)) addEdge(classId, id, "CONTAINS");
      else addEdge(fileId, id, "DEFINES");
    } else if (s.type === "import") {
      const id = `module:${s.source}`;
      addNode({ id, label: s.source ?? s.name, kind: "Module" });
      addEdge(fileId, id, "IMPORTS");
    }
  }

  for (const [, node] of nodes) {
    if (
      node.kind === "Function" ||
      node.kind === "Method" ||
      node.kind === "Class"
    ) {
      const bare = node.label.includes(".")
        ? node.label.split(".").pop()!
        : node.label;
      const list = byName.get(bare) ?? [];
      list.push(node.id);
      byName.set(bare, list);
    }
  }

  // name-based CALLS resolution (ambiguous when a name has multiple definitions)
  let unresolved = 0;
  let ambiguous = 0;
  for (const s of symbols) {
    if (s.type !== "call" || !s.callee_name) continue;
    const callerBare = s.parent ?? "";
    const resolvedCaller = nodes.has(`method:${s.file}:${callerBare}`)
      ? `method:${s.file}:${callerBare}`
      : nodes.has(`fn:${s.file}:${callerBare}`)
        ? `fn:${s.file}:${callerBare}`
        : null;
    if (!resolvedCaller) continue;

    const targets = byName.get(s.callee_name) ?? [];
    if (targets.length === 0) {
      unresolved += 1;
      continue;
    }
    if (targets.length > 1) ambiguous += 1;
    for (const t of targets.slice(0, 3)) {
      if (t !== resolvedCaller)
        addEdge(resolvedCaller, t, "CALLS", targets.length > 1);
    }
  }

  return {
    graph: { nodes: [...nodes.values()], edges },
    unresolvedCalls: unresolved,
    ambiguousCalls: ambiguous,
  };
}

export function computeStats(
  files: FetchedFile[],
  symbols: CodeSymbol[],
  graph: KnowledgeGraph,
  unresolvedCalls: number,
  ambiguousCalls: number,
  totals: { totalSourceFiles: number; totalTreeFiles: number },
) {
  const count = (t: string) => symbols.filter((s) => s.type === t).length;
  const languages: Record<string, number> = {};
  for (const f of files) {
    const l = detectLanguage(f.path);
    if (l) languages[l] = (languages[l] ?? 0) + 1;
  }
  const loc = files.reduce((n, f) => n + f.content.split("\n").length, 0);

  const defs = graph.nodes.filter((n) =>
    ["Function", "Method", "Class"].includes(n.kind),
  );
  const connected = defs.filter((n) => n.degree > 1).length;
  const linkage = defs.length ? connected / defs.length : 0;
  const avgFileSize = files.length ? loc / files.length : 0;
  const sizePenalty = Math.min(1, Math.max(0, (avgFileSize - 200) / 600));
  const healthScore = Math.round(
    (0.6 * linkage + 0.4 * (1 - sizePenalty)) * 100,
  );

  return {
    filesAnalyzed: files.length,
    totalSourceFiles: totals.totalSourceFiles,
    totalTreeFiles: totals.totalTreeFiles,
    classes: count("class"),
    functions: count("function"),
    methods: count("method"),
    imports: count("import"),
    calls: count("call"),
    unresolvedCalls,
    ambiguousCalls,
    languages,
    healthScore,
    loc,
  };
}

/** Deterministic force-free radial layout, grouped by node kind. */
export function layoutGraph(
  graph: KnowledgeGraph,
  width: number,
  height: number,
) {
  const rings: NodeKind[][] = [
    ["Repository"],
    ["File"],
    ["Class", "Module"],
    ["Function", "Method"],
  ];
  const cx = width / 2;
  const cy = height / 2;
  const positions = new Map<string, { x: number; y: number }>();

  rings.forEach((kinds, ringIndex) => {
    const members = graph.nodes.filter((n) => kinds.includes(n.kind));
    const radius =
      (ringIndex / (rings.length - 1)) * (Math.min(width, height) / 2 - 40);
    members.forEach((n, i) => {
      const angle =
        (i / Math.max(1, members.length)) * Math.PI * 2 + ringIndex * 0.6;
      positions.set(n.id, {
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      });
    });
  });

  return positions;
}
