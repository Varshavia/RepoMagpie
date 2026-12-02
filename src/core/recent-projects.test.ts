import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { removeFolder } from "./copy-folder.ts";
import { scratchBase } from "./fixtures/scratch.ts";
import type { Place } from "./journals.ts";
import { currentProject, forgetProject, nameProject, openProject, projectsDocument, readRecent, RECENT_FILE, RECENT_LIMIT, recordProject } from "./recent-projects.ts";

// <base> is the home directory (its .git is a fence, and gitRoot never takes home itself). The
// personal journal is <base>/journal; repositories are <base>/code/<name> with a .git folder.
function fixture() {
  const home = scratchBase("recent");
  const journal = join(home, "journal");
  mkdirSync(join(journal, "notes"), { recursive: true });
  const repo = (name: string) => {
    const path = join(home, "code", name);
    mkdirSync(join(path, ".git"), { recursive: true });
    return path;
  };
  const place = (cwd = home): Place => ({ home, env: { MAGPIE_HOME: journal }, cwd });
  return { home, journal, repo, place, file: join(journal, ".cache", RECENT_FILE) };
}

test("recordProject: newest first, once each, at most 10; the oldest go", () => {
  const { journal, repo, home } = fixture();
  const repos = Array.from({ length: RECENT_LIMIT + 2 }, (_, i) => repo(`r${i}`));
  for (const path of repos) recordProject(journal, path, home);
  recordProject(journal, repos[5], home); // used again: first, not twice
  const list = readRecent(journal, home).map((p) => p.path);
  assert.equal(list.length, RECENT_LIMIT);
  assert.equal(list[0], repos[5]);
  assert.deepEqual(list.slice(1), [11, 10, 9, 8, 7, 6, 4, 3, 2].map((i) => repos[i]));
});

test("nameProject: keeps the name and host the Project view read, in place; recordProject keeps them", () => {
  const { journal, repo, home } = fixture();
  const [a, b] = [repo("a"), repo("b")];
  recordProject(journal, a, home);
  recordProject(journal, b, home);
  nameProject(journal, a, home, { name: "acme/a", host: "github.com" });
  nameProject(journal, join(home, "code", "unknown"), home, { name: "x/y", host: null }); // not listed: nothing added
  assert.deepEqual(readRecent(journal, home), [{ path: b, name: null, host: null }, { path: a, name: "acme/a", host: "github.com" }]);
  recordProject(journal, a, home);
  assert.deepEqual(readRecent(journal, home)[0], { path: a, name: "acme/a", host: "github.com" });
});

test("projectsDocument: a folder that's gone, or no longer a repository, stays listed as not found; the current one is marked", () => {
  const { journal, repo, home, place } = fixture();
  const [gone, plain, open] = [repo("gone"), repo("plain"), repo("open")];
  for (const path of [gone, plain, open]) recordProject(journal, path, home);
  removeFolder(gone);
  removeFolder(join(plain, ".git"));
  const doc = projectsDocument(place(join(open, "src")));
  assert.equal(doc.current, open);
  assert.deepEqual(doc.projects.map((p) => [p.path, p.found, p.current]), [[open, true, true], [plain, false, false], [gone, false, false]]);
  assert.equal(projectsDocument(place()).current, null); // started at home: outside any repository
});

test("forgetProject: the entry leaves the list; the folder stays as it is", () => {
  const { journal, repo, home } = fixture();
  const [a, b] = [repo("a"), repo("b")];
  recordProject(journal, a, home);
  recordProject(journal, b, home);
  forgetProject(journal, process.platform === "win32" ? a.toUpperCase() : a, home); // Windows compares paths case-insensitively
  assert.deepEqual(readRecent(journal, home).map((p) => p.path), [b]);
  assert.ok(existsSync(join(a, ".git")));
  forgetProject(journal, join(home, "code", "never-listed"), home); // nothing to forget: no error
  assert.deepEqual(readRecent(journal, home).map((p) => p.path), [b]);
});

test("readRecent: a missing, broken or other-version file is an empty list; bad entries are left out; the next use rewrites it", () => {
  const { journal, repo, home, file } = fixture();
  assert.deepEqual(readRecent(journal, home), []);
  mkdirSync(join(journal, ".cache"), { recursive: true });
  writeFileSync(file, "{not json");
  assert.deepEqual(readRecent(journal, home), []);
  writeFileSync(file, JSON.stringify({ version: 99, files: {}, data: [{ path: repo("old"), name: null, host: null }] }));
  assert.deepEqual(readRecent(journal, home), []);
  const a = repo("a");
  writeFileSync(file, JSON.stringify({ version: 1, files: {}, data: [{ path: a, name: 3, host: null }, { path: "relative/path", name: null, host: null }, "text", null, { path: a, name: "acme/a", host: null }, { path: a, name: "twice", host: null }] }));
  assert.deepEqual(readRecent(journal, home), [{ path: a, name: "acme/a", host: null }]);
  writeFileSync(file, "{not json");
  const b = repo("b");
  recordProject(journal, b, home);
  assert.deepEqual(readRecent(journal, home), [{ path: b, name: null, host: null }]);
});

