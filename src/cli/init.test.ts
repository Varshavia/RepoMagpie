import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderNote, type NewNote } from "../core/write.ts";
import { magpie, sandbox } from "./fixtures/sandbox.ts";

// repomagpie init --auto (spec §2) in sandboxes: npm and Python manifests, both journals.

const note = (n: Partial<NewNote> & { id: string }) =>
  renderNote({ name: n.id.split("/").pop() ?? "", explored: "2026-10-03", kind: "library", tags: [], ...n });

const FILES = {
  "journal/notes/npm--moment.md": note({ id: "pkg:npm/moment", verdict: "avoid: too big for what it does; use date-fns" }),
  "journal/notes/npm--zod.md": note({ id: "pkg:npm/zod", verdict: "my default for validating input at the edges of a service" }),
  "project/.magpie/notes/pypi--requests.md": note({ id: "pkg:pypi/requests" }),
  // An avoid note in the project journal wins over the personal one's plain note.
  "journal/notes/npm--lodash.md": note({ id: "pkg:npm/lodash", verdict: "fine" }),
  "project/.magpie/notes/npm--lodash.md": note({ id: "pkg:npm/lodash", verdict: "fine", avoidWhen: ["a bundle size budget"] }),
  "project/package.json": JSON.stringify({ dependencies: { moment: "*", zod: "*", lodash: "*", "left-pad": "*" } }),
  "project/pyproject.toml": '[project]\nname = "app"\ndependencies = ["requests>=2", "Flask==3.0"]\n',
};

test("the three groups: avoid notes first, then notes with the Verdict's first words, then the names without a note", async () => {
  const box = sandbox(FILES);
  const r = await magpie(box, ["init"]);
  assert.equal(r.code, 0, r.err);
  assert.equal((await magpie(box, ["init", "--auto"])).out, r.out, "--auto is an alias");
  assert.equal(r.out, [
    "This project uses 6 packages (package.json, pyproject.toml). You have notes on 4; 2 say avoid.",
    "",
    "Avoid",
    "  moment    npm   personal  Verdict: avoid: too big for what it does; use …",
    "  lodash    npm   project   Verdict: fine",
    "",
    "Noted",
    "  zod       npm   personal  Verdict: my default for validating input at the edges …",
    "  requests  pypi  project   [inbox] no verdict yet",
    "",
    "No note",
    "  left-pad, Flask", // as the manifest writes it
    "",
  ].join("\n"));
  // No terminal: it lists and writes nothing.
  assert.match(r.err, /^No terminal to ask in: nothing was written\./m);
  assert.equal(existsSync(box.note("npm--left-pad.md")), false);
});

test("--json: the groups as data, and never a prompt, even in a terminal", async () => {
  const box = sandbox(FILES);
  const r = await magpie(box, ["init", "--auto", "--json"], { interactive: true, ask: () => Promise.reject(new Error("--json never asks")) });
  assert.equal(r.code, 0, r.err);
  const doc = JSON.parse(r.out);
  assert.deepEqual(Object.keys(doc), ["folder", "manifests", "dependencies", "avoid", "noted", "none"]);
  assert.equal(doc.dependencies, 6);
  assert.deepEqual(doc.avoid.map((d: { name: string; journal: string }) => [d.name, d.journal]), [["moment", "personal"], ["lodash", "project"]]);
  assert.deepEqual(Object.keys(doc.noted[0]), ["name", "type", "id", "journal", "confidence", "verdict", "status", "path"]);
  assert.deepEqual(doc.noted.map((d: { id: string; status: string }) => [d.id, d.status]), [["pkg:npm/zod", "reviewed"], ["pkg:pypi/requests", "inbox"]]);
  assert.deepEqual(doc.none, [{ type: "npm", name: "left-pad" }, { type: "pypi", name: "Flask" }]);
});

test("in a terminal: one Verdict asked for each package without a note; Enter skips, the Use when answer is optional, q stops", async () => {
  const box = sandbox({ ...FILES, "project/package.json": JSON.stringify({ dependencies: { "left-pad": "*", chalk: "*", ora: "*" } }), "project/pyproject.toml": "" });
  const asked: string[] = [];
  const answers = ["", "colours in a terminal, nothing more", "CLI output", "q"];
  const r = await magpie(box, ["init"], { interactive: true, ask: async (q) => (asked.push(q), answers.shift() ?? "") });
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(asked, ["left-pad (npm): ", "chalk (npm): ", "  Use when, in a few words (Enter skips): ", "ora (npm): "]);
  assert.match(r.err, /one by one: your Verdict, in your own words\. Enter skips one; q stops\./);
  assert.match(r.err, /^ {2}✔ Saved to your personal journal: chalk$/m);
  assert.match(r.err, /^Saved 1 note\.$/m);
  const chalk = readFileSync(box.note("npm--chalk.md"), "utf8");
  assert.match(chalk, /colours in a terminal, nothing more/);
  assert.match(chalk, /^- CLI output$/m);
  assert.equal(existsSync(box.note("npm--left-pad.md")), false, "skipped");
  assert.equal(existsSync(box.note("npm--ora.md")), false, "stopped before it");
});

