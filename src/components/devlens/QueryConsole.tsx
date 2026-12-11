import { useState, useMemo } from "react";
import type { AnalysisResult } from "@/lib/devlens/graph";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  Terminal,
  Table as TableIcon,
  BarChart2,
  Copy,
  Check,
  Download,
  Search,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

interface Row {
  a: string;
  b: string;
}

interface QueryDef {
  id: string;
  category: "Structure" | "Dependencies" | "Calls" | "Metrics";
  cypher: string;
  cols: [string, string];
  run: (r: AnalysisResult) => Row[];
}

const QUERIES: QueryDef[] = [
  {
    id: "defines",
    category: "Structure",
    cypher:
      "MATCH (f:File)-[:DEFINES]->(fn:Function) RETURN f.path, fn.name LIMIT 20",
    cols: ["f.path", "fn.name"],
    run: (r: AnalysisResult): Row[] =>
      r.graph.edges
        .filter((e) => e.kind === "DEFINES" && e.target.startsWith("fn:"))
        .slice(0, 20)
        .map((e) => ({
          a: e.source.replace("file:", ""),
          b: r.graph.nodes.find((n) => n.id === e.target)?.label ?? "",
        })),
  },
  {
    id: "methods",
    category: "Structure",
    cypher:
      "MATCH (c:Class)-[:CONTAINS]->(m:Method) RETURN c.name, m.name LIMIT 20",
    cols: ["c.name", "m.name"],
    run: (r: AnalysisResult): Row[] =>
      r.graph.edges
        .filter((e) => e.kind === "CONTAINS" && e.target.startsWith("method:"))
        .slice(0, 20)
        .map((e) => ({
          a: r.graph.nodes.find((n) => n.id === e.source)?.label ?? "",
          b: r.graph.nodes.find((n) => n.id === e.target)?.label ?? "",
        })),
  },
  {
    id: "imports",
    category: "Dependencies",
    cypher:
      "MATCH (f:File)-[:IMPORTS]->(m:Module) RETURN m.name, count(f) ORDER BY count(f) DESC LIMIT 20",
    cols: ["m.name", "count(f)"],
    run: (r: AnalysisResult): Row[] => {
      const tally = new Map<string, number>();
      for (const e of r.graph.edges.filter((x) => x.kind === "IMPORTS")) {
        const label = r.graph.nodes.find((n) => n.id === e.target)?.label ?? "";
        tally.set(label, (tally.get(label) ?? 0) + 1);
      }
      return [...tally.entries()]
        .sort((x, y) => y[1] - x[1])
        .slice(0, 20)
        .map(([a, b]) => ({ a, b: String(b) }));
    },
  },
  {
    id: "calls",
    category: "Calls",
    cypher: "MATCH (a)-[:CALLS]->(b) RETURN a.name, b.name LIMIT 20",
    cols: ["caller", "callee"],
    run: (r: AnalysisResult): Row[] =>
      r.graph.edges
        .filter((e) => e.kind === "CALLS")
        .slice(0, 20)
        .map((e) => ({
          a: r.graph.nodes.find((n) => n.id === e.source)?.label ?? "",
          b: `${r.graph.nodes.find((n) => n.id === e.target)?.label ?? ""}${e.ambiguous ? "  ⚠ ambiguous" : ""}`,
        })),
  },
  {
    id: "hotspots",
    category: "Metrics",
    cypher:
      "MATCH (n) RETURN n.name, size((n)--()) AS degree ORDER BY degree DESC LIMIT 20",
    cols: ["n.name", "degree"],
    run: (r: AnalysisResult): Row[] =>
      [...r.graph.nodes]
        .filter((n) => n.kind !== "Repository")
        .sort((a, b) => b.degree - a.degree)
        .slice(0, 20)
        .map((n) => ({ a: `(${n.kind}) ${n.label}`, b: String(n.degree) })),
  },
];

