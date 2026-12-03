import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, parse } from "node:path";
import { fakeFetch, recorded, recordedHub } from "../core/fixtures/fake-fetch.ts";
import type { Fetch } from "../core/github.ts";
import { PASTE } from "../core/fixtures/import-paste.ts";
import { readNote, validate } from "../core/note.ts";
import { magpie, sandbox, type Box } from "./fixtures/sandbox.ts";

// magpie import <file> (spec §2), in temporary journals with recorded GitHub responses.

const playwright = () => fakeFetch(recorded("microsoft--playwright-cli"));
const valid = (path: string) => assert.deepEqual(validate(readNote(readFileSync(path, "utf8")), { fileName: parse(path).base }), []);

function importFile(box: Box, lines: string[]): string {
  const file = join(box.project, "import.md");
  writeFileSync(file, lines.join("\n"));
  return "import.md"; // relative to the working directory
}

const LIST = [
  "# Repositories I looked at", // 1: a heading, skipped without a word
  "", // 2
  "- https://github.com/microsoft/playwright-cli — verdict: default for browser checks | use: agent-driven UI tests", // 3
  "- pdfkit -- avoid: large streamed reports | tried it in 2025", // 4
  "Some prose in between.", // 5
  "- pkg:cargo/ripgrep", // 6
];

test("every item becomes a note; --json reports each line and the counts exactly", async () => {
  const box = sandbox({ "project/package.json": "{}" });
  const r = await magpie(box, ["import", importFile(box, LIST), "--json"], { fetch: playwright() });
  assert.equal(r.code, 0, r.err);
  assert.equal(r.err, "");
  assert.deepEqual(JSON.parse(r.out), {
    items: [
      { line: 3, id: "pkg:github/microsoft/playwright-cli", result: "created", error: null, warnings: [] },
      { line: 4, id: "pkg:npm/pdfkit", result: "created", error: null, warnings: [] },
      { line: 6, id: "pkg:cargo/ripgrep", result: "created", error: null, warnings: [] },
    ],
    created: 3,
    updated: 0,
    failed: 0,
    tags_md_added: ["playwright"],
    skipped: [{ line: 5, reason: "Not a URL or a package name." }], // line 1 is a heading
  });
  for (const file of ["github--microsoft--playwright-cli.md", "npm--pdfkit.md", "cargo--ripgrep.md"]) valid(box.note(file));
});

test("verdict: is the Verdict; use: and avoid: are drafts; unlabelled text goes to My notes", async () => {
  const box = sandbox({ "project/package.json": "{}" });
  await magpie(box, ["import", importFile(box, LIST)], { fetch: playwright() });
  const repo = readNote(readFileSync(box.note("github--microsoft--playwright-cli.md"), "utf8"));
  assert.equal(repo.verdict, "default for browser checks");
  assert.equal(repo.frontmatter.status, "reviewed");
  const useWhen = repo.sections.find((s) => s.name === "Use when");
  assert.equal(useWhen?.draft, true);
  assert.match(useWhen?.body ?? "", /- agent-driven UI tests/);

  const pdfkit = readNote(readFileSync(box.note("npm--pdfkit.md"), "utf8"));
  assert.equal(pdfkit.frontmatter.status, "inbox");
  assert.equal(pdfkit.sections.find((s) => s.name === "Avoid when")?.draft, true);
  assert.equal(pdfkit.sections.find((s) => s.name === "My notes")?.body.trim(), "tried it in 2025");
});

test("human output: one result line per item on stdout; errors, warnings and the summary on stderr", async () => {
  const box = sandbox();
  const file = importFile(box, ["- pkg:npm/pdfkit — verdict: ok", "- https://example.com/article", "- pkg:npm/chalk"]);
  const r = await magpie(box, ["import", file]);
  assert.equal(r.code, 1);
  assert.equal(r.out, "line 1: created pkg:npm/pdfkit\nline 2: failed https://example.com/article\nline 3: created pkg:npm/chalk\n");
  assert.match(r.err, /^line 2: Not a supported input/m);
  assert.match(r.err, /^2 created, 0 updated, 0 unchanged, 1 failed\.$/m);
});

test("human output shows a scoped package's PURL decoded; --json keeps it encoded", async () => {
  const box = sandbox();
  const file = importFile(box, ["- pkg:npm/%40babel/core — verdict: ok"]);
  const r = await magpie(box, ["import", file, "--dry-run"]);
  assert.equal(r.out, "line 1: created pkg:npm/@babel/core\n");
  const json = await magpie(box, ["import", file, "--dry-run", "--json"]);
  assert.equal(JSON.parse(json.out).items[0].id, "pkg:npm/%40babel/core");
});

