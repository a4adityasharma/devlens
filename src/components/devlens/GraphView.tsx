import { useMemo, useState, useRef, useCallback } from "react";
import type { GraphNode, KnowledgeGraph, NodeKind } from "@/lib/devlens/graph";
import { layoutGraph } from "@/lib/devlens/graph";
import type { CodeSymbol } from "@/lib/devlens/extract";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Search,
  Download,
  FileCode,
  Layers,
  PhoneCall,
  Link as LinkIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";

const W = 900;
const H = 600;

const KIND_FILL: Record<NodeKind, string> = {
  Repository: "var(--node-repo)",
  File: "var(--node-file)",
  Class: "var(--node-class)",
  Method: "var(--node-class)",
  Function: "var(--node-function)",
  Module: "var(--node-module)",
};

const KIND_R: Record<NodeKind, number> = {
  Repository: 13,
  File: 7,
  Class: 6,
  Method: 4,
  Function: 4.5,
  Module: 4.5,
};

interface Props {
  graph: KnowledgeGraph;
  filter: Set<NodeKind>;
  onToggleKind: (k: NodeKind) => void;
  onInspectSymbol?: (symbolName: string, file?: string) => void;
}

export function GraphView({
  graph,
  filter,
  onToggleKind,
  onInspectSymbol,
}: Props) {
  const [hovered, setHovered] = useState<GraphNode | null>(null);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Canvas pan & zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });

  const svgRef = useRef<SVGSVGElement | null>(null);

  const view = useMemo(() => {
    const nodes = graph.nodes.filter((n) => filter.has(n.kind)).slice(0, 900);
    const ids = new Set(nodes.map((n) => n.id));
    const edges = graph.edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .slice(0, 2200);
    const pos = layoutGraph({ nodes, edges }, W, H);
    return { nodes, edges, pos };
  }, [graph, filter]);

  // Compute connected neighbors for selected / hovered node
  const activeNode = selected || hovered;
  const connectedInfo = useMemo(() => {
    if (!activeNode)
      return {
        neighborIds: new Set<string>(),
        connectedEdgeIds: new Set<string>(),
        callers: [],
        callees: [],
      };
    const neighborIds = new Set<string>([activeNode.id]);
    const connectedEdgeIds = new Set<string>();
    const callers: { node: GraphNode; edgeKind: string }[] = [];
    const callees: { node: GraphNode; edgeKind: string }[] = [];

    view.edges.forEach((e) => {
      if (e.source === activeNode.id) {
        neighborIds.add(e.target);
        connectedEdgeIds.add(e.id);
        const targetNode = view.nodes.find((n) => n.id === e.target);
        if (targetNode) callees.push({ node: targetNode, edgeKind: e.kind });
      } else if (e.target === activeNode.id) {
        neighborIds.add(e.source);
        connectedEdgeIds.add(e.id);
        const sourceNode = view.nodes.find((n) => n.id === e.source);
        if (sourceNode) callers.push({ node: sourceNode, edgeKind: e.kind });
      }
    });

    return { neighborIds, connectedEdgeIds, callers, callees };
  }, [activeNode, view]);

  // Search matching nodes
  const matchingNodeIds = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const q = searchQuery.toLowerCase();
    const matches = new Set<string>();
    view.nodes.forEach((n) => {
      if (
        n.label.toLowerCase().includes(q) ||
        (n.file && n.file.toLowerCase().includes(q))
      ) {
        matches.add(n.id);
      }
    });
    return matches;
  }, [searchQuery, view.nodes]);

  // Pan & Zoom controls
  const handleZoomIn = () => setZoom((z) => Math.min(2.5, z + 0.25));
  const handleZoomOut = () => setZoom((z) => Math.max(0.4, z - 0.25));
  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Left click drag
    setIsDragging(true);
    dragStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y,
    });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((z) => Math.min(3, Math.max(0.3, z * zoomFactor)));
  };

  const handleExportSVG = () => {
    if (!svgRef.current) return;
    const svgData = new XMLSerializer().serializeToString(svgRef.current);
    const svgBlob = new Blob([svgData], {
      type: "image/svg+xml;charset=utf-8",
    });
    const svgUrl = URL.createObjectURL(svgBlob);
    const downloadLink = document.createElement("a");
    downloadLink.href = svgUrl;
    downloadLink.download = "devlens-knowledge-graph.svg";
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    toast.success("Knowledge Graph exported as SVG!");
  };

  const kinds: NodeKind[] = [
    "Repository",
    "File",
    "Class",
    "Method",
    "Function",
    "Module",
  ];

  return (
    <div className="panel p-5 relative overflow-hidden">
      {/* Top Header & Filter Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-2 text-sm font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
            <Layers className="size-4 text-primary" /> Knowledge Graph Studio
          </h3>
          {kinds.map((k) => (
            <button
              key={k}
              onClick={() => onToggleKind(k)}
              className={`rounded-full border px-2.5 py-1 font-mono text-[11px] transition-all ${
                filter.has(k)
                  ? "border-primary/60 bg-primary/10 text-primary font-semibold shadow-sm"
                  : "border-border text-muted-foreground hover:border-border/80 hover:text-foreground"
              }`}
            >
              <span
                className="mr-1.5 inline-block size-2 rounded-full align-middle"
                style={{ backgroundColor: KIND_FILL[k] }}
              />
              {k}
            </button>
          ))}
        </div>

        {/* Live Search & Export */}
        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <Search className="absolute left-2.5 size-3.5 text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search graph nodes…"
              className="w-44 rounded-md border border-input bg-background/60 pl-8 pr-3 py-1 font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            )}
          </div>

          <button
            onClick={handleExportSVG}
            className="flex items-center gap-1 rounded-md border border-border bg-card/60 px-2.5 py-1 font-mono text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
            title="Export SVG Image"
          >
            <Download className="size-3.5 text-primary" />
            <span className="hidden sm:inline">SVG</span>
          </button>
        </div>
      </div>

      {/* Main Canvas + Side Inspector Layout */}
      <div className="relative grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Interactive SVG Canvas */}
        <div
          className={`relative overflow-hidden rounded-lg border border-border bg-background/80 ${
            selected ? "lg:col-span-8" : "lg:col-span-12"
          } transition-all duration-300`}
          style={{ cursor: isDragging ? "grabbing" : "grab" }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
        >
          {/* Zoom Overlay Floating Controls */}
          <div className="absolute top-3 right-3 z-10 flex flex-col gap-1 rounded-lg border border-border/80 bg-card/90 p-1 shadow-lg backdrop-blur-md">
            <button
              onClick={handleZoomIn}
              className="rounded p-1.5 text-muted-foreground hover:bg-primary/20 hover:text-primary transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="size-4" />
            </button>
            <button
              onClick={handleZoomOut}
              className="rounded p-1.5 text-muted-foreground hover:bg-primary/20 hover:text-primary transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="size-4" />
            </button>
            <button
              onClick={handleResetZoom}
              className="rounded p-1.5 text-muted-foreground hover:bg-primary/20 hover:text-primary transition-colors"
              title="Reset Zoom & Pan"
            >
              <RotateCcw className="size-4" />
            </button>
          </div>

          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className="h-[580px] w-full select-none"
          >
            <g
              transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}
              style={{ transformOrigin: "center" }}
            >
              {/* Edges rendering */}
              <g opacity={activeNode ? 0.2 : 0.45}>
                {view.edges.map((e) => {
                  const a = view.pos.get(e.source);
                  const b = view.pos.get(e.target);
                  if (!a || !b) return null;

                  const isConnected =
                    activeNode && connectedInfo.connectedEdgeIds.has(e.id);
                  const stroke =
                    e.kind === "CALLS"
                      ? "var(--node-function)"
                      : e.kind === "IMPORTS"
                        ? "var(--node-module)"
                        : "var(--border)";

                  return (
                    <line
                      key={e.id}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={isConnected ? "var(--primary)" : stroke}
                      strokeWidth={
                        isConnected ? 2 : e.kind === "CALLS" ? 0.9 : 0.5
                      }
                      strokeOpacity={isConnected ? 1 : activeNode ? 0.15 : 0.6}
                      strokeDasharray={e.ambiguous ? "3 3" : undefined}
                    />
                  );
                })}
              </g>

              {/* Connected Active Edges overlay */}
              {activeNode && (
                <g>
                  {view.edges.map((e) => {
                    if (!connectedInfo.connectedEdgeIds.has(e.id)) return null;
                    const a = view.pos.get(e.source);
                    const b = view.pos.get(e.target);
                    if (!a || !b) return null;
                    const strokeColor =
                      e.kind === "CALLS"
                        ? "#e879f9"
                        : e.kind === "IMPORTS"
                          ? "#38bdf8"
                          : "#fbbf24";
                    return (
                      <line
                        key={`active-${e.id}`}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={strokeColor}
                        strokeWidth={2.2}
                        strokeDasharray={e.ambiguous ? "4 4" : undefined}
                      />
                    );
                  })}
                </g>
              )}

              {/* Nodes rendering */}
              {view.nodes.map((n) => {
                const p = view.pos.get(n.id);
                if (!p) return null;

                const isSelected = selected?.id === n.id;
                const isHovered = hovered?.id === n.id;
                const isConnected =
                  activeNode && connectedInfo.neighborIds.has(n.id);
                const isMatch = matchingNodeIds
                  ? matchingNodeIds.has(n.id)
                  : true;

                const opacity = matchingNodeIds
                  ? isMatch
                    ? 1
                    : 0.15
                  : activeNode
                    ? isConnected
                      ? 1
                      : 0.2
                    : 0.9;

                const radius =
                  (KIND_R[n.kind] + Math.min(3, n.degree / 12)) *
                  (isSelected ? 1.4 : isHovered ? 1.25 : 1);

                return (
                  <g
                    key={n.id}
                    transform={`translate(${p.x}, ${p.y})`}
                    className="cursor-pointer transition-transform"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected(isSelected ? null : n);
                    }}
                    onMouseEnter={() => setHovered(n)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    {/* Glowing highlight ring */}
                    {(isSelected || isHovered || isMatch) && (
                      <circle
                        r={radius + 4}
                        fill="none"
                        stroke={
                          isSelected
                            ? "var(--primary)"
                            : isMatch
                              ? "var(--accent)"
                              : KIND_FILL[n.kind]
                        }
                        strokeWidth={1.5}
                        strokeOpacity={0.8}
                      />
                    )}

                    <circle
                      r={radius}
                      fill={KIND_FILL[n.kind]}
                      fillOpacity={opacity}
                      stroke="var(--background)"
                      strokeWidth={1}
                    />

                    {/* Node label preview on hover or search match */}
                    {(isHovered ||
                      isSelected ||
                      (matchingNodeIds && isMatch)) && (
                      <text
                        y={-radius - 5}
                        textAnchor="middle"
                        fill="var(--foreground)"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                        fontWeight="600"
                        className="pointer-events-none drop-shadow-md"
                      >
                        {n.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Bottom Info Status Bar */}
          <div className="pointer-events-none absolute bottom-3 left-3 rounded-md border border-border bg-card/90 px-3 py-2 font-mono text-xs shadow-md">
            {hovered ? (
              <div className="flex items-center gap-2">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: KIND_FILL[hovered.kind] }}
                />
                <span className="text-foreground font-semibold">
                  ({hovered.kind}) {hovered.label}
                </span>
                <span className="text-muted-foreground">
                  · degree {hovered.degree}
                </span>
              </div>
            ) : (
              <span className="text-muted-foreground">
                {view.nodes.length} nodes · {view.edges.length} edges — Click
                node to inspect details · Drag to pan · Scroll to zoom
              </span>
            )}
          </div>
        </div>

        {/* Side Node Inspector Panel */}
        {selected && (
          <div className="lg:col-span-4 rounded-lg border border-border bg-card/95 p-4 flex flex-col justify-between shadow-xl animate-in slide-in-from-right-4 duration-200">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: KIND_FILL[selected.kind] }}
                  />
                  <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-primary">
                    {selected.kind}
                  </span>
                </div>
                <button
                  onClick={() => setSelected(null)}
                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Title & Path */}
              <div className="mt-3 space-y-1">
                <h4 className="font-mono text-base font-bold text-foreground break-all">
                  {selected.label}
                </h4>
                {selected.file && (
                  <p className="font-mono text-xs text-muted-foreground flex items-center gap-1 break-all">
                    <FileCode className="size-3.5 text-primary shrink-0" />
                    {selected.file}
                    {selected.line ? `:${selected.line}` : ""}
                  </p>
                )}
                <div className="mt-2 font-mono text-xs text-accent">
                  Degree connections: {selected.degree}
                </div>
              </div>

              {/* Incoming Connections */}
              <div className="mt-4 space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1">
                  <PhoneCall className="size-3 text-pink-400" /> Callers /
                  Inbound ({connectedInfo.callers.length})
                </div>
                <div className="max-h-32 overflow-auto rounded border border-border/60 bg-background/50 p-2 space-y-1">
                  {connectedInfo.callers.length > 0 ? (
                    connectedInfo.callers.map(({ node, edgeKind }, i) => (
                      <div
                        key={i}
                        onClick={() => setSelected(node)}
                        className="flex items-center justify-between rounded px-2 py-1 font-mono text-xs hover:bg-primary/10 cursor-pointer text-foreground"
                      >
                        <span className="truncate">{node.label}</span>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          ({node.kind})
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="font-mono text-[11px] text-muted-foreground p-1">
                      No incoming callers
                    </div>
                  )}
                </div>
              </div>

              {/* Outgoing Connections */}
              <div className="mt-4 space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1">
                  <LinkIcon className="size-3 text-cyan-400" /> Outbound /
                  Dependencies ({connectedInfo.callees.length})
                </div>
                <div className="max-h-32 overflow-auto rounded border border-border/60 bg-background/50 p-2 space-y-1">
                  {connectedInfo.callees.length > 0 ? (
                    connectedInfo.callees.map(({ node }, i) => (
                      <div
                        key={i}
                        onClick={() => setSelected(node)}
                        className="flex items-center justify-between rounded px-2 py-1 font-mono text-xs hover:bg-primary/10 cursor-pointer text-foreground"
                      >
                        <span className="truncate">{node.label}</span>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          ({node.kind})
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="font-mono text-[11px] text-muted-foreground p-1">
                      No outbound dependencies
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Inspect Symbol Code Action */}
            {onInspectSymbol && selected.label && (
              <div className="mt-4 border-t border-border pt-3">
                <button
                  onClick={() => onInspectSymbol(selected.label, selected.file)}
                  className="w-full flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 font-mono text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
                >
                  <FileCode className="size-4" /> Inspect Symbol Code
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