export function QueryConsole({ result }: { result: AnalysisResult }) {
  const [active, setActive] = useState(QUERIES[0]!.id);
  const [viewMode, setViewMode] = useState<"table" | "chart">("table");
  const [filterText, setFilterText] = useState("");
  const [copied, setCopied] = useState(false);

  const query = QUERIES.find((q) => q.id === active)!;
  const rawRows = useMemo(() => query.run(result), [query, result]);

  const rows = useMemo(() => {
    if (!filterText.trim()) return rawRows;
    const q = filterText.toLowerCase();
    return rawRows.filter(
      (r) => r.a.toLowerCase().includes(q) || r.b.toLowerCase().includes(q),
    );
  }, [rawRows, filterText]);

  // Data formatted for Recharts bar chart visualization if column b is numeric
  const chartData = useMemo(() => {
    return rows.map((r) => ({
      name: r.a.length > 25 ? r.a.substring(0, 22) + "..." : r.a,
      fullName: r.a,
      value: isNaN(Number(r.b)) ? 1 : Number(r.b),
    }));
  }, [rows]);

  const handleCopyCypher = () => {
    navigator.clipboard.writeText(query.cypher);
    setCopied(true);
    toast.success("Cypher query copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportCSV = () => {
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [query.cols.join(","), ...rows.map((r) => `"${r.a}","${r.b}"`)].join(
        "\n",
      );
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `query-${active}-results.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success("Query results exported as CSV!");
  };

  return (
    <div className="panel p-5">
      {/* Console Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
          <Terminal className="size-4 text-accent" /> Knowledge Graph Query
          Studio
        </h3>

        <div className="flex items-center gap-2">
          {/* View Toggle */}
          <div className="flex items-center rounded-md border border-border bg-background p-0.5 font-mono text-xs">
            <button
              onClick={() => setViewMode("table")}
              className={`flex items-center gap-1 rounded px-2.5 py-1 transition-colors ${
                viewMode === "table"
                  ? "bg-accent/20 text-accent font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <TableIcon className="size-3.5" /> Table
            </button>
            <button
              onClick={() => setViewMode("chart")}
              className={`flex items-center gap-1 rounded px-2.5 py-1 transition-colors ${
                viewMode === "chart"
                  ? "bg-accent/20 text-accent font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <BarChart2 className="size-3.5" /> Visual Chart
            </button>
          </div>

          {/* Export CSV */}
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1 rounded-md border border-border bg-card/60 px-2.5 py-1 font-mono text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
          >
            <Download className="size-3.5 text-primary" /> CSV
          </button>
        </div>
      </div>

      {/* Preset Buttons */}
      <div className="mb-4 flex flex-wrap gap-2">
        {QUERIES.map((q) => (
          <button
            key={q.id}
            onClick={() => setActive(q.id)}
            className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs transition-all ${
              q.id === active
                ? "border-accent bg-accent/10 text-accent font-semibold shadow-sm"
                : "border-border text-muted-foreground hover:border-border/80 hover:text-foreground"
            }`}
          >
            <Zap className="size-3 text-accent" />
            {q.id}
          </button>
        ))}
      </div>

      {/* Cypher Code Box with Copy button */}
      <div className="relative mb-4 group">
        <pre className="overflow-x-auto rounded-md border border-border bg-background/80 p-3.5 font-mono text-xs text-primary leading-relaxed pr-24">
          {query.cypher}
        </pre>
        <button
          onClick={handleCopyCypher}
          className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded border border-border bg-card/90 px-2 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors opacity-90 group-hover:opacity-100"
        >
          {copied ? (
            <Check className="size-3 text-emerald-400" />
          ) : (
            <Copy className="size-3" />
          )}
          {copied ? "Copied" : "Copy Cypher"}
        </button>
      </div>

      {/* Filter Input */}
      <div className="mb-3 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter query output rows…"
            className="w-full rounded-md border border-input bg-background/60 pl-8 pr-3 py-1.5 font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-accent"
          />
        </div>
        <span className="font-mono text-xs text-muted-foreground">
          {rows.length} of {rawRows.length} rows
        </span>
      </div>

      {/* View Output: Table vs Chart */}
      {viewMode === "table" ? (
        <div className="max-h-80 overflow-auto rounded-md border border-border">
          <table className="w-full font-mono text-xs">
            <thead className="sticky top-0 bg-secondary/90 text-muted-foreground backdrop-blur-md">
              <tr>
                {query.cols.map((c) => (
                  <th key={c} className="px-3 py-2 text-left font-semibold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr
                  key={i}
                  className="border-t border-border/50 hover:bg-muted/30 transition-colors"
                >
                  <td className="px-3 py-2 text-foreground font-medium">
                    {r.a}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{r.b}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={2}
                    className="px-3 py-6 text-center text-muted-foreground"
                  >
                    No matching rows found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-72 w-full rounded-md border border-border bg-background/40 p-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 10, left: 10, bottom: 40 }}
            >
              <XAxis
                dataKey="name"
                stroke="var(--muted-foreground)"
                fontSize={10}
                fontFamily="var(--font-mono)"
                angle={-25}
                textAnchor="end"
              />
              <YAxis
                stroke="var(--muted-foreground)"
                fontSize={10}
                fontFamily="var(--font-mono)"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--card)",
                  borderColor: "var(--border)",
                  borderRadius: "var(--radius)",
                  fontFamily: "var(--font-mono)",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {chartData.map((_, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={index % 2 === 0 ? "var(--accent)" : "var(--primary)"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
