import { detectLanguage } from "./extract";

export interface RepoMeta {
  owner: string;
  name: string;
  branch: string;
  description: string | null;
  stars: number;
  primaryLanguage: string | null;
}

export interface FetchedFile {
  path: string;
  content: string;
  bytes: number;
}

export function parseRepoUrl(
  input: string,
): { owner: string; name: string } | null {
  const cleaned = input
    .trim()
    .replace(/\.git$/, "")
    .replace(/\/+$/, "");
  const m =
    cleaned.match(/github\.com[/:]([\w.-]+)\/([\w.-]+)/) ??
    cleaned.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (!m) return null;
  return { owner: m[1]!, name: m[2]! };
}

const API = "https://api.github.com";

async function gh<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!res.ok) {
    if (res.status === 403)
      throw new Error("GitHub rate limit reached. Try again in a few minutes.");
    if (res.status === 404) throw new Error("Repository not found or private.");
    throw new Error(`GitHub API error ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchRepoMeta(
  owner: string,
  name: string,
): Promise<RepoMeta> {
  const data = await gh<Record<string, unknown>>(`/repos/${owner}/${name}`);
  return {
    owner,
    name,
    branch: (data["default_branch"] as string) ?? "main",
    description: (data["description"] as string) ?? null,
    stars: (data["stargazers_count"] as number) ?? 0,
    primaryLanguage: (data["language"] as string) ?? null,
  };
}

interface TreeEntry {
  path: string;
  type: string;
  size?: number;
}

export async function fetchSourceFiles(
  meta: RepoMeta,
  maxFiles: number,
  onProgress: (done: number, total: number) => void,
): Promise<{
  files: FetchedFile[];
  totalSourceFiles: number;
  totalTreeFiles: number;
  truncated: boolean;
}> {
  const tree = await gh<{ tree: TreeEntry[]; truncated: boolean }>(
    `/repos/${meta.owner}/${meta.name}/git/trees/${meta.branch}?recursive=1`,
  );

  const blobs = tree.tree.filter((e) => e.type === "blob");
  const source = blobs
    .filter((e) => detectLanguage(e.path) !== null)
    .filter(
      (e) =>
        !/(^|\/)(node_modules|dist|build|vendor|\.venv|venv|__pycache__)\//.test(
          e.path,
        ),
    )
    .filter((e) => !/\.(min|test|spec)\.[jt]sx?$/.test(e.path))
    .filter((e) => (e.size ?? 0) < 120_000)
    .sort((a, b) => (b.size ?? 0) - (a.size ?? 0))
    .slice(0, maxFiles);

  const files: FetchedFile[] = [];
  let done = 0;
  const queue = [...source];

  async function worker() {
    while (queue.length) {
      const entry = queue.shift();
      if (!entry) return;
      try {
        const res = await fetch(
          `https://raw.githubusercontent.com/${meta.owner}/${meta.name}/${meta.branch}/${entry.path}`,
        );
        if (res.ok) {
          const content = await res.text();
          files.push({ path: entry.path, content, bytes: content.length });
        }
      } catch {
        /* skip unreadable file */
      }
      done += 1;
      onProgress(done, source.length);
    }
  }

  await Promise.all(Array.from({ length: 6 }, worker));
  files.sort((a, b) => a.path.localeCompare(b.path));

  return {
    files,
    totalSourceFiles: blobs.filter((e) => detectLanguage(e.path) !== null)
      .length,
    totalTreeFiles: blobs.length,
    truncated: tree.truncated,
  };
}
