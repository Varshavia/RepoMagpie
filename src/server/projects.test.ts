import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sandbox } from "../cli/fixtures/sandbox.ts";
import { fakeFetch } from "../core/fixtures/fake-fetch.ts";
import type { ProjectsJson } from "../core/recent-projects.ts";
import type { Context } from "../core/save.ts";
import { client, events } from "./fixtures/http.ts";
import { startServer } from "./server.ts";

// The project switcher's endpoints (decision 0070, docs/ui.md §6): the recent list, opening a
// project by its folder, forgetting an entry, and every view's data after a switch. Scratch folders
// only: <root>/project (where the app starts) and <root>/other, two repositories with shared notes.

const note = (name: string, verdict: string) => `---\nid: pkg:npm/${name}\nname: ${name}\nexplored: 2026-10-03\nkind: library\ntags: []\ntried: false\nrating:\nstatus: reviewed\n---\n\n## Verdict\n${verdict}\n`;

async function start(t: TestContext, files: Record<string, string | null> = {}) {
  const box = sandbox({
    "journal/notes/npm--pdfkit.md": note("pdfkit", "personal: fine"),
    "project/.magpie/notes/npm--alpha.md": note("alpha", "alpha is the first project's"),
    "project/package.json": "{}",
    "other/.git/": null,
    "other/.magpie/notes/npm--beta.md": note("beta", "beta is the other project's"),
    "other/pyproject.toml": "[project]\nname = \"other\"\n",
    "other/src/lib/": null,
    ...files,
  });
  const other = join(box.root, "other");
  const context: Context = { home: box.home, env: { MAGPIE_HOME: box.journal }, cwd: box.project, fetch: fakeFetch({}), today: () => "2026-10-04" };
  const server = await startServer({ context, open: async () => {}, log: () => {}, live: { pollMs: 100, debounceMs: 20 } });
  t.after(() => server.close());
  return { box, other, context, server, http: client(server) };
}

const body = <T>(r: { body: string }) => JSON.parse(r.body) as T;

test("GET /api/projects: the repository the app started in is listed, and current", async (t) => {
  const { box, http } = await start(t);
  const r = await http.get("/api/projects");
  assert.equal(r.status, 200);
  assert.deepEqual(body<ProjectsJson>(r), { current: box.project, projects: [{ path: box.project, name: null, host: null, found: true, current: true }] });
  // Kept in the personal journal's .cache, never beside the notes or in the project.
  assert.ok(existsSync(join(box.journal, ".cache", "recent-projects.json")));
  assert.deepEqual(readdirSync(join(box.project, ".magpie")), ["notes"]);
});

test("POST /api/projects/open: the token, the Origin and JSON are required, like every write", async (t) => {
  const { other, http, context, box } = await start(t);
  const path = { path: other };
  assert.equal((await http.write("POST", "/api/projects/open", path, { "x-magpie-token": undefined })).status, 403);
  assert.equal((await http.write("POST", "/api/projects/open", path, { "x-magpie-token": "wrong" })).status, 403);
  assert.equal((await http.write("POST", "/api/projects/open", path, { origin: undefined })).status, 403);
  assert.equal((await http.write("POST", "/api/projects/open", path, { origin: "http://127.0.0.1:1" })).status, 403);
  assert.equal((await http.write("POST", "/api/projects/open", path, { "content-type": "text/plain" })).status, 415);
  assert.equal((await http.get("/api/projects/open")).status, 405);
  assert.equal((await http.write("POST", "/api/projects/forget", path, { "x-magpie-token": undefined })).status, 403);
  assert.equal(context.cwd, box.project); // none of them switched
});

