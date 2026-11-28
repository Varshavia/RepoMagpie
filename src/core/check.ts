// repomagpie check (spec §2, decision 0069): the packages a project's manifests add that the
// project journal says to avoid, for CI. Only the project journal: CI has no personal journal, and a
// personal note isn't a team rule. "Avoid" is the hook's: an exact match of an avoid note (decision
// 0024; recall.ts isAvoid). With a base, each manifest is read at that commit with `git show` (no
// checkout) and only packages new since then are checked. Reads files and git; no network, no
// writes. Never prints.
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { onPath } from "./agent-cli.ts";
import type { Platform } from "./agents.ts";
import type { Manifest, PackageType } from "./identity.ts";
import { findManifestFolder, findProjectJournal, gitRoot, homeJournal, type Place } from "./journals.ts";
import { manifestDependencies, MANIFEST_SIZE_LIMIT, readManifest, type Dependency } from "./manifests.ts";
import type { Outcome } from "./outcome.ts";
import { isAvoid, loadRecallEntries, recall, type RecallSource } from "./recall.ts";
import { CAPS, clean, forAgent } from "./text.ts";

// One package a manifest adds that the project journal says to avoid.
export interface CheckFinding {
  name: string; // as the manifest writes it
  type: PackageType;
  manifest: string; // its path from the repository's root, with forward slashes
  id: string;
  verdict: string | null; // the team's words; null when only Avoid when says to avoid it
  avoid_when: string[];
  path: string; // the note file
}

// The --json document of repomagpie check.
export interface CheckJson {
  project_journal: string | null;
  base: string | null; // --base as given; null: every dependency was checked
  manifests: string[]; // paths from the repository's root
  checked: number; // the dependencies looked up: those new since the base, or all of them
  findings: CheckFinding[];
  error?: string;
}

export interface CheckRun {
  outcome: Outcome; // ok: nothing avoided added; failed: at least one finding; usage: a usage or read error
  document: CheckJson;
}

// Runs git, sync: whether it exited 0, its output, and on a failure the first line git wrote.
export type GitRun = (args: string[]) => { ok: boolean; stdout: string; error: string };

const FINDING_CAPS = { name: CAPS.name, id: CAPS.id, verdict: CAPS.verdict, avoid_when: { each: CAPS.item, count: CAPS.items }, path: Infinity, manifest: Infinity };
const GIT_TIMEOUT = 10_000;

