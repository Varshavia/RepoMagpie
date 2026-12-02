// The app's recently used projects, and opening one by its folder (decision 0070, docs/ui.md §7).
// The list is personal state, not notes: <personal journal>/.cache/recent-projects.json, in the
// caches' format (writeCache: a new file under a random name, renamed into place, never through a
// link), written only when the personal journal exists. Newest first, at most RECENT_LIMIT. Search,
// catalog, recall and the graph never read it. It is never committed: .cache/ stays out of git.
import { existsSync, statSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { folderInput, gitRoot, samePath, usable, type Place } from "./journals.ts";
import { readCache, writeCache } from "./note-cache.ts";
import { locateJournal } from "./save.ts";

export const RECENT_LIMIT = 10;
export const RECENT_FILE = "recent-projects.json";
const VERSION = 1;
const NO_FILES = {}; // the caches' signature: this list depends on no note file

// A repository's root as the list keeps it, with its name and host once the Project view has read
// them from git (null before).
export interface RecentProject {
  path: string;
  name: string | null;
  host: string | null;
}

export interface ProjectsJson {
  current: string | null; // the root of the repository the app reads now; null without one
  projects: (RecentProject & { found: boolean; current: boolean })[];
  error?: string;
}

const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length > 0 && value.length <= max;
const nullableText = (value: unknown, max: number) => value === null || text(value, max);

// The list as written; an entry of another shape, or a path that isn't absolute or is on another
// machine (looking there would send it the user's sign-in hash), is left out. Missing, unreadable,
// another version or a link: an empty list.
export function readRecent(journal: string, cwd: string, platform = process.platform): RecentProject[] {
  const data = readCache(journal, RECENT_FILE, VERSION, NO_FILES);
  if (!Array.isArray(data)) return [];
  const kept: RecentProject[] = [];
  for (const entry of data as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { path, name, host } = entry as Record<string, unknown>;
    if (!text(path, 4096) || !isAbsolute(path) || !usable(path, cwd, platform) || !nullableText(name, 300) || !nullableText(host, 300)) continue;
    if (kept.some((p) => samePath(p.path, path))) continue;
    kept.push({ path, name, host } as RecentProject);
    if (kept.length === RECENT_LIMIT) break;
  }
  return kept;
}

function writeRecent(journal: string, projects: RecentProject[]): void {
  if (!isFolder(journal)) return; // never creates the personal journal
  writeCache(journal, RECENT_FILE, VERSION, NO_FILES, projects.slice(0, RECENT_LIMIT));
}

// The repository at `path` was used now (the app started in it, or switched to it): first in the
// list. Its name and host stay what the list had, unless `repository` gives them. A folder on another
// machine is never recorded.
export function recordProject(journal: string, path: string, cwd: string, repository?: { name: string; host: string | null }, platform = process.platform): void {
  if (platform === "win32" && /^[\\/]{2}/.test(path)) return;
  const list = readRecent(journal, cwd, platform);
  const had = list.find((p) => samePath(p.path, path));
  const entry = { path, name: repository?.name ?? had?.name ?? null, host: repository ? repository.host : had?.host ?? null };
  writeRecent(journal, [entry, ...list.filter((p) => p !== had)]);
}

// The Project view read the repository's name and host from git: kept in its entry, where it stays.
// Written only when they changed.
export function nameProject(journal: string, path: string, cwd: string, repository: { name: string; host: string | null }): void {
  const list = readRecent(journal, cwd);
  const had = list.find((p) => samePath(p.path, path));
  if (!had || (had.name === repository.name && had.host === repository.host)) return;
  writeRecent(journal, list.map((p) => (p === had ? { ...p, name: repository.name, host: repository.host } : p)));
}

// "Forget": the entry leaves the list. The folder itself is never touched.
export function forgetProject(journal: string, path: string, cwd: string): void {
  const list = readRecent(journal, cwd);
  const kept = list.filter((p) => !samePath(p.path, path));
  if (kept.length !== list.length) writeRecent(journal, kept);
}

// The root of the repository the project journal belongs to (with --project, not the working
// folder's), or null: outside a git repository, or when no project journal can be used.
export function currentProject(place: Place): string | null {
  const journal = locateJournal("project", place);
  return journal.error ? null : gitRoot(dirname(journal.path), place.home);
}

// The list for the app: each entry with whether its folder is still a git repository, and which one
// is open now.
export function projectsDocument(place: Place): ProjectsJson {
  const current = currentProject(place);
  const journal = locateJournal("personal", place).path;
  const projects = readRecent(journal, place.cwd).map((p) => ({ ...p, found: isRepository(p.path), current: current !== null && samePath(p.path, current) }));
  return { current, projects };
}

// "Open a folder", or a row of the list: the repository root the app should read, or why not. The
// path is checked as an MCP call's project is (folderInput); a path inside a repository opens the
// repository's root. Surrounding spaces and the double quotes Windows' "Copy as path" adds are
// dropped. Nothing is written and nothing runs in the folder: only its .git and .magpie are looked at.
export function openProject(value: unknown, place: Place, platform = process.platform): { root: string } | { error: string; status: 400 | 422 } {
  const typed = typeof value === "string" ? value.trim().replace(/^"(.*)"$/s, "$1") : value;
  const folder = folderInput(typed, place.cwd, "That path", platform);
  if ("error" in folder) return { error: folder.error, status: folder.input ? 400 : 422 };
  const root = gitRoot(folder.folder, place.home);
  if (!root) return { error: "That folder isn't inside a git repository. Shared notes live in a repository's .magpie/ folder.", status: 422 };
  const journal = locateJournal("project", { ...place, cwd: root, projectFlag: undefined });
  if (journal.error) return { error: journal.error, status: 422 };
  return { root };
}

function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

// Still there, and still a repository (.git is a folder, or a file in a worktree).
function isRepository(path: string): boolean {
  return isFolder(path) && existsSync(join(path, ".git"));
}