test("one bad line never stops the rest: unparsable, unsupported, ambiguous and unknown repositories fail; others are saved", async () => {
  const box = sandbox(); // no manifest: a bare name is ambiguous
  const file = importFile(box, [
    "- — verdict: no target",
    "- https://example.com/article",
    "- requests — verdict: ok",
    "- https://github.com/nobody/nothing",
    "- pkg:npm/pdfkit — verdict: fine",
  ]);
  const r = await magpie(box, ["import", file, "--json"]);
  assert.equal(r.code, 1);
  const json = JSON.parse(r.out);
  assert.deepEqual(json.items.map((i: { result: string }) => i.result), ["failed", "failed", "failed", "failed", "created"]);
  assert.deepEqual([json.created, json.updated, json.failed], [1, 0, 4]);
  assert.equal(json.items[0].id, null);
  assert.match(json.items[0].error, /No package or URL/);
  assert.match(json.items[2].error, /requests could be npm, pypi, cargo; write a PURL instead, such as pkg:npm\/requests/);
  assert.equal(json.items[3].id, "pkg:github/nobody/nothing");
  assert.match(json.items[3].error, /GitHub has no repository/);
  assert.ok(existsSync(box.note("npm--pdfkit.md")));
});

test("existing notes: a second verdict fails; use:, avoid: and unlabelled text are ignored with a warning", async () => {
  const box = sandbox();
  await magpie(box, ["note", "pkg:npm/pdfkit", "first"]);
  await magpie(box, ["note", "pkg:npm/chalk"]);
  const before = readFileSync(box.note("npm--pdfkit.md"), "utf8");
  const file = importFile(box, ["- pkg:npm/pdfkit — verdict: second", "- pkg:npm/chalk — use: colours | my words", "- pkg:npm/chalk — verdict: colours in the terminal"]);
  const r = await magpie(box, ["import", file]);
  assert.equal(r.code, 1);
  assert.equal(r.out, "line 1: failed pkg:npm/pdfkit\nline 2: unchanged pkg:npm/chalk\nline 3: updated pkg:npm/chalk\n");
  assert.match(r.err, /^line 1: This note already has a Verdict/m);
  assert.match(r.err, /^line 2: warning: .*use:, avoid: and unlabelled text were ignored/m);
  assert.equal(readFileSync(box.note("npm--pdfkit.md"), "utf8"), before);
  assert.equal(readNote(readFileSync(box.note("npm--chalk.md"), "utf8")).verdict, "colours in the terminal");
});

test("--json carries each line's warnings: ignored text for an existing note, a failed fetch", async () => {
  const box = sandbox();
  await magpie(box, ["note", "pkg:npm/chalk"]);
  const offline: Fetch = (() => Promise.reject(new TypeError("fetch failed"))) as Fetch;
  const file = importFile(box, ["- pkg:npm/chalk — use: colours", "- https://github.com/microsoft/playwright-cli"]);
  const r = await magpie(box, ["import", file, "--json"], { fetch: offline });
  assert.equal(r.code, 0);
  const [chalk, repo] = JSON.parse(r.out).items;
  assert.equal(chalk.result, "unchanged");
  assert.match(chalk.warnings[0], /use:, avoid: and unlabelled text were ignored/);
  assert.equal(repo.result, "created");
  assert.match(repo.warnings[0], /Couldn't fetch GitHub metadata/);
});

test("a later line finds the note an earlier line created", async () => {
  const box = sandbox();
  const r = await magpie(box, ["import", importFile(box, ["- pkg:npm/pdfkit", "- pkg:npm/pdfkit — verdict: ok"]), "--json"]);
  assert.deepEqual(JSON.parse(r.out).items.map((i: { result: string }) => i.result), ["created", "updated"]);
});

test("--dry-run reports what would happen and writes nothing", async () => {
  const box = sandbox({ "project/package.json": "{}" });
  const r = await magpie(box, ["import", importFile(box, LIST), "--dry-run"], { fetch: playwright() });
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /^line 3: created pkg:github\/microsoft\/playwright-cli$/m);
  assert.match(r.err, /^Dry run: nothing was written\.$/m);
  assert.equal(existsSync(box.journal), false); // no notes, no tags.md
});

