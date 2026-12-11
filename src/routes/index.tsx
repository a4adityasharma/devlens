import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { extractSymbols, type CodeSymbol } from "@/lib/devlens/extract";
import {
  fetchRepoMeta,
  fetchSourceFiles,
  parseRepoUrl,
} from "@/lib/devlens/github";
import {
  buildGraph,
  computeStats,
  type AnalysisResult,
  type NodeKind,
} from "@/lib/devlens/graph";
import { Header } from "@/components/devlens/Header";
import { ShortcutsModal } from "@/components/devlens/ShortcutsModal";
import { CodeViewerModal } from "@/components/devlens/CodeViewerModal";
import { MetricsOverview } from "@/components/devlens/MetricsOverview";
import { GraphView } from "@/components/devlens/GraphView";
import { QueryConsole } from "@/components/devlens/QueryConsole";
import { SymbolExplorer } from "@/components/devlens/SymbolExplorer";
import {
  Search,
  Sparkles,
  Sliders,
  CheckCircle2,
  Loader2,
  AlertCircle,
  X,
  ArrowRight,
  GitBranch,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DevLens AI — Codebase Knowledge Graph Studio" },
      {
        name: "description",
        content:
          "Scan any public GitHub repo in your browser: symbol extraction, CALLS/IMPORTS/DEFINES knowledge graph, and Cypher query studio.",
      },
      {
        property: "og:title",
        content: "DevLens AI — Codebase Knowledge Graph Studio",
      },
      {
        property: "og:description",
        content:
          "Scan a public GitHub repo in your browser: symbol extraction, CALLS/IMPORTS/DEFINES graph, and a query console.",
      },
    ],
  }),
  component: Index,
});

const PRESETS = [
  "pallets/flask",
  "psf/requests",
  "tiangolo/fastapi",
  "expressjs/express",
];
const ALL_KINDS: NodeKind[] = [
  "Repository",
  "File",
  "Class",
  "Method",
  "Function",
  "Module",
];

type Phase =
  "idle" | "meta" | "fetching" | "parsing" | "graph" | "done" | "error";

