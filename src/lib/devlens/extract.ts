// Browser-side symbol extraction (regex prototype stand-in for Tree-sitter).
// Emits the same language-agnostic symbol shape used by the Python analyzer.

export type SymbolType = "class" | "function" | "method" | "import" | "call";

export interface CodeSymbol {
  type: SymbolType;
  name: string;
  file: string;
  line_start: number;
  line_end: number;
  parameters: string[];
  parent: string | null;
  source: string | null;
  callee_name?: string | null;
}

export type Lang = "python" | "javascript" | "typescript";

export function detectLanguage(path: string): Lang | null {
  if (path.endsWith(".py")) return "python";
  if (/\.(ts|tsx)$/.test(path)) return "typescript";
  if (/\.(js|jsx|mjs|cjs)$/.test(path)) return "javascript";
  return null;
}

const CALL_KEYWORDS = new Set([
  "if",
  "for",
  "while",
  "switch",
  "catch",
  "return",
  "function",
  "print",
  "super",
  "typeof",
  "await",
  "import",
  "require",
  "new",
  "def",
  "class",
  "elif",
  "except",
  "with",
  "lambda",
  "and",
  "or",
  "not",
  "in",
  "is",
]);

function splitParams(raw: string): string[] {
  return raw
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (p.split(/[:=]/)[0] ?? p).trim());
}

function indentOf(line: string) {
  return line.match(/^\s*/)?.[0].length ?? 0;
}

function extractPython(file: string, lines: string[]): CodeSymbol[] {
  const out: CodeSymbol[] = [];
  const classStack: { name: string; indent: number }[] = [];

  lines.forEach((line, i) => {
    const ln = i + 1;
    const ind = indentOf(line);
    while (
      classStack.length &&
      ind <= classStack[classStack.length - 1]!.indent
    )
      classStack.pop();

    const cls = line.match(/^\s*class\s+([A-Za-z_]\w*)/);
    if (cls) {
      out.push({
        type: "class",
        name: cls[1]!,
        file,
        line_start: ln,
        line_end: ln,
        parameters: [],
        parent: null,
        source: null,
      });
      classStack.push({ name: cls[1]!, indent: ind });
      return;
    }

    const fn = line.match(
      /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/,
    );
    if (fn) {
      const parent = classStack.length
        ? classStack[classStack.length - 1]!.name
        : null;
      out.push({
        type: parent ? "method" : "function",
        name: fn[1]!,
        file,
        line_start: ln,
        line_end: ln,
        parameters: splitParams(fn[2]!),
        parent,
        source: null,
      });
      return;
    }

    const imp = line.match(
      /^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/,
    );
    if (imp) {
      const mod = (imp[1] ?? imp[2])!;
      out.push({
        type: "import",
        name: mod,
        file,
        line_start: ln,
        line_end: ln,
        parameters: [],
        parent: null,
        source: mod,
      });
      return;
    }
  });

  return out.concat(extractCalls(file, lines, out));
}

function extractJsTs(file: string, lines: string[]): CodeSymbol[] {
  const out: CodeSymbol[] = [];
  let currentClass: { name: string; indent: number } | null = null;

  lines.forEach((line, i) => {
    const ln = i + 1;
    const ind = indentOf(line);
    if (
      currentClass &&
      line.trim() &&
      ind <= currentClass.indent &&
      !/^\s*[})]/.test(line)
    )
      currentClass = null;

    const cls = line.match(
      /^\s*(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
    );
    if (cls) {
      out.push({
        type: "class",
        name: cls[1]!,
        file,
        line_start: ln,
        line_end: ln,
        parameters: [],
        parent: null,
        source: null,
      });
      currentClass = { name: cls[1]!, indent: ind };
      return;
    }

    const imp = line.match(
      /^\s*(?:import[^'"]*from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|(?:const|let|var)\s+.*require\(\s*['"]([^'"]+)['"])/,
    );
    if (imp) {
      const mod = ((imp[1] ?? imp[2])! ?? imp[3])!;
      out.push({
        type: "import",
        name: mod,
        file,
        line_start: ln,
        line_end: ln,
        parameters: [],
        parent: null,
        source: mod,
      });
      return;
    }

    const fnDecl = line.match(
      /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/,
    );
    if (fnDecl) {
      out.push({
        type: "function",
        name: fnDecl[1]!,
        file,
        line_start: ln,
        line_end: ln,
        parameters: splitParams(fnDecl[2]!),
        parent: null,
        source: null,
      });
      return;
    }

    const arrow = line.match(
      /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?\(([^)]*)\)\s*=>/,
    );
    if (arrow) {
      out.push({
        type: "function",
        name: arrow[1]!,
        file,
        line_start: ln,
        line_end: ln,
        parameters: splitParams(arrow[2]!),
        parent: null,
        source: null,
      });
      return;
    }

    if (currentClass) {
      const method = line.match(
        /^\s*(?:public|private|protected\s+)?(?:static\s+)?(?:async\s+)?([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?::[^{]+)?\{/,
      );
      if (method && !CALL_KEYWORDS.has(method[1]!)) {
        out.push({
          type: "method",
          name: method[1]!,
          file,
          line_start: ln,
          line_end: ln,
          parameters: splitParams(method[2]!),
          parent: currentClass.name,
          source: null,
        });
      }
    }
  });

  return out.concat(extractCalls(file, lines, out));
}

/** Name-based call extraction. Ambiguous by design: callees are matched later by
 *  bare name, so two symbols sharing a name collapse into the same graph target. */
function extractCalls(
  file: string,
  lines: string[],
  defs: CodeSymbol[],
): CodeSymbol[] {
  const defLines = defs
    .filter((s) => s.type === "function" || s.type === "method")
    .sort((a, b) => a.line_start - b.line_start);

  const enclosing = (ln: number) => {
    let name: string | null = null;
    for (const d of defLines) {
      if (d.line_start <= ln)
        name = d.parent ? `${d.parent}.${d.name}` : d.name;
      else break;
    }
    return name;
  };

  const calls: CodeSymbol[] = [];
  const seen = new Set<string>();
  lines.forEach((line, i) => {
    const stripped = line.replace(/(["'`]).*?\1/g, "");
    if (/^\s*(#|\/\/|\*)/.test(stripped)) return;
    const re = /(?:^|[^\w$.])([A-Za-z_$][\w$]*)\s*\(/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(stripped))) {
      const callee = m[1]!;
      if (CALL_KEYWORDS.has(callee)) continue;
      if (/^\s*(?:async\s+)?(?:def|function|class)\b/.test(stripped)) continue;
      const caller = enclosing(i + 1);
      if (!caller) continue;
      const key = `${caller}->${callee}`;
      if (seen.has(key)) continue;
      seen.add(key);
      calls.push({
        type: "call",
        name: `${caller} -> ${callee}`,
        file,
        line_start: i + 1,
        line_end: i + 1,
        parameters: [],
        parent: caller,
        source: null,
        callee_name: callee,
      });
    }
  });
  return calls;
}

export function extractSymbols(file: string, content: string): CodeSymbol[] {
  const lang = detectLanguage(file);
  if (!lang) return [];
  const lines = content.split("\n");
  return lang === "python"
    ? extractPython(file, lines)
    : extractJsTs(file, lines);
}
