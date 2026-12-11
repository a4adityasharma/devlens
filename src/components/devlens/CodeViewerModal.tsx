import { X, Copy, Check, FileCode, Hash, Layers } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { CodeSymbol } from "@/lib/devlens/extract";

interface Props {
  symbol: CodeSymbol | null;
  fileContent?: string;
  onClose: () => void;
}

export function CodeViewerModal({ symbol, fileContent, onClose }: Props) {
  const [copied, setCopied] = useState(false);

  if (!symbol) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(symbol.name);
    setCopied(true);
    toast.success(`Copied "${symbol.name}" to clipboard`);
    setTimeout(() => setCopied(false), 2000);
  };

  // Generate simulated code window around line_start if full content is passed
  const lines = fileContent ? fileContent.split("\n") : [];
  const startLine = Math.max(1, symbol.line_start - 4);
  const endLine = Math.min(lines.length, symbol.line_start + 12);
  const snippetLines = lines.slice(startLine - 1, endLine);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md animate-in fade-in duration-200 p-4">
      <div className="relative w-full max-w-2xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-3.5">
          <div className="flex items-center gap-2 overflow-hidden">
            <FileCode className="size-4 text-primary shrink-0" />
            <span className="font-mono text-xs text-muted-foreground truncate">
              {symbol.file}
            </span>
            <span className="font-mono text-xs font-semibold text-primary shrink-0">
              :{symbol.line_start}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1 rounded border border-border bg-background px-2.5 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
            >
              {copied ? (
                <Check className="size-3 text-emerald-400" />
              ) : (
                <Copy className="size-3" />
              )}
              {copied ? "Copied" : "Copy Symbol"}
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Symbol Details Bar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-border bg-background/60 px-5 py-2.5 font-mono text-xs">
          <span className="rounded bg-accent/15 px-2 py-0.5 text-accent font-semibold uppercase text-[10px]">
            {symbol.type}
          </span>
          <span className="font-bold text-foreground text-sm">
            {symbol.name}
          </span>
          {symbol.parameters.length > 0 && (
            <span className="text-muted-foreground">
              ({symbol.parameters.join(", ")})
            </span>
          )}
          {symbol.parent && (
            <span className="ml-auto text-muted-foreground flex items-center gap-1 text-[11px]">
              <Layers className="size-3 text-primary" /> in {symbol.parent}
            </span>
          )}
        </div>

        {/* Code Content Area */}
        <div className="flex-1 overflow-auto bg-background/90 p-4 font-mono text-xs leading-relaxed">
          {snippetLines.length > 0 ? (
            <div className="divide-y divide-border/20">
              {snippetLines.map((lineText, idx) => {
                const lineNumber = startLine + idx;
                const isTarget = lineNumber === symbol.line_start;
                return (
                  <div
                    key={lineNumber}
                    className={`flex items-start gap-4 px-2 py-1 rounded ${
                      isTarget
                        ? "bg-primary/15 font-semibold text-primary border-l-2 border-primary"
                        : "text-muted-foreground hover:bg-card/40"
                    }`}
                  >
                    <span className="w-8 text-right text-[11px] opacity-40 shrink-0 select-none">
                      {lineNumber}
                    </span>
                    <pre className="overflow-x-auto whitespace-pre text-foreground font-mono">
                      {lineText || " "}
                    </pre>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center font-mono text-xs text-muted-foreground">
              <p>Symbol Signature Definition:</p>
              <pre className="mt-3 rounded border border-border bg-card p-4 text-left text-primary">
                {symbol.type} {symbol.name}({symbol.parameters.join(", ")})
              </pre>
              <p className="mt-3 text-[11px] opacity-60">
                Defined at line {symbol.line_start} in {symbol.file}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