test("POST /api/projects/open: a bad path is 400, one that names no repository 422; the project stays", async (t) => {
  // home/plain: the walk for a git root stops at the home folder, so it is outside any repository.
  const { box, http, context } = await start(t, { "notes.txt": "x", "home/plain/": null });
  const cases: [unknown, number, RegExp][] = [
    ["relative/path", 400, /must be an absolute path/],
    [42, 400, /must be a folder's absolute path/],
    [undefined, 400, /must be a folder's absolute path/],
    [join(box.root, "nowhere"), 422, /doesn't exist/],
    [join(box.root, "notes.txt"), 422, /isn't a folder/],
    [join(box.home, "plain"), 422, /isn't inside a git repository/],
  ];
  for (const [path, status, message] of cases) {
    const r = await http.write("POST", "/api/projects/open", { path });
    assert.equal(r.status, status, String(path));
    const doc = body<ProjectsJson>(r);
    assert.match(doc.error ?? "", message, String(path));
    assert.equal(doc.current, box.project); // the document says what is still open
  }
  assert.equal(context.cwd, box.project);
});

test("POST /api/projects/open: every view reads the new project; the list puts it first; open tabs are told", async (t) => {
  const { box, other, http, server } = await start(t);
  const stream = events(server);
  t.after(() => stream.close());
  await stream.until(/^: connected\n\n/, 2000);

  const r = await http.write("POST", "/api/projects/open", { path: join(other, "src", "lib") }); // a subfolder opens the root
  assert.equal(r.status, 200);
  const doc = body<ProjectsJson>(r);
  assert.equal(doc.current, other);
  assert.deepEqual(doc.projects.map((p) => [p.path, p.current]), [[other, true], [box.project, false]]);
  await stream.until((text) => text.includes(`event: project-changed\ndata: ${JSON.stringify({ current: other })}\n\n`), 2000);

  const settings = body<{ journals: { project: { path: string } }; manifest_types: string[] }>(await http.get("/api/settings"));
  assert.equal(settings.journals.project.path, join(other, ".magpie"));
  assert.deepEqual(settings.manifest_types, ["pypi"]);
  const notes = body<{ notes: { name: string }[] }>(await http.get("/api/notes?journal=project"));
  assert.deepEqual(notes.notes.map((n) => n.name), ["beta"]);
  const search = body<{ results: { name: string; journal: string }[] }>(await http.get("/api/search?q=project"));
  assert.deepEqual(search.results.filter((x) => x.journal === "project").map((x) => x.name), ["beta"]);
  const graph = body<{ nodes: { name?: string }[] }>(await http.get("/api/graph?journal=project"));
  assert.deepEqual(graph.nodes.flatMap((n) => (n.name ? [n.name] : [])), ["beta"]);
  const recall = body<{ matches: { journal: string }[] }>(await http.get("/api/recall?package=beta"));
  assert.deepEqual(recall.matches.map((m) => m.journal), ["project"]);
  assert.equal(body<{ matches: unknown[] }>(await http.get("/api/recall?package=alpha")).matches.length, 0);

  // The new project's notes are watched, the old one's no longer.
  writeFileSync(join(box.project, ".magpie", "notes", "npm--old.md"), note("old", "x"));
  writeFileSync(join(other, ".magpie", "notes", "npm--gamma.md"), note("gamma", "y"));
  await stream.until((text) => text.includes(`"journal":"project","files":["npm--gamma.md"]`), 5000);
  assert.ok(!stream.text().includes("npm--old.md"));

  // A write to "project" goes to the project open now.
  const saved = await http.write("POST", "/api/note", { target: "pkg:npm/delta", text: "for the other team", to: "project" });
  assert.equal(saved.status, 200);
  assert.ok(existsSync(join(other, ".magpie", "notes", "npm--delta.md")));
  assert.ok(!existsSync(join(box.project, ".magpie", "notes", "npm--delta.md")));
});

test("POST /api/projects/open: a repository without shared notes opens; nothing is written in it", async (t) => {
  const { box, http } = await start(t, { "bare/.git/": null, "bare/README.md": "# bare\n" });
  const bare = join(box.root, "bare");
  const r = await http.write("POST", "/api/projects/open", { path: bare });
  assert.equal(r.status, 200);
  const settings = body<{ journals: { project: { path: string; exists: boolean } } }>(await http.get("/api/settings"));
  assert.deepEqual(settings.journals.project, { path: join(bare, ".magpie"), exists: false });
  assert.deepEqual(readdirSync(bare).sort(), [".git", "README.md"]);
});

test("POST /api/projects/forget: the entry leaves the list, the folder stays; a bad body is 400", async (t) => {
  const { box, other, http } = await start(t);
  await http.write("POST", "/api/projects/open", { path: other });
  const r = await http.write("POST", "/api/projects/forget", { path: box.project });
  assert.equal(r.status, 200);
  assert.deepEqual(body<ProjectsJson>(r).projects.map((p) => p.path), [other]);
  assert.ok(existsSync(join(box.project, ".magpie", "notes", "npm--alpha.md")));
  for (const path of [undefined, 3, "", "x".repeat(4097)]) assert.equal((await http.write("POST", "/api/projects/forget", { path })).status, 400, String(path));
});

test("started outside a git repository: no current project, and opening one works", async (t) => {
  const box = sandbox({ "journal/notes/": null, "repo/.git/": null, "repo/.magpie/notes/npm--beta.md": note("beta", "b") });
  const context: Context = { home: box.home, env: { MAGPIE_HOME: box.journal }, cwd: box.home, fetch: fakeFetch({}), today: () => "2026-10-04" };
  const server = await startServer({ context, open: async () => {}, log: () => {} });
  t.after(() => server.close());
  const http = client(server);
  assert.deepEqual(body<ProjectsJson>(await http.get("/api/projects")), { current: null, projects: [] });
  assert.equal(body<{ journals: { project: unknown } }>(await http.get("/api/settings")).journals.project, null);
  const repo = join(box.root, "repo");
  assert.equal((await http.write("POST", "/api/projects/open", { path: repo })).status, 200);
  assert.deepEqual(body<{ notes: { name: string }[] }>(await http.get("/api/notes?journal=project")).notes.map((n) => n.name), ["beta"]);
});