function Index() {
  const [url, setUrl] = useState("pallets/flask");
  const [maxFiles, setMaxFiles] = useState(40);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [filter, setFilter] = useState<Set<NodeKind>>(new Set(ALL_KINDS));

  // Modals state
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [selectedSymbolForCode, setSelectedSymbolForCode] =
    useState<CodeSymbol | null>(null);

  // Global keydown handler for shortcut modal ? or Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === "?" &&
          !["INPUT", "TEXTAREA"].includes((e.target as HTMLElement).tagName)) ||
        (e.key === "k" && (e.metaKey || e.ctrlKey))
      ) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setIsShortcutsOpen(false);
        setSelectedSymbolForCode(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const toggleKind = (k: NodeKind) => {
    setFilter((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  async function analyze() {
    const parsed = parseRepoUrl(url);
    if (!parsed) {
      const errMessage =
        "Please enter a valid GitHub URL or owner/repo string (e.g. pallets/flask)";
      setError(errMessage);
      setPhase("error");
      toast.error(errMessage);
      return;
    }
    setError(null);
    setResult(null);
    toast.loading("Resolving repository metadata...", { id: "analysis-toast" });

    try {
      setPhase("meta");
      const meta = await fetchRepoMeta(parsed.owner, parsed.name);

      setPhase("fetching");
      toast.loading(`Fetching top ${maxFiles} source files from GitHub...`, {
        id: "analysis-toast",
      });
      setProgress({ done: 0, total: 0 });

      const { files, totalSourceFiles, totalTreeFiles } =
        await fetchSourceFiles(meta, maxFiles, (done, total) =>
          setProgress({ done, total }),
        );

      setPhase("parsing");
      toast.loading(
        "Extracting symbols (classes, functions, methods, imports)...",
        { id: "analysis-toast" },
      );
      await new Promise((r) => setTimeout(r, 40));

      const symbols: CodeSymbol[] = [];
      for (const f of files) symbols.push(...extractSymbols(f.path, f.content));

      setPhase("graph");
      toast.loading("Assembling Knowledge Graph & computing metrics...", {
        id: "analysis-toast",
      });
      const { graph, unresolvedCalls, ambiguousCalls } = buildGraph(
        meta,
        symbols,
        files,
      );
      const stats = computeStats(
        files,
        symbols,
        graph,
        unresolvedCalls,
        ambiguousCalls,
        {
          totalSourceFiles,
          totalTreeFiles,
        },
      );

      setResult({ meta, files, symbols, graph, stats });
      setPhase("done");
      toast.success(`Analysis complete for ${meta.owner}/${meta.name}!`, {
        id: "analysis-toast",
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Analysis failed";
      setError(msg);
      setPhase("error");
      toast.error(msg, { id: "analysis-toast" });
    }
  }

  const handleInspectSymbolByName = (symbolName: string, filePath?: string) => {
    if (!result) return;
    const match =
      result.symbols.find(
        (s) => s.name === symbolName && (!filePath || s.file === filePath),
      ) || result.symbols.find((s) => s.name === symbolName);

    if (match) {
      setSelectedSymbolForCode(match);
    } else {
      toast.info(`Symbol "${symbolName}" signature match previewed`);
    }
  };

  const busy =
    phase === "meta" ||
    phase === "fetching" ||
    phase === "parsing" ||
    phase === "graph";

  // Calculate scan progress percentage
  const progressPct =
    phase === "meta"
      ? 15
      : phase === "fetching"
        ? Math.min(
            75,
            Math.max(
              20,
              Math.floor((progress.done / (progress.total || maxFiles)) * 75),
            ),
          )
        : phase === "parsing"
          ? 85
          : phase === "graph"
            ? 95
            : phase === "done"
              ? 100
              : 0;

  // Selected file content for CodeViewerModal
  const selectedFileContent =
    selectedSymbolForCode && result
      ? result.files.find((f) => f.path === selectedSymbolForCode.file)?.content
      : undefined;

  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col selection:bg-primary selection:text-primary-foreground">
      {/* Sticky Top Header */}
      <Header
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        result={result}
        onSelectPreset={(p) => setUrl(p)}
        presets={PRESETS}
      />

      {/* Hero Section */}
      <section className="hero-surface border-b border-border/80 relative">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 font-mono text-xs font-semibold text-primary">
              <Sparkles className="size-3.5" />
              <span>Clone-Free In-Browser Graph Engine</span>
            </div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl">
              Turn any public GitHub repository into a{" "}
              <span className="bg-gradient-to-r from-primary via-cyan-400 to-accent bg-clip-text text-transparent">
                Knowledge Graph
              </span>
            </h1>
            <p className="text-base text-muted-foreground sm:text-lg leading-relaxed">
              DevLens AI scans public source trees, extracts classes, functions,
              methods, imports, and call sites, then constructs a queryable
              graph studio in your browser — zero clones, zero Neo4j, zero
              setup.
            </p>
          </div>

          {/* Interactive Search Panel */}
          <div className="mt-8 panel p-5 max-w-4xl shadow-2xl relative">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !busy && analyze()}
                  placeholder="owner/repository or https://github.com/owner/repo"
                  className="w-full rounded-lg border border-input bg-background/80 px-4 py-3 font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary transition-all pr-9"
                />
                {url && (
                  <button
                    onClick={() => setUrl("")}
                    className="absolute right-3 top-3.5 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>

              <button
                onClick={analyze}
                disabled={busy}
                className="flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-primary to-cyan-500 px-7 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:opacity-95 disabled:opacity-50 shrink-0"
              >
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Analyzing…</span>
                  </>
                ) : (
                  <>
                    <span>Analyze Repository</span>
                    <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </div>

            {/* Sub-bar: Presets & File Budget */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3 font-mono text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground flex items-center gap-1">
                  <GitBranch className="size-3.5 text-primary" /> Popular
                  presets:
                </span>
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    onClick={() => setUrl(p)}
                    className="rounded-full border border-border/80 bg-card/60 px-3 py-1 font-mono text-[11px] text-muted-foreground transition-all hover:border-primary/60 hover:text-primary hover:bg-primary/10"
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2.5 text-muted-foreground">
                <Sliders className="size-3.5 text-accent" />
                <span>File Budget:</span>
                <input
                  type="range"
                  min={10}
                  max={120}
                  step={10}
                  value={maxFiles}
                  onChange={(e) => setMaxFiles(Number(e.target.value))}
                  className="accent-[var(--primary)] cursor-pointer"
                />
                <span className="font-bold text-primary">{maxFiles} files</span>
              </div>
            </div>

            {/* Stepper Progress Bar during busy phase */}
            {busy && (
              <div className="mt-5 rounded-lg border border-border bg-background/90 p-4 space-y-3 animate-in fade-in duration-200">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-primary font-semibold flex items-center gap-2">
                    <Loader2 className="size-3.5 animate-spin" />
                    {phase === "meta" && "Resolving GitHub metadata..."}
                    {phase === "fetching" &&
                      `Fetching source files (${progress.done} / ${progress.total || maxFiles})...`}
                    {phase === "parsing" &&
                      "Extracting symbol definitions & calls..."}
                    {phase === "graph" &&
                      "Building knowledge graph nodes & edges..."}
                  </span>
                  <span className="text-muted-foreground font-bold">
                    {progressPct}%
                  </span>
                </div>

                {/* Animated Progress Bar */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-gradient-to-r from-primary to-accent transition-all duration-300 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>✕ {error}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Results Workspace */}
      {result && (
        <section className="mx-auto w-full max-w-7xl space-y-8 px-4 py-10 sm:px-6">
          {/* Metrics Overview Dashboard */}
          <MetricsOverview result={result} />

          {/* Knowledge Graph View Studio */}
          <GraphView
            graph={result.graph}
            filter={filter}
            onToggleKind={toggleKind}
            onInspectSymbol={handleInspectSymbolByName}
          />

          {/* Graph Query Console */}
          <QueryConsole result={result} />

          {/* Symbol Explorer Table */}
          <SymbolExplorer
            symbols={result.symbols}
            onSelectSymbol={(s) => setSelectedSymbolForCode(s)}
          />

          {/* Prototype Footer note */}
          <div className="rounded-lg border border-border bg-card/40 p-4 font-mono text-xs text-muted-foreground leading-relaxed">
            <p>
              <strong className="text-foreground">
                DevLens AI Studio Notes:
              </strong>{" "}
              Symbol extraction is performed in-browser via regex extractors,
              CALLS edges are mapped via symbol signature matching, and file
              scans adhere to the configured budget limit.
            </p>
          </div>
        </section>
      )}

      {/* Modals */}
      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />
      <CodeViewerModal
        symbol={selectedSymbolForCode}
        fileContent={selectedFileContent}
        onClose={() => setSelectedSymbolForCode(null)}
      />
    </main>
  );
}