export function runCheck(place: Place, base?: string, git?: GitRun): CheckRun {
  const document: CheckJson = { project_journal: null, base: base ?? null, manifests: [], checked: 0, findings: [] };
  const fail = (error: string): CheckRun => ({ outcome: "usage", document: { ...document, error } });

  // The personal journal is never read: the home's own .magpie stands in for it, so nothing in the
  // config file or MAGPIE_HOME is looked at, and a .magpie at home is never the project journal.
  const journal = findProjectJournal({ cwd: place.cwd, home: place.home, personalJournal: homeJournal(place.home), flag: place.projectFlag });
  if (!journal || !isFolder(journal)) {
    return fail("No project journal here: repomagpie check reads only the project journal (.magpie/ in a git repository, or --project). Start one with repomagpie ui → Project, or repomagpie note <name> \"<Verdict>\" --to project.");
  }
  document.project_journal = journal;
  const root = gitRoot(dirname(journal), place.home) ?? dirname(journal);
  const found = findManifestFolder(place.projectFlag ? dirname(journal) : place.cwd);
  if (!found) return fail(`No package.json, pyproject.toml or Cargo.toml in ${place.projectFlag ? dirname(journal) : place.cwd} or above it, up to the repository's root.`);
  const fromRoot = (manifest: Manifest) => relative(root, join(found.folder, manifest)).split(sep).join("/");
  document.manifests = found.manifests.map(fromRoot);

  let commit: string | null = null;
  const run = base === undefined ? null : git ?? gitIn(root, place);
  if (base !== undefined) {
    if (!base || base.startsWith("-") || base.includes("\0")) return fail(`--base ${JSON.stringify(base)} isn't a git ref.`);
    if (!run) return fail("--base needs git, and git isn't on PATH.");
    const verified = run(["rev-parse", "--verify", "--quiet", `${base}^{commit}`]);
    if (!verified.ok) return fail(`--base ${base}: no such commit in this repository. In CI, check out enough history to have it (actions/checkout with fetch-depth: 0).`);
    commit = verified.stdout.trim();
  }

  const source: RecallSource = { scope: "project", path: journal, entries: loadRecallEntries(journal).entries };
  for (const manifest of found.manifests) {
    const path = fromRoot(manifest);
    const text = readManifest(join(found.folder, manifest));
    const now = text === null ? null : manifestDependencies(manifest, text);
    if (now === null) return fail(`Couldn't read ${path}${text === null ? "" : `: it isn't valid JSON`}.`);
    let added = now;
    if (commit !== null && run) {
      const before = atCommit(run, commit, path, manifest);
      if ("error" in before) return fail(`${path} at ${base}: ${before.error}`);
      added = now.filter((d) => !before.dependencies.some((b) => sameName(b, d)));
    }
    document.checked += added.length;
    for (const dependency of added) {
      const name = clean(dependency.name);
      const match = recall([source], name, [dependency.type]).find((m) => m.confidence === "exact" && isAvoid(m));
      if (!match) continue;
      document.findings.push(forAgent({ name, type: dependency.type, manifest: path, id: match.id, verdict: match.verdict, avoid_when: match.avoid_when, path: match.path }, FINDING_CAPS));
    }
  }
  return { outcome: document.findings.length ? "failed" : "ok", document };
}

// A manifest's dependencies at a commit: none when it didn't exist there (a new manifest adds all
// of its own).
function atCommit(run: GitRun, commit: string, path: string, manifest: Manifest): { dependencies: Dependency[] } | { error: string } {
  if (!run(["cat-file", "-e", `${commit}:${path}`]).ok) return { dependencies: [] };
  const shown = run(["show", `${commit}:${path}`]);
  if (!shown.ok) return { error: shown.error || "git show failed" };
  const dependencies = manifestDependencies(manifest, shown.stdout);
  return dependencies === null ? { error: "it isn't valid JSON" } : { dependencies };
}

// The same package as the registry names it: npm and PyPI names ignore case, and PyPI treats -, _
// and . alike (recall's exact match).
function sameName(a: Dependency, b: Dependency): boolean {
  const fold = (name: string) => (a.type === "cargo" ? name : a.type === "pypi" ? name.toLowerCase().replace(/[-_.]+/g, "-") : name.toLowerCase());
  return a.type === b.type && fold(a.name) === fold(b.name);
}

function isFolder(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

// git by the absolute path PATH gives (never a bare name: Windows looks in the current folder first),
// in the repository's root, never looking above it, with no prompt and no optional locks, as the
// Project view runs it (repository.ts).
function gitIn(root: string, place: Place): GitRun | null {
  const git = onPath("git", { home: place.home, env: place.env, platform: process.platform as Platform }).find((file) => !/\.(cmd|bat)$/i.test(file));
  if (!git) return null;
  const env = { ...(place.env as NodeJS.ProcessEnv), GIT_CEILING_DIRECTORIES: dirname(root), GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0" };
  return (args) => {
    const r = spawnSync(git, args, { cwd: root, env, encoding: "utf8", timeout: GIT_TIMEOUT, windowsHide: true, maxBuffer: MANIFEST_SIZE_LIMIT + 1 });
    const tooBig = (r.error as NodeJS.ErrnoException | undefined)?.code === "ENOBUFS";
    return { ok: !r.error && r.status === 0, stdout: r.stdout ?? "", error: tooBig ? `over ${MANIFEST_SIZE_LIMIT / 1024 / 1024} MB` : clean((r.stderr ?? "").trim().split("\n")[0] ?? "") };
  };
}