test("--dry-run gives the same results as a real run when lines repeat a subject", async () => {
  const box = sandbox();
  const lines = ["- pkg:npm/pdfkit", "- pkg:npm/pdfkit — verdict: first", "- pkg:npm/pdfkit — verdict: second"];
  const dry = await magpie(box, ["import", importFile(box, lines), "--dry-run", "--json"]);
  const real = await magpie(box, ["import", importFile(box, lines), "--json"]);
  assert.deepEqual(JSON.parse(dry.out), JSON.parse(real.out));
  assert.deepEqual(JSON.parse(real.out).items.map((i: { result: string }) => i.result), ["created", "updated", "failed"]);
});

// Decision 0030: several repositories in one import; a later one ranks the tags an earlier one added first.
test("import of several repositories appends each tag once; a dry run gives the same results and writes nothing", async () => {
  const responses = recorded("microsoft--playwright-cli", "voltagent--awesome-design-md");
  const repo = (path: string) => responses[path] as object;
  const fetch = () => fakeFetch({
    ...responses,
    "/repos/microsoft/playwright-cli": { ...repo("/repos/microsoft/playwright-cli"), topics: ["browser", "shared", "testing"] },
    "/repos/voltagent/awesome-design-md": { ...repo("/repos/voltagent/awesome-design-md"), topics: ["a", "b", "c", "d", "e", "f", "g", "shared", "testing"] },
  });
  const lines = ["- https://github.com/microsoft/playwright-cli", "- https://github.com/voltagent/awesome-design-md"];
  const box = sandbox({ "journal/tags.md": "- `testing`\n" });
  const dry = await magpie(box, ["import", importFile(box, lines), "--dry-run", "--json"], { fetch: fetch() });
  assert.equal(readFileSync(join(box.journal, "tags.md"), "utf8"), "- `testing`\n");
  assert.equal(existsSync(join(box.journal, "notes")), false);
  const real = await magpie(box, ["import", importFile(box, lines), "--json"], { fetch: fetch() });
  assert.equal(real.code, 0, real.err);
  assert.deepEqual(JSON.parse(dry.out), JSON.parse(real.out));
  assert.deepEqual(JSON.parse(real.out).tags_md_added, ["browser", "shared", "a", "b", "c", "d", "e", "f"]);
  assert.equal(readFileSync(join(box.journal, "tags.md"), "utf8"), "- `testing`\n- `browser`\n- `shared`\n- `a`\n- `b`\n- `c`\n- `d`\n- `e`\n- `f`\n");
  const tags = (file: string) => readNote(readFileSync(box.note(file), "utf8")).frontmatter.tags;
  assert.deepEqual(tags("github--microsoft--playwright-cli.md"), ["testing", "browser", "shared"]);
  assert.deepEqual(tags("github--voltagent--awesome-design-md.md"), ["shared", "testing", "a", "b", "c", "d", "e", "f"]);
});

test("the human output names the tags added to tags.md", async () => {
  const box = sandbox({ "journal/tags.md": "- `mine`\n" });
  const r = await magpie(box, ["import", importFile(box, ["- https://github.com/microsoft/playwright-cli"])], { fetch: playwright() });
  assert.equal(r.code, 0, r.err);
  assert.match(r.err, /^Added 1 tag to tags\.md: playwright$/m);
});

