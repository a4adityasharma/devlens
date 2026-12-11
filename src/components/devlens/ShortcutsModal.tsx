import { X, Command, Keyboard } from "lucide-react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ isOpen, onClose }: Props) {
  if (!isOpen) return null;

  const shortcuts = [
    { key: "Enter", description: "Trigger Repository Scan" },
    { key: "Esc", description: "Close modals & clear selections" },
    { key: "Click Node", description: "Select graph node & open inspector" },
    { key: "Drag Canvas", description: "Pan Knowledge Graph" },
    { key: "Scroll", description: "Zoom in/out of Knowledge Graph" },
    { key: "? or Cmd+K", description: "Toggle Shortcuts Helper" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2">
            <Keyboard className="size-5 text-primary" />
            <h3 className="text-lg font-semibold text-foreground">
              Keyboard Shortcuts
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {shortcuts.map((s, i) => (
            <div
              key={i}
              className="flex items-center justify-between text-xs font-mono"
            >
              <span className="text-muted-foreground">{s.description}</span>
              <kbd className="inline-flex items-center gap-1 rounded border border-border bg-muted/60 px-2 py-1 font-mono text-[11px] font-medium text-primary">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