test("recordProject: without a personal journal, nothing is written and no journal is made", () => {
  const { journal, repo, home } = fixture();
  removeFolder(journal);
  recordProject(journal, repo("a"), home);
  assert.equal(existsSync(journal), false);
  assert.deepEqual(readRecent(journal, home), []);
});

test("Windows: a folder on another machine is never recorded, and one written by hand is never looked at", () => {
  const { journal, home, file } = fixture();
  recordProject(journal, "\\\\server\\share\\repo", home, undefined, "win32");
  recordProject(journal, "//server/share/repo", home, undefined, "win32");
  assert.equal(existsSync(file), false);
  mkdirSync(join(journal, ".cache"), { recursive: true });
  writeFileSync(file, JSON.stringify({ version: 1, files: {}, data: [{ path: "\\\\server\\share\\repo", name: null, host: null }] }));
  assert.deepEqual(readRecent(journal, "C:\\work", "win32"), []);
});

test("openProject: a path inside a repository opens its root; quotes and spaces around it are dropped", () => {
  const { repo, place, home } = fixture();
  const app = repo("app");
  mkdirSync(join(app, "src", "lib"), { recursive: true });
  assert.deepEqual(openProject(app, place()), { root: app });
  assert.deepEqual(openProject(join(app, "src", "lib"), place()), { root: app });
  assert.deepEqual(openProject(`  "${join(app, "src")}"  `, place()), { root: app });
  assert.deepEqual(openProject(`${app}${sep}`, place()), { root: app });
  // Opening a project never writes: no .magpie is made.
  assert.equal(existsSync(join(app, ".magpie")), false);
  assert.equal(currentProject({ ...place(app) }), app);
  assert.ok(home);
});

test("openProject: not found, a file and outside git are 422; a path that isn't one is 400", () => {
  const { repo, place, home } = fixture();
  const app = repo("app");
  writeFileSync(join(app, "README.md"), "# app\n");
  mkdirSync(join(home, "plain"));
  const cases: [unknown, 400 | 422, RegExp][] = [
    [join(home, "nowhere"), 422, /^That path doesn't exist\.$/],
    [join(app, "README.md"), 422, /^That path isn't a folder\.$/],
    [join(home, "plain"), 422, /^That folder isn't inside a git repository\./],
    [home, 422, /isn't inside a git repository/], // home itself is never a project (decision 0051)
    ["code/app", 400, /must be an absolute path/],
    ["", 400, /must be a folder's absolute path/],
    ["   ", 400, /must be a folder's absolute path/],
    [42, 400, /must be a folder's absolute path/],
    [null, 400, /must be a folder's absolute path/],
    [`${app}\u0007`, 400, /control character/],
    [`${app}${sep}..${sep}app`, 400, /can't contain "\.\."/],
    ["x".repeat(4097), 400, /longer than 4096 characters/],
  ];
  for (const [value, status, message] of cases) {
    const result = openProject(value, place());
    assert.ok("error" in result, String(value).slice(0, 80));
    assert.equal(result.status, status, String(value).slice(0, 80));
    assert.match(result.error, message, String(value).slice(0, 80));
  }
});

test("openProject: the personal journal's repository can't be the project", () => {
  const { repo, home } = fixture();
  const app = repo("app");
  const place: Place = { home, env: { MAGPIE_HOME: join(app, ".magpie") }, cwd: home };
  const result = openProject(app, place);
  assert.ok("error" in result);
  assert.equal(result.status, 422);
  assert.match(result.error, /is your personal journal/);
});

test("openProject on Windows: another machine and device paths are refused before anything is looked at", () => {
  const { place } = fixture();
  for (const value of ["\\\\server\\share\\repo", "//server/share/repo", "\\\\?\\UNC\\server\\share", "\\\\.\\C:\\repo", "C:\\code\\CON\\app", "C:\\code\\nul.txt"]) {
    const result = openProject(value, { ...place(), cwd: "C:\\work" }, "win32");
    assert.ok("error" in result, value);
    assert.equal(result.status, 400, value);
  }
});

test("the list's file: in the personal journal's .cache, in the caches' format, nothing else", () => {
  const { journal, repo, home, file } = fixture();
  const a = repo("a");
  recordProject(journal, a, home, { name: "acme/a", host: "github.com" });
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { version: 1, files: {}, data: [{ path: a, name: "acme/a", host: "github.com" }] });
});
