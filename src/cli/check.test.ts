import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { renderNote, type NewNote } from "../core/write.ts";
import { magpie, sandbox, type Box } from "./fixtures/sandbox.ts";

// repomagpie check (spec §2, decision 0069) on a scratch git repository: for each manifest type, an
// avoided package added since --base, one already there before it, one without an avoid note; no
// project journal; a bad ref; GitHub Actions' lines; a personal avoid note, never read.

const hasGit = (() => {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();
const skip = !hasGit && "git isn't on PATH";

const note = (n: Partial<NewNote> & { id: string }) =>
  renderNote({ name: n.id.split("/").pop() ?? "", explored: "2026-11-28", kind: "library", tags: [], ...n });

const TEAM = {
  "project/.magpie/notes/npm--moment.md": note({ id: "pkg:npm/moment", verdict: "avoid: unmaintained and big; use date-fns" }),
  "project/.magpie/notes/npm--request.md": note({ id: "pkg:npm/request", verdict: "avoid: deprecated" }),
  "project/.magpie/notes/npm--lodash.md": note({ id: "pkg:npm/lodash", verdict: "fine for scripts" }),
  "project/.magpie/notes/npm--left-pad.md": note({ id: "pkg:npm/left-pad", verdict: "ok", avoidWhen: ["the standard library has padStart"] }),
  "project/.magpie/notes/pypi--requests.md": note({ id: "pkg:pypi/requests", verdict: "avoid: use httpx" }),
  "project/.magpie/notes/pypi--urllib3.md": note({ id: "pkg:pypi/urllib3", verdict: "avoid: pulled in by requests only" }),
  "project/.magpie/notes/cargo--openssl.md": note({ id: "pkg:cargo/openssl", verdict: "avoid: use rustls" }),
  "project/.magpie/notes/cargo--native-tls.md": note({ id: "pkg:cargo/native-tls", verdict: "avoid: use rustls" }),
};

// The env a CI runner would give, minus GITHUB_ACTIONS unless a test sets it.
const env = (box: Box, more: Record<string, string> = {}) => ({ ...(process.env as Record<string, string>), GITHUB_ACTIONS: "", MAGPIE_HOME: box.journal, ...more });

function repository(files: Record<string, string>) {
  const box = sandbox({ ...TEAM, ...files });
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: box.project, env: { ...process.env, GIT_CEILING_DIRECTORIES: box.root }, stdio: "ignore" });
  git("init", "-q");
  git("add", ".");
  git("commit", "-q", "-m", "base");
  git("tag", "base");
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(box.project, path)), { recursive: true });
    writeFileSync(join(box.project, path), text);
  };
  return { box, write, check: (argv: string[] = [], more: Record<string, string> = {}) => magpie(box, ["check", ...argv], { env: env(box, more) }) };
}

const MANIFESTS = [
  {
    manifest: "package.json",
    before: JSON.stringify({ dependencies: { request: "^2" } }),
    after: JSON.stringify({ dependencies: { request: "^2", moment: "^2", lodash: "^4" }, devDependencies: { "left-pad": "1" } }),
    added: ["moment", "left-pad"],
    old: "request",
  },
  {
    manifest: "pyproject.toml",
    before: '[project]\nname = "app"\ndependencies = ["urllib3>=2"]\n',
    after: '[project]\nname = "app"\ndependencies = ["urllib3>=2", "Requests[socks]>=2", "httpx"]\n',
    added: ["Requests"],
    old: "urllib3",
  },
  {
    manifest: "Cargo.toml",
    before: '[package]\nname = "app"\n\n[dependencies]\nnative-tls = "0.2"\n',
    after: '[package]\nname = "app"\n\n[dependencies]\nnative-tls = "0.2"\nopenssl = "0.10"\nrustls = "0.23"\n',
    added: ["openssl"],
    old: "native-tls",
  },
];

for (const m of MANIFESTS) {
  test(`${m.manifest}: --base reports only the avoided packages added since then`, { skip }, async () => {
    const { write, check } = repository({ [`project/${m.manifest}`]: m.before });
    write(m.manifest, m.after);
    const r = await check(["--base", "base"]);
    assert.equal(r.code, 1, r.err);
    const lines = r.out.trimEnd().split("\n");
    assert.deepEqual(lines.slice(0, -1).map((line) => line.split(" ")[0]), m.added);
    for (const line of lines.slice(0, -1)) assert.match(line, new RegExp(`^\\S+ in ${m.manifest.replace(".", "\\.")}: the project journal says to avoid it\\. (Verdict|Avoid when): "`));
    assert.doesNotMatch(r.out, new RegExp(`^${m.old} `, "m"), "already there at the base");
    assert.doesNotMatch(r.out, /^(lodash|httpx|rustls) /m, "no avoid note");
    assert.match(lines.at(-1) ?? "", new RegExp(`^${m.added.length} packages? the project journal says to avoid, of \\d+ added since base\\.$`));
  });

  test(`${m.manifest}: without --base, every dependency is checked`, { skip }, async () => {
    const { write, check } = repository({ [`project/${m.manifest}`]: m.before });
    write(m.manifest, m.after);
    const r = await check();
    assert.equal(r.code, 1, r.err);
    assert.match(r.out, new RegExp(`^${m.old} in ${m.manifest.replace(".", "\\.")}: `, "m"));
    assert.match(r.out, /in the manifests\.\n$/);
  });

  test(`${m.manifest}: nothing avoided added exits 0`, { skip }, async () => {
    const { check } = repository({ [`project/${m.manifest}`]: m.before });
    const r = await check(["--base", "base"]);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.out, "No package added since base.\n");
  });
}

