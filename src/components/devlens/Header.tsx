import { useState } from "react";
import {
  Sparkles,
  GitBranch,
  Keyboard,
  Download,
  Github,
  Check,
  ChevronDown,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import type { AnalysisResult } from "@/lib/devlens/graph";

interface Props {
  onOpenShortcuts: () => void;
  result: AnalysisResult | null;
  onSelectPreset: (preset: string) => void;
  presets: string[];
}

export function Header({
  onOpenShortcuts,
  result,
  onSelectPreset,
  presets,
}: Props) {
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const handleExportJSON = () => {
    if (!result) return;
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(JSON.stringify(result, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute(
      "download",
      `devlens-${result.meta.owner}-${result.meta.name}-analysis.json`,
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    toast.success("Analysis report exported as JSON!");
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        {/* Brand logo */}
        <div className="flex items-center gap-3">
          <div className="relative flex size-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary via-cyan-400 to-accent shadow-lg shadow-primary/20">
            <Sparkles className="size-5 text-primary-foreground" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold tracking-tight text-foreground">
                DevLens AI
              </span>
              <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                Studio 2.0
              </span>
            </div>
            <p className="hidden font-mono text-[10px] text-muted-foreground sm:block">
              Codebase Knowledge Graph Engine
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Quick Presets Dropdown */}
          <div className="relative">
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center gap-1.5 rounded-md border border-border bg-card/60 px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            >
              <GitBranch className="size-3.5 text-primary" />
              <span className="hidden sm:inline">Presets</span>
              <ChevronDown className="size-3 text-muted-foreground" />
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-lg border border-border bg-card p-1.5 shadow-2xl backdrop-blur-md z-50">
                <div className="px-2 py-1 font-mono text-[10px] uppercase text-muted-foreground">
                  Sample Repositories
                </div>
                {presets.map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      onSelectPreset(p);
                      setDropdownOpen(false);
                      toast.info(`Selected preset: ${p}`);
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2 py-1.5 font-mono text-xs text-foreground hover:bg-primary/10 hover:text-primary transition-colors text-left"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Export JSON button (enabled when result exists) */}
          {result && (
            <button
              onClick={handleExportJSON}
              className="flex items-center gap-1.5 rounded-md border border-border bg-card/60 px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:border-accent hover:text-accent"
              title="Export analysis data"
            >
              <Download className="size-3.5 text-accent" />
              <span className="hidden sm:inline">Export</span>
            </button>
          )}

          {/* Shortcuts button */}
          <button
            onClick={onOpenShortcuts}
            className="flex items-center gap-1.5 rounded-md border border-border bg-card/60 px-2.5 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="size-3.5 text-primary" />
            <kbd className="hidden font-mono text-[10px] font-semibold text-muted-foreground sm:inline">
              ?
            </kbd>
          </button>

          {/* GitHub link */}
          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-md border border-border bg-card/60 p-1.5 text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            title="GitHub"
          >
            <Github className="size-4" />
          </a>
        </div>
      </div>
    </header>
  );
}