test("a GitHub line while offline is saved without metadata, with a warning; exit 0", async () => {
  const box = sandbox();
  const offline: Fetch = (() => Promise.reject(new TypeError("fetch failed"))) as Fetch;
  const r = await magpie(box, ["import", importFile(box, ["- https://github.com/microsoft/playwright-cli — verdict: ok"])], { fetch: offline });
  assert.equal(r.code, 0);
  assert.match(r.err, /^line 1: warning: Couldn't fetch GitHub metadata/m);
  valid(box.note("github--microsoft--playwright-cli.md"));
});

test("--to project writes to the project journal and says it created it", async () => {
  const box = sandbox();
  const r = await magpie(box, ["import", importFile(box, ["- pkg:npm/pdfkit"]), "--to", "project"]);
  assert.equal(r.code, 0, r.err);
  assert.match(r.err, /^Created the project journal: /m);
  assert.ok(existsSync(join(box.project, ".magpie", "notes", "npm--pdfkit.md")));
});

test("a file that can't be read: exit 1; --json gives empty items, zero counts and the error", async () => {
  const box = sandbox();
  const r = await magpie(box, ["import", "missing.md", "--json"]);
  assert.equal(r.code, 1);
  const json = JSON.parse(r.out);
  assert.deepEqual({ ...json, error: typeof json.error }, { items: [], created: 0, updated: 0, failed: 0, tags_md_added: [], skipped: [], error: "string" });
  assert.match(json.error, /missing\.md/);
  const human = await magpie(box, ["import", "missing.md"]);
  assert.match(human.err, /^repomagpie import: Can't read /m);
});

test("the personal-journal guard applies to import --to project", async () => {
  const box = sandbox({ "home/.git/": null });
  const r = await magpie(box, ["import", join(box.root, "list.md"), "--to", "project"], { cwd: box.home, env: {} });
  assert.equal(r.code, 1);
  assert.match(r.err, /is your personal journal/);
});

test("a file without items: a hint on stderr, exit 0", async () => {
  const box = sandbox();
  const r = await magpie(box, ["import", importFile(box, ["", "\\* not an item", "1. nor this"])]);
  assert.equal(r.code, 0);
  assert.equal(r.out, "");
  assert.match(r.err, /^No items found in .*\. Put one repo URL or package name on each line\. Line 2 starts with "\\\*"\.$/m);
});

// Lenient read: a list pasted from a chat or a browser (src/core/fixtures/import-paste.ts).
test("a pasted list: bare URLs, numbered lines, links, bullets and names in backticks are items; prose and a repeat are listed as skipped, headings not", async () => {
  const box = sandbox({ "project/package.json": "{}" }); // `chalk` is an npm package
  const offline: Fetch = (() => Promise.reject(new TypeError("fetch failed"))) as Fetch;
  const file = importFile(box, PASTE.split("\n"));
  const json = await magpie(box, ["import", file, "--dry-run", "--json"], { fetch: offline });
  assert.equal(json.code, 0, json.err);
  const doc = JSON.parse(json.out);
  assert.deepEqual(doc.items.map((i: { line: number; id: string; result: string }) => [i.line, i.id, i.result]), [
    [3, "pkg:github/thedotmack/claude-mem", "created"],
    [4, "pkg:github/microsoft/playwright-cli", "created"],
    [5, "pkg:npm/pdfkit", "created"],
    [7, "pkg:cargo/ripgrep", "created"],
    [10, "pkg:npm/chalk", "created"],
  ]);
  assert.deepEqual(doc.skipped, [
    { line: 6, reason: "Line 3 names the same package." },
    { line: 8, reason: "Not a URL or a package name." },
    { line: 11, reason: "Not a URL or a package name." },
  ]);
  const r = await magpie(box, ["import", file], { fetch: offline });
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, "line 3: created pkg:github/thedotmack/claude-mem\nline 4: created pkg:github/microsoft/playwright-cli\nline 5: created pkg:npm/pdfkit\nline 7: created pkg:cargo/ripgrep\nline 10: created pkg:npm/chalk\n");
  assert.match(r.err, /^line 6: skipped: Line 3 names the same package\.$/m);
  assert.doesNotMatch(r.err, /^line (1|9): /m);
  assert.match(r.err, /^5 created, 0 updated, 0 unchanged, 0 failed, 3 skipped\.$/m);
  assert.equal(readNote(readFileSync(box.note("npm--pdfkit.md"), "utf8")).verdict, "avoid for large reports");
});

test("a Hugging Face model's and dataset's URLs import with the Hub's metadata (decision 0073)", async () => {
  const box = sandbox({ "project/package.json": "{}" });
  const lines = ["- https://huggingface.co/openai-community/gpt2 — verdict: fine for tests", "- https://huggingface.co/datasets/stanfordnlp/imdb"];
  const r = await magpie(box, ["import", importFile(box, lines), "--json"], { fetch: fakeFetch(recordedHub()) });
  assert.equal(r.code, 0, r.err);
  assert.deepEqual((JSON.parse(r.out) as { items: { id: string; result: string }[] }).items.map((i) => [i.id, i.result]), [
    ["pkg:huggingface/openai-community/gpt2", "created"],
    ["pkg:huggingface/stanfordnlp/imdb?type=dataset", "created"],
  ]);
  const gpt2 = readNote(readFileSync(box.note("huggingface--openai-community--gpt2.md"), "utf8"));
  assert.equal(gpt2.frontmatter.task, "text-generation");
  assert.equal(gpt2.verdict, "fine for tests");
  valid(box.note("huggingface--openai-community--gpt2.md"));
  valid(box.note("huggingface-dataset--stanfordnlp--imdb.md"));
});