test("in a terminal, all skipped: nothing written; --to project writes there", async () => {
  const box = sandbox({ "project/package.json": JSON.stringify({ dependencies: { chalk: "*" } }) });
  const none = await magpie(box, ["init", "--auto"], { interactive: true, ask: async () => "" });
  assert.match(none.err, /^Nothing was written\.$/m);
  const r = await magpie(box, ["init", "--auto", "--to", "project"], { interactive: true, ask: async (q) => (q.startsWith("chalk") ? "fine for colours" : "") });
  assert.match(r.err, /Saved to the project journal: chalk/);
  assert.ok(existsSync(`${box.project}/.magpie/notes/npm--chalk.md`));
});

test("every dependency noted: the groups and no question", async () => {
  const box = sandbox({ ...FILES, "project/package.json": JSON.stringify({ dependencies: { zod: "*" } }), "project/pyproject.toml": "" });
  const r = await magpie(box, ["init", "--auto"], { interactive: true, ask: () => Promise.reject(new Error("nothing to ask")) });
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /You have notes on 1\.\n\nNoted\n {2}zod/);
  assert.equal(r.err, "");
});

test("no manifests: exit 2 with what to do, as text and as JSON", async () => {
  const box = sandbox();
  const r = await magpie(box, ["init"]);
  assert.equal(r.code, 2);
  assert.match(r.err, /^repomagpie init: No package\.json, pyproject\.toml or Cargo\.toml in .*project\. Run repomagpie init in a project folder\.\n$/);
  const json = await magpie(box, ["init", "--json"]);
  assert.equal(json.code, 2);
  assert.match(JSON.parse(json.out).error, /^No package\.json/);
});

// --block-mode (decision 0069): the project journal's settings.json, and nothing else.
test("--block-mode on, then off: settings.json in the project journal, other fields kept; no listing, no question", async () => {
  const box = sandbox({ ...FILES, "project/.magpie/settings.json": '{ "later": 1 }' });
  const file = `${box.project}/.magpie/settings.json`;
  const on = await magpie(box, ["init", "--block-mode", "on"], { interactive: true, ask: () => Promise.reject(new Error("never asks")) });
  assert.equal(on.code, 0, on.err);
  assert.equal(on.out, "Block mode is on for this project: the hook stops an agent's install of a package the project journal says to avoid, instead of asking.\nCommit .magpie/settings.json so it applies to your team.\n");
  assert.equal(readFileSync(file, "utf8"), '{\n  "later": 1,\n  "block_mode": true\n}\n');
  const off = await magpie(box, ["init", "--block-mode", "off", "--json"]);
  assert.equal(off.code, 0, off.err);
  assert.deepEqual(JSON.parse(off.out), { project_journal: join(box.project, ".magpie"), file: join(box.project, ".magpie", "settings.json"), block_mode: false });
  assert.equal(readFileSync(file, "utf8"), '{\n  "later": 1,\n  "block_mode": false\n}\n');
});

test("--block-mode: exit 2 without a project journal, 1 for a settings file it can't read, which it leaves as it is", async () => {
  const none = sandbox({ "project/package.json": "{}" });
  const r = await magpie(none, ["init", "--block-mode", "on"]);
  assert.equal(r.code, 2);
  assert.match(r.err, /^repomagpie init: No project journal here yet\. Turn on shared notes first/);
  assert.equal(existsSync(`${none.project}/.magpie`), false, "never created");

  const broken = sandbox({ ...FILES, "project/.magpie/settings.json": "{ not json" });
  const r2 = await magpie(broken, ["init", "--block-mode", "on"]);
  assert.equal(r2.code, 1);
  assert.match(r2.err, /Won't change .*settings\.json: .* isn't valid JSON .*Fix or delete it first\./);
  assert.equal(readFileSync(`${broken.project}/.magpie/settings.json`, "utf8"), "{ not json");
  assert.equal((await magpie(broken, ["init", "--block-mode", "maybe"])).code, 2, "on or off only");
});

test("names from a stranger's manifest are cleaned before they are shown", async () => {
  const rtl = String.fromCharCode(0x202e);
  const box = sandbox({ "project/package.json": JSON.stringify({ dependencies: { [`evil${rtl}pkg`]: "*" } }) });
  const r = await magpie(box, ["init", "--auto", "--json"]);
  assert.ok(!r.out.includes(rtl));
  assert.match(r.out, /evil<U\+202E>pkg/);
});
