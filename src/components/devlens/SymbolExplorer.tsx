import { useMemo, useState } from "react";
import type { CodeSymbol } from "@/lib/devlens/extract";
import {
  Search,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  FileCode,
  Copy,
  Check,
  Code2,
} from "lucide-react";
import { toast } from "sonner";

const TYPES: CodeSymbol["type"][] = [
  "class",
  "function",
  "method",
  "import",
  "call",
];

type SortField = "type" | "name" | "parent" | "file";
type SortOrder = "asc" | "desc";

interface Props {
  symbols: CodeSymbol[];
  onSelectSymbol?: (symbol: CodeSymbol) => void;
}

export function SymbolExplorer({ symbols, onSelectSymbol }: Props) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<CodeSymbol["type"] | "all">("all");

  // Sorting state
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");

  // Pagination state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Type count breakdown
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: symbols.length };
    TYPES.forEach((t) => (counts[t] = 0));
    symbols.forEach((s) => {
      if (counts[s.type] !== undefined) counts[s.type]++;
    });
    return counts;
  }, [symbols]);

  // Filtered & Sorted symbols list
  const processedSymbols = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const result = symbols
      .filter((s) => (type === "all" ? true : s.type === type))
      .filter(
        (s) =>
          !needle ||
          s.name.toLowerCase().includes(needle) ||
          s.file.toLowerCase().includes(needle) ||
          (s.parent && s.parent.toLowerCase().includes(needle)),
      );

    result.sort((a, b) => {
      let valA = "";
      let valB = "";
      if (sortField === "type") {
        valA = a.type;
        valB = b.type;
      } else if (sortField === "name") {
        valA = a.name;
        valB = b.name;
      } else if (sortField === "parent") {
        valA = a.parent || "";
        valB = b.parent || "";
      } else if (sortField === "file") {
        valA = `${a.file}:${a.line_start}`;
        valB = `${b.file}:${b.line_start}`;
      }
      return sortOrder === "asc"
        ? valA.localeCompare(valB)
        : valB.localeCompare(valA);
    });

    return result;
  }, [symbols, q, type, sortField, sortOrder]);

  const totalPages = Math.ceil(processedSymbols.length / pageSize) || 1;
  const paginatedSymbols = useMemo(() => {
    const start = (page - 1) * pageSize;
    return processedSymbols.slice(start, start + pageSize);
  }, [processedSymbols, page, pageSize]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const handleCopySymbol = (e: React.MouseEvent, name: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(name);
    setCopiedId(name);
    toast.success(`Copied "${name}"`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="panel p-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
          <Code2 className="size-4 text-primary" /> Symbol Explorer & Index
        </h3>
        <span className="font-mono text-xs text-muted-foreground">
          Showing {processedSymbols.length} of {symbols.length} total symbols
        </span>
      </div>

      {/* Filter Tabs with Count Badges */}
      <div className="mb-4 flex flex-wrap gap-2">
        {(["all", ...TYPES] as const).map((t) => (
          <button
            key={t}
            onClick={() => {
              setType(t);
              setPage(1);
            }}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs transition-all ${
              type === t
                ? "border-primary/60 bg-primary/10 text-primary font-semibold shadow-sm"
                : "border-border text-muted-foreground hover:border-border/80 hover:text-foreground"
            }`}
          >
            <span className="capitalize">{t}</span>
            <span className="rounded-full bg-muted/80 px-1.5 py-0.2 text-[10px] font-bold">
              {typeCounts[t] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {/* Search Input Bar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by symbol name, file path, or parent..."
            className="w-full rounded-md border border-input bg-background/60 pl-8 pr-3 py-1.5 font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
          />
        </div>

        {/* Page size select */}
        <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <span>Rows per page:</span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="rounded border border-input bg-background px-2 py-1 text-foreground outline-none"
          >
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="max-h-[460px] overflow-auto rounded-md border border-border">
        <table className="w-full font-mono text-xs">
          <thead className="sticky top-0 bg-secondary/90 text-muted-foreground backdrop-blur-md z-10">
            <tr>
              <th
                onClick={() => handleSort("type")}
                className="px-3 py-2.5 text-left font-semibold cursor-pointer hover:text-foreground select-none"
              >
                <div className="flex items-center gap-1">
                  Type <ArrowUpDown className="size-3" />
                </div>
              </th>
              <th
                onClick={() => handleSort("name")}
                className="px-3 py-2.5 text-left font-semibold cursor-pointer hover:text-foreground select-none"
              >
                <div className="flex items-center gap-1">
                  Symbol Name <ArrowUpDown className="size-3" />
                </div>
              </th>
              <th
                onClick={() => handleSort("parent")}
                className="px-3 py-2.5 text-left font-semibold cursor-pointer hover:text-foreground select-none"
              >
                <div className="flex items-center gap-1">
                  Parent Scope <ArrowUpDown className="size-3" />
                </div>
              </th>
              <th
                onClick={() => handleSort("file")}
                className="px-3 py-2.5 text-left font-semibold cursor-pointer hover:text-foreground select-none"
              >
                <div className="flex items-center gap-1">
                  File : Line <ArrowUpDown className="size-3" />
                </div>
              </th>
              <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedSymbols.map((s, i) => (
              <tr
                key={`${s.name}-${i}`}
                onClick={() => onSelectSymbol && onSelectSymbol(s)}
                className="border-t border-border/50 hover:bg-primary/5 transition-colors cursor-pointer group"
              >
                <td className="px-3 py-2">
                  <span className="rounded bg-accent/15 px-2 py-0.5 text-accent font-semibold uppercase text-[10px]">
                    {s.type}
                  </span>
                </td>
                <td className="px-3 py-2 text-foreground font-medium">
                  {s.name}
                  {s.parameters.length > 0 && (
                    <span className="text-muted-foreground font-normal ml-1">
                      ({s.parameters.join(", ")})
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-muted-foreground">
                  {s.parent ?? "—"}
                </td>
                <td className="px-3 py-2 text-muted-foreground flex items-center gap-1">
                  <FileCode className="size-3 text-primary shrink-0" />
                  {s.file}:{s.line_start}
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    onClick={(e) => handleCopySymbol(e, s.name)}
                    className="p-1 text-muted-foreground hover:text-foreground opacity-60 group-hover:opacity-100 transition-opacity"
                    title="Copy symbol name"
                  >
                    {copiedId === s.name ? (
                      <Check className="size-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </button>
                </td>
              </tr>
            ))}
            {paginatedSymbols.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-8 text-center text-muted-foreground"
                >
                  No matching symbols found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="mt-4 flex items-center justify-between font-mono text-xs">
        <span className="text-muted-foreground">
          Page {page} of {totalPages}
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="flex items-center gap-1 rounded border border-border bg-card px-2.5 py-1 text-muted-foreground hover:text-foreground disabled:opacity-40"
          >
            <ChevronLeft className="size-3.5" /> Prev
          </button>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="flex items-center gap-1 rounded border border-border bg-card px-2.5 py-1 text-muted-foreground hover:text-foreground disabled:opacity-40"
          >
            Next <ChevronRight className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