test("Avoid when makes an avoid note: both quoted; a Verdict that doesn't say avoid isn't one", { skip }, async () => {
  const { write, check } = repository({ "project/package.json": "{}" });
  write("package.json", JSON.stringify({ dependencies: { "left-pad": "1", lodash: "4" } }));
  const r = await check(["--base", "base"]);
  assert.equal(r.out, 'left-pad in package.json: the project journal says to avoid it. Verdict: "ok". Avoid when: "the standard library has padStart"\n1 package the project journal says to avoid, of 2 added since base.\n');
});

test("a manifest new since the base adds all of its packages", { skip }, async () => {
  const { write, check } = repository({ "project/README.md": "app\n" });
  write("Cargo.toml", '[dependencies]\nopenssl = "0.10"\n');
  const r = await check(["--base", "base"]);
  assert.equal(r.code, 1, r.err);
  assert.match(r.out, /^openssl in Cargo\.toml: /m);
});

test("a personal avoid note is never read, even with --home", { skip }, async () => {
  const { box, write, check } = repository({ "project/package.json": "{}" });
  write("package.json", JSON.stringify({ dependencies: { chalk: "5" } }));
  const personal = join(box.journal, "notes", "npm--chalk.md");
  mkdirSync(dirname(personal), { recursive: true });
  writeFileSync(personal, note({ id: "pkg:npm/chalk", verdict: "avoid: I don't like it" }));
  for (const argv of [["--base", "base"], ["--base", "base", "--home", box.journal]]) {
    const r = await check(argv);
    assert.equal(r.code, 0, r.out);
    assert.equal(r.out, "No packages the project journal says to avoid, of 1 added since base.\n");
  }
});

test("--json: the findings as data, and no ::error lines", { skip }, async () => {
  const { box, write, check } = repository({ "project/package.json": "{}" });
  write("package.json", JSON.stringify({ dependencies: { moment: "2" } }));
  const r = await check(["--base", "base", "--json"], { GITHUB_ACTIONS: "true" });
  assert.equal(r.code, 1);
  const doc = JSON.parse(r.out);
  assert.deepEqual(Object.keys(doc), ["project_journal", "base", "manifests", "checked", "findings"]);
  assert.equal(doc.project_journal, join(box.project, ".magpie"));
  assert.deepEqual(doc.manifests, ["package.json"]);
  assert.deepEqual(doc.findings, [{
    name: "moment", type: "npm", manifest: "package.json", id: "pkg:npm/moment", verdict: "avoid: unmaintained and big; use date-fns", avoid_when: [], path: join(box.project, ".magpie", "notes", "npm--moment.md"),
  }]);
});

test("GitHub Actions: an ::error line for each finding, its note text escaped", { skip }, async () => {
  const { write, check } = repository({
    "project/package.json": "{}",
    "project/.magpie/notes/npm--evil.md": note({ id: "pkg:npm/evil", verdict: "avoid: 100% bad, see a::b, c" }),
  });
  write("package.json", JSON.stringify({ dependencies: { moment: "2", evil: "1" } }));
  const r = await check(["--base", "base"], { GITHUB_ACTIONS: "true" });
  assert.equal(r.code, 1);
  const errors = r.out.split("\n").filter((line) => line.startsWith("::"));
  assert.deepEqual(errors, [
    '::error file=package.json,title=RepoMagpie::moment: the project journal says to avoid it. Verdict: "avoid: unmaintained and big; use date-fns"',
    '::error file=package.json,title=RepoMagpie::evil: the project journal says to avoid it. Verdict: "avoid: 100%25 bad, see a::b, c"',
  ]);
});

test("a manifest in a subfolder is named from the repository's root", { skip }, async () => {
  const { box, write } = repository({ "project/app/package.json": "{}" });
  write("app/package.json", JSON.stringify({ dependencies: { moment: "2" } }));
  const r = await magpie(box, ["check", "--base", "base"], { env: env(box, { GITHUB_ACTIONS: "true" }), cwd: join(box.project, "app") });
  assert.equal(r.code, 1, r.err);
  assert.match(r.out, /^moment in app\/package\.json: /m);
  assert.match(r.out, /^::error file=app\/package\.json,/m);
});

test("exit 2: no project journal, a bad --base, a package.json that isn't JSON", { skip }, async () => {
  const none = sandbox({ "project/package.json": JSON.stringify({ dependencies: { moment: "2" } }) });
  const r1 = await magpie(none, ["check"], { env: env(none) });
  assert.equal(r1.code, 2);
  assert.match(r1.err, /^repomagpie check: No project journal here: repomagpie check reads only the project journal/);
  assert.equal(r1.out, "");

  const { write, check } = repository({ "project/package.json": "{}" });
  for (const ref of ["no-such-ref", "-p"]) {
    const r = await check(["--base", ref]);
    assert.equal(r.code, 2, ref);
    assert.match(r.err, ref === "-p" ? /isn't a git ref/ : /no such commit in this repository.*fetch-depth: 0/);
  }
  const json = JSON.parse((await check(["--base", "no-such-ref", "--json"])).out);
  assert.match(json.error, /no such commit/);

  write("package.json", "{ not json");
  const r3 = await check();
  assert.equal(r3.code, 2);
  assert.equal(r3.err, "repomagpie check: Couldn't read package.json: it isn't valid JSON.\n");
});

test("no manifest: exit 2", { skip }, async () => {
  const { check } = repository({ "project/README.md": "app\n" });
  const r = await check();
  assert.equal(r.code, 2);
  assert.match(r.err, /No package\.json, pyproject\.toml or Cargo\.toml in /);
});
