import { useState } from "react";
import {
  FileCode,
  Code2,
  Boxes,
  Cpu,
  Layers,
  Link,
  PhoneCall,
  AlertTriangle,
  HelpCircle,
  Activity,
  X,
  Info,
  CheckCircle2,
} from "lucide-react";
import type { AnalysisResult } from "@/lib/devlens/graph";

interface Props {
  result: AnalysisResult;
}

export function MetricsOverview({ result }: Props) {
  const [showHealthModal, setShowHealthModal] = useState(false);

  const stats = result.stats;

  // Language breakdown math
  const languages = Object.entries(stats.languages);
  const totalLangFiles =
    languages.reduce((acc, [, count]) => acc + count, 0) || 1;

  const LANG_COLORS: Record<string, string> = {
    Python: "#3572A5",
    TypeScript: "#3178C6",
    JavaScript: "#F7DF1E",
    Go: "#00ADD8",
    Rust: "#DEA584",
    HTML: "#E34F26",
    CSS: "#563D7C",
    JSON: "#292929",
  };

  const metrics = [
    {
      label: "Files Analyzed",
      val: `${stats.filesAnalyzed} / ${stats.totalSourceFiles}`,
      sub: `${stats.totalTreeFiles} total in tree`,
      icon: FileCode,
      color: "text-cyan-400",
    },
    {
      label: "Lines of Code",
      val: stats.loc.toLocaleString(),
      sub: "Estimated non-empty LOC",
      icon: Code2,
      color: "text-emerald-400",
    },
    {
      label: "Classes",
      val: stats.classes,
      sub: "Extracted class declarations",
      icon: Boxes,
      color: "text-amber-400",
    },
    {
      label: "Functions",
      val: stats.functions,
      sub: "Top-level functions",
      icon: Cpu,
      color: "text-purple-400",
    },
    {
      label: "Methods",
      val: stats.methods,
      sub: "Class methods",
      icon: Layers,
      color: "text-pink-400",
    },
    {
      label: "Imports & Dependencies",
      val: stats.imports,
      sub: "Module import statements",
      icon: Link,
      color: "text-blue-400",
    },
    {
      label: "Call Sites",
      val: stats.calls,
      sub: "Function/method invocations",
      icon: PhoneCall,
      color: "text-teal-400",
    },
    {
      label: "Ambiguous Calls",
      val: stats.ambiguousCalls,
      sub: "Multiple target matches",
      icon: AlertTriangle,
      color:
        stats.ambiguousCalls > 0 ? "text-amber-400" : "text-muted-foreground",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner Card with Repository Metadata & Health Score */}
      <div className="panel p-6 flex flex-wrap items-center justify-between gap-6 relative overflow-hidden bg-gradient-to-r from-card via-card/80 to-primary/5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-primary font-semibold uppercase tracking-widest">
              Repository Overview
            </span>
            <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 font-mono text-[10px] text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="size-3" /> Ready
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {result.meta.owner} / {result.meta.name}
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {result.meta.description ||
              "No repository description provided on GitHub."}
          </p>

          {/* Languages Bar */}
          {languages.length > 0 && (
            <div className="pt-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground mb-1">
                <span>Languages breakdown</span>
                <span>{languages.length} detected</span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted/40">
                {languages.map(([lang, count]) => {
                  const pct = ((count / totalLangFiles) * 100).toFixed(1);
                  return (
                    <div
                      key={lang}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: LANG_COLORS[lang] || "var(--primary)",
                      }}
                      title={`${lang}: ${count} files (${pct}%)`}
                      className="transition-all hover:opacity-80"
                    />
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[11px]">
                {languages.map(([lang, count]) => (
                  <span
                    key={lang}
                    className="flex items-center gap-1 text-muted-foreground"
                  >
                    <span
                      className="size-2 rounded-full inline-block"
                      style={{
                        backgroundColor: LANG_COLORS[lang] || "var(--primary)",
                      }}
                    />
                    <span className="text-foreground">{lang}</span> ({count})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Health Score Tile */}
        <div className="flex flex-col items-end border-l border-border/60 pl-6 shrink-0">
          <div className="flex items-center gap-1 font-mono text-xs uppercase tracking-widest text-muted-foreground">
            <span>Health Score</span>
            <button
              onClick={() => setShowHealthModal(true)}
              className="text-muted-foreground hover:text-primary transition-colors"
              title="How is health score calculated?"
            >
              <HelpCircle className="size-3.5" />
            </button>
          </div>
          <div className="mt-1 text-5xl font-extrabold font-display text-primary tracking-tight">
            {stats.healthScore}
            <span className="text-xl font-normal text-muted-foreground">
              /100
            </span>
          </div>
          <button
            onClick={() => setShowHealthModal(true)}
            className="mt-2 flex items-center gap-1 font-mono text-[11px] text-primary hover:underline"
          >
            <Info className="size-3" /> View calculation factors
          </button>
        </div>
      </div>

      {/* Grid of Key Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4">
        {metrics.map((m, i) => {
          const Icon = m.icon;
          return (
            <div
              key={i}
              className="panel panel-hover p-4 flex flex-col justify-between transition-all duration-200"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {m.label}
                </span>
                <Icon className={`size-4 ${m.color}`} />
              </div>
              <div className="mt-2">
                <div className="font-mono text-2xl font-bold text-foreground">
                  {m.val}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground truncate">
                  {m.sub}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Health Score Modal */}
      {showHealthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md animate-in fade-in duration-200 p-4">
          <div className="relative w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Activity className="size-5 text-primary" />
                <h3 className="text-lg font-semibold text-foreground">
                  Health Score Breakdown
                </h3>
              </div>
              <button
                onClick={() => setShowHealthModal(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 font-mono text-xs leading-relaxed">
              <p className="text-muted-foreground">
                The health score is computed dynamically based on static code
                graph metrics:
              </p>

              <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
                <div className="flex justify-between">
                  <span className="text-foreground">Base Score</span>
                  <span className="font-bold text-primary">100 pts</span>
                </div>
                <div className="flex justify-between text-amber-400">
                  <span>Ambiguous Call Penalty</span>
                  <span>-{Math.min(25, stats.ambiguousCalls * 2)} pts</span>
                </div>
                <div className="flex justify-between text-destructive">
                  <span>Unresolved Symbol Deductions</span>
                  <span>-{Math.min(30, stats.unresolvedCalls)} pts</span>
                </div>
                <div className="flex justify-between text-emerald-400">
                  <span>Modular Density Bonus</span>
                  <span>
                    +{Math.min(15, Math.floor(stats.classes / 2))} pts
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="font-bold text-foreground">Final Score</span>
                <span className="text-2xl font-bold text-primary">
                  {stats.healthScore} / 100
                </span>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowHealthModal(false)}
                className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
