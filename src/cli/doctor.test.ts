import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DoctorJson } from "../core/doctor.ts";
import { magpie, sandbox } from "./fixtures/sandbox.ts";

// repomagpie doctor (decision 0035): human output and --json, exit 0 whatever it finds.

const RTL = String.fromCharCode(0x202e);
const CLAUDE_CODE = { version: "2.1.200", exec_form_minimum: "2.1.139", failures: [] };
const NO_PLUGIN = { settings: [], enabled: null, installed: [], active: false, setup: [], provides: null };
const MANIFEST = join(import.meta.dirname, "..", "..", ".claude-plugin", "plugin.json");

function box() {
  const b = sandbox({ "bin/": null });
  const env = { MAGPIE_HOME: b.journal, PATH: join(b.root, "bin"), APPDATA: join(b.home, "AppData", "Roaming"), XDG_CONFIG_HOME: join(b.home, ".config") };
  return { ...b, env };
}

test("--json prints the report; human output has every section and what to do; exit 0 with problems", async () => {
  const b = box();
  mkdirSync(join(b.home, ".claude"), { recursive: true });
  writeFileSync(join(b.home, ".claude", "settings.json"), JSON.stringify({ hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "magpie hook claude-code" }] }] } }));
  const json = await magpie(b, ["doctor", "--json"], { env: b.env });
  assert.equal(json.code, 0);
  assert.equal(json.err, "");
  const report = JSON.parse(json.out);
  assert.deepEqual(Object.keys(report), ["version", "node", "platform", "commands", "skills", "claude_code", "claude_plugin", "hook", "reminder", "agent_hooks", "agents", "backups", "journals", "git_repository", "github", "problems"]);
  assert.equal(report.hook[0].entries[0].form, "old");
  assert.deepEqual(report.github, { connected: false, source: null }, "no token in the environment, no gh on PATH");
  assert.deepEqual(report.reminder, [], "the Stop reminder is off unless asked for");
  assert.deepEqual(report.agent_hooks.map((h: { id: string }) => h.id), ["codex", "cursor", "gemini", "antigravity", "copilot"]);

  const human = await magpie(b, ["doctor"], { env: b.env });
  assert.equal(human.code, 0);
  assert.match(human.out, /^Claude Code Stop reminder\n {2}off \(repomagpie setup --capture-reminder turns it on\)$/m);
  assert.match(human.out, /^Claude Code plugin\n {2}none$/m);
  for (const heading of ["Commands on PATH (the first one runs)", "Skill", "Claude Code plugin", "Claude Code hook", "Hooks in other agents", "MCP server in each agent", "Backups from setup", "Journals", "GitHub: not connected, limited to 10 searches a minute.", "To do"]) {
    assert.ok(human.out.split(/\r?\n/).includes(heading), heading);
  }
  assert.match(human.out, /^ {2}Claude Code version unknown \(exec form needs 2\.1\.139 or later\)$/m);
  assert.match(human.out, /^ {2}~[\\/]\.claude[\\/]settings\.json: magpie hook claude-code {2}\(shell form, the old name\)$/m);
  // ~/.claude without the claude command: found by its folder only, so not called installed (decision 0038).
  assert.match(human.out, /^ {2}Claude Code {3}found ~[\\/]\.claude only; no repomagpie entry in ~[\\/]\.claude\.json$/m);
  assert.match(human.out, /^ {2}VS Code \(GitHub Copilot\) {2}not installed$/m);
  assert.match(human.out, /^ {2}- The Claude Code hook in ~[\\/]\.claude[\\/]settings\.json runs magpie hook claude-code, the old name\./m);
});

// A settings file with one hook, and a claude command that prints `version`.
function versioned(b: ReturnType<typeof box>, version: string, hook: unknown) {
  mkdirSync(join(b.home, ".claude"), { recursive: true });
  writeFileSync(join(b.home, ".claude", "settings.json"), JSON.stringify({ hooks: { PreToolUse: [{ matcher: "Bash|PowerShell|Monitor", hooks: [hook] }] } }));
  if (process.platform === "win32") writeFileSync(join(b.root, "bin", "claude.cmd"), `@echo off\r\necho ${version} (Claude Code)\r\n`);
  else {
    writeFileSync(join(b.root, "bin", "claude"), `#!/bin/sh\necho '${version} (Claude Code)'\n`);
    chmodSync(join(b.root, "bin", "claude"), 0o755);
  }
}

test("exec form below Claude Code's minimum: FAIL first under To do, the field in --json, and still exit 0; the version and the form are printed", async () => {
  const b = box();
  const exec = { type: "command", command: process.execPath, args: ["--disallow-code-generation-from-strings", join(b.root, "main.js"), "hook", "claude-code"] };
  versioned(b, "2.1.100", exec);
  const human = await magpie(b, ["doctor"], { env: b.env });
  assert.equal(human.code, 0, "a report, not a check (decision 0035)");
  assert.match(human.out, /^ {2}Claude Code 2\.1\.100 \(exec form needs 2\.1\.139 or later\)$/m);
  assert.match(human.out, /settings\.json: .* hook claude-code {2}\(exec form, /);
  assert.match(human.out, /^To do\n {2}- FAIL: Claude Code 2\.1\.100 is older than 2\.1\.139, /m);
  const json = await magpie(b, ["doctor", "--json"], { env: b.env });
  assert.equal(json.code, 0);
  const report = JSON.parse(json.out);
  assert.equal(report.claude_code.version, "2.1.100");
  assert.equal(report.claude_code.failures.length, 1);
  assert.equal(report.problems[0], report.claude_code.failures[0]);
});

test("the shell form is named as such on a Claude Code too old for exec form, with no FAIL", async () => {
  const b = box();
  versioned(b, "2.1.100", { type: "command", command: "repomagpie hook claude-code" });
  const human = await magpie(b, ["doctor"], { env: b.env });
  assert.match(human.out, /settings\.json: repomagpie hook claude-code {2}\(shell form\)$/m);
  assert.doesNotMatch(human.out, /FAIL:/);
});

test("the Stop reminder on: its entry under its heading, and a to-do when its paths are gone; never mistaken for the hook", async () => {
  const b = box();
  mkdirSync(join(b.home, ".claude"), { recursive: true });
  const gone = join(b.root, "gone");
  writeFileSync(join(b.home, ".claude", "settings.json"), JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: join(gone, "node.exe"), args: [join(gone, "main.js"), "hook", "claude-code-stop"] }] }] } }));
  const report = JSON.parse((await magpie(b, ["doctor", "--json"], { env: b.env })).out);
  assert.equal(report.reminder.length, 1);
  assert.equal(report.reminder[0].form, "exec");
  assert.deepEqual(report.hook.flatMap((h: { entries: unknown[] }) => h.entries), [], "the reminder isn't the PreToolUse hook");
  assert.ok(report.problems.some((p: string) => p.startsWith("The Claude Code Stop reminder in ")), report.problems.join("\n"));
  const human = await magpie(b, ["doctor"], { env: b.env });
  assert.match(human.out, /^Claude Code Stop reminder\n {2}on: .*gone[\\/]node\.exe .*main\.js hook claude-code-stop {2}\(a path is missing\)$/m);
});

test("text from config files reaches the terminal with markers, never raw", async () => {
  const b = box();
  mkdirSync(join(b.home, ".cursor"), { recursive: true });
  writeFileSync(join(b.home, ".cursor", "mcp.json"), JSON.stringify({ mcpServers: { repomagpie: { command: `node${RTL}exe`, args: ["x.js"] } } }));
  const human = await magpie(b, ["doctor"], { env: b.env });
  assert.ok(human.out.includes("node<U+202E>exe"), human.out);
  assert.ok(!human.out.includes(RTL));
  const json = await magpie(b, ["doctor", "--json"], { env: b.env });
  assert.equal(JSON.parse(json.out).agents.find((a: { id: string }) => a.id === "cursor").mcp.command, "node<U+202E>exe");
});

// Home is the scratch root here, so the walk stops there and never sees its .git fence.
test("journals: outside a git repository, a parent folder's .magpie is no project journal, and the line says to use --project", async () => {
  const b = box();
  mkdirSync(join(b.root, "shared", ".magpie", "notes"), { recursive: true });
  mkdirSync(join(b.root, "shared", "me"), { recursive: true });
  const outside = { env: b.env, home: b.root, cwd: join(b.root, "shared", "me") };
  const r = await magpie(b, ["doctor"], outside);
  assert.match(r.out, /^ {2}project {3}none here; outside a git repository, use --project <path>$/m);
  assert.ok(!/^ {2}- .*--project/m.test(r.out), "information, not a to-do");
  const json = JSON.parse((await magpie(b, ["doctor", "--json"], outside)).out);
  assert.deepEqual(json.journals.map((j: { scope: string }) => j.scope), ["personal"]);
  assert.match((await magpie(b, ["doctor", "--project", join(b.root, "shared")], outside)).out, /^ {2}project {2}.*\.magpie {2}0 notes; block mode off$/m);
});

test("journals: in a git repository without .magpie, one line says how a project journal starts; elsewhere only none here; never a to-do", async () => {
  const b = box();
  const inGit = await magpie(b, ["doctor"], { env: b.env });
  assert.match(inGit.out, /^ {2}project {3}none here; turn on shared notes in repomagpie ui \(Project\) or with repomagpie note <x> --to project$/m);
  assert.ok(!/^ {2}- .*--to project/m.test(inGit.out), "information, not a to-do");
  assert.equal(JSON.parse((await magpie(b, ["doctor", "--json"], { env: b.env })).out).git_repository, true);

  // The home folder is no project, even with a .git there (dotfiles).
  mkdirSync(join(b.home, ".git"));
  const atHome = await magpie(b, ["doctor"], { env: b.env, cwd: b.home });
  assert.match(atHome.out, /^ {2}project {3}none here; outside a git repository, use --project <path>$/m);
  assert.equal(JSON.parse((await magpie(b, ["doctor", "--json"], { env: b.env, cwd: b.home })).out).git_repository, false);

  // With a project journal, its own row instead.
  mkdirSync(join(b.project, ".magpie", "notes"), { recursive: true });
  assert.match((await magpie(b, ["doctor"], { env: b.env })).out, /^ {2}project {2}.*\.magpie {2}0 notes; block mode off$/m);
  // Block mode (decision 0069): on, and a settings file that can't be read.
  writeFileSync(join(b.project, ".magpie", "settings.json"), '{ "block_mode": true }');
  assert.match((await magpie(b, ["doctor"], { env: b.env })).out, /^ {2}project {2}.*\.magpie {2}0 notes; block mode on$/m);
  // This machine's hook runs with --inform-only, which never denies: block mode won't stop here.
  const hooks = (command: string) => JSON.stringify({ hooks: { PreToolUse: [{ matcher: "Bash|PowerShell|Monitor", hooks: [{ type: "command", command }] }] } });
  mkdirSync(join(b.home, ".claude"), { recursive: true });
  writeFileSync(join(b.home, ".claude", "settings.json"), hooks("repomagpie hook claude-code --inform-only"));
  assert.match((await magpie(b, ["doctor"], { env: b.env })).out, /^ {2}project {2}.*\.magpie {2}0 notes; block mode on; this machine's hook only informs, so it won't stop$/m);
  mkdirSync(join(b.home, ".cursor"), { recursive: true });
  writeFileSync(join(b.home, ".cursor", "hooks.json"), JSON.stringify({ version: 1, hooks: { beforeShellExecution: [{ command: "repomagpie hook cursor", timeout: 10 }] } }));
  assert.match((await magpie(b, ["doctor"], { env: b.env })).out, /^ {2}project {2}.*\.magpie {2}0 notes; block mode on; this machine's Claude Code hook only informs, so it won't stop there$/m, "Cursor's hook still stops");
  writeFileSync(join(b.project, ".magpie", "settings.json"), "{");
  const broken = (await magpie(b, ["doctor"], { env: b.env })).out;
  assert.match(broken, /^ {2}project {2}.*\.magpie {2}0 notes; block mode off \(its settings can't be read\)$/m);
  assert.match(broken, /^ {2}- The project journal's settings can't be read, so block mode is off: /m);
});

test("everything wired: no To do section", async () => {
  // A report without problems renders its closing line; core's tests cover how each problem arises.
  const { render } = await import("./doctor.ts");
  const out = render({ version: "0.2.0", node: { path: "/n", version: "24" }, platform: "linux", commands: [], skills: [], claude_code: CLAUDE_CODE, claude_plugin: NO_PLUGIN, hook: [], reminder: [], agent_hooks: [], agents: [], backups: [], journals: [], git_repository: false, problems: [], github: { connected: false, source: null } }, "/home/me");
  assert.ok(out.endsWith("Everything is wired.\n"));
  assert.ok(!out.includes("To do"));
  assert.match(out, /^Backups from setup\n {2}none$/m);
  // Not connected to GitHub is information, with the two ways to connect.
  assert.ok(out.includes([
    "GitHub: not connected, limited to 10 searches a minute.",
    "  Install the GitHub CLI (cli.github.com) and run gh auth login.",
    "  Or set GITHUB_TOKEN to a token before you start RepoMagpie.",
    "",
  ].join("\n")), out);
});

test("the Claude Code plugin: each settings entry, each installed version, and whether Claude Code runs it", async () => {
  const { render } = await import("./doctor.ts");
  const base = { version: "0.2.0", node: { path: "/n", version: "24" }, platform: "linux" as const, commands: [], skills: [], claude_code: CLAUDE_CODE, hook: [], reminder: [], agent_hooks: [], agents: [], backups: [], journals: [], git_repository: false, problems: [], github: { connected: false, source: null } };
  const user = { file: "/home/me/.claude/settings.json", scope: "user" as const, id: "repomagpie@repomagpie", enabled: true };
  const local = { file: "/work/app/.claude/settings.local.json", scope: "local" as const, id: "repomagpie@repomagpie", enabled: false };
  const installed = [{ id: "repomagpie@repomagpie", version: "0.3.0", path: "/home/me/.claude/plugins/cache/repomagpie/repomagpie/0.3.0" }];
  const section = (plugin: DoctorJson["claude_plugin"]) => render({ ...base, claude_plugin: plugin }, "/home/me").split("\n\n").find((block) => block.startsWith("Claude Code plugin"));
  assert.equal(section({ settings: [user], enabled: user, installed, active: true, setup: [], provides: null }), [
    "Claude Code plugin",
    "  ~/.claude/settings.json: repomagpie@repomagpie on",
    "  installed: repomagpie@repomagpie 0.3.0 (~/.claude/plugins/cache/repomagpie/repomagpie/0.3.0)",
    "  Claude Code runs repomagpie@repomagpie",
  ].join("\n"));
  assert.equal(section({ settings: [user, local], enabled: null, installed, active: false, setup: [], provides: null }), [
    "Claude Code plugin",
    "  ~/.claude/settings.json: repomagpie@repomagpie on",
    "  /work/app/.claude/settings.local.json: repomagpie@repomagpie off",
    "  installed: repomagpie@repomagpie 0.3.0 (~/.claude/plugins/cache/repomagpie/repomagpie/0.3.0)",
    "  off",
  ].join("\n"));
  assert.equal(section({ settings: [user], enabled: user, installed: [], active: false, setup: [], provides: null }), [
    "Claude Code plugin",
    "  ~/.claude/settings.json: repomagpie@repomagpie on",
    "  repomagpie@repomagpie is on but not installed here, so Claude Code doesn't run it",
  ].join("\n"));
  assert.equal(section(NO_PLUGIN), "Claude Code plugin\n  none");
});

test("the Claude Code plugin: a cached version no settings file names is a cached copy, not installed, and not off", async () => {
  const { render } = await import("./doctor.ts");
  const base = { version: "0.2.0", node: { path: "/n", version: "24" }, platform: "linux" as const, commands: [], skills: [], claude_code: CLAUDE_CODE, hook: [], reminder: [], agent_hooks: [], agents: [], backups: [], journals: [], git_repository: false, problems: [], github: { connected: false, source: null } };
  const cached = { id: "repomagpie@repomagpie-beta", version: "0.3.0-beta.1", path: "/home/me/.claude/plugins/cache/repomagpie-beta/repomagpie/0.3.0-beta.1" };
  const section = (plugin: DoctorJson["claude_plugin"]) => render({ ...base, claude_plugin: plugin }, "/home/me").split("\n\n").find((block) => block.startsWith("Claude Code plugin"));
  // After claude plugin uninstall: the settings entry is gone, the cache folder isn't.
  assert.equal(section({ settings: [], enabled: null, installed: [cached], active: false, setup: [], provides: null }), [
    "Claude Code plugin",
    "  cached copy: repomagpie@repomagpie-beta 0.3.0-beta.1 (~/.claude/plugins/cache/repomagpie-beta/repomagpie/0.3.0-beta.1), left by an uninstall or installed for another project",
  ].join("\n"));
  // Turned off, still installed: installed, then off. Another marketplace's cached copy beside it.
  const off = { file: "/home/me/.claude/settings.json", scope: "user" as const, id: "repomagpie@repomagpie", enabled: false };
  const kept = { id: "repomagpie@repomagpie", version: "0.3.0", path: "/home/me/.claude/plugins/cache/repomagpie/repomagpie/0.3.0" };
  assert.equal(section({ settings: [off], enabled: null, installed: [kept, cached], active: false, setup: [], provides: null }), [
    "Claude Code plugin",
    "  ~/.claude/settings.json: repomagpie@repomagpie off",
    "  installed: repomagpie@repomagpie 0.3.0 (~/.claude/plugins/cache/repomagpie/repomagpie/0.3.0)",
    "  cached copy: repomagpie@repomagpie-beta 0.3.0-beta.1 (~/.claude/plugins/cache/repomagpie-beta/repomagpie/0.3.0-beta.1), left by an uninstall or installed for another project",
    "  off",
  ].join("\n"));
});

// The plugin as Claude Code installs it from this repository's marketplace: its version in the
// cache with the package's own plugin.json, on (or off) in the user's settings.
function withPlugin(b: ReturnType<typeof box>, settings: object = {}, on = true) {
  const cache = join(b.home, ".claude", "plugins", "cache", "repomagpie", "repomagpie", "0.3.0");
  mkdirSync(join(cache, ".claude-plugin"), { recursive: true });
  writeFileSync(join(cache, ".claude-plugin", "plugin.json"), readFileSync(MANIFEST));
  writeFileSync(join(b.home, ".claude", "settings.json"), JSON.stringify({ enabledPlugins: { "repomagpie@repomagpie": on }, ...settings }));
}
const block = (out: string, heading: string) => out.split("\n\n").find((b) => b.startsWith(`${heading}\n`));
const FROM_PLUGIN = "from the plugin, version 0.3.0, code generation off, note tool off (turn it on in /plugin, repomagpie, Configure options)";

test("the plugin on, no setup entries: the hook and Claude Code's MCP server say the plugin brings them", async () => {
  const b = box();
  withPlugin(b);
  const out = (await magpie(b, ["doctor"], { env: b.env })).out;
  assert.equal(block(out, "Claude Code hook"), ["Claude Code hook", "  Claude Code version unknown (exec form needs 2.1.139 or later)", "  from the plugin repomagpie@repomagpie 0.3.0"].join("\n"));
  assert.ok(block(out, "MCP server in each agent")?.split("\n").includes(`  Claude Code   ${FROM_PLUGIN}`), out);
  // The switch as the user set it in /plugin or /config: Claude Code keeps it in the user's settings.
  withPlugin(b, { pluginConfigs: { "repomagpie@repomagpie": { options: { note_tool: true } } } });
  assert.match((await magpie(b, ["doctor"], { env: b.env })).out, /^ {2}Claude Code {3}from the plugin, version 0\.3\.0, code generation off, note tool on$/m);
  const json = JSON.parse((await magpie(b, ["doctor", "--json"], { env: b.env })).out);
  assert.deepEqual(json.claude_plugin.provides, { version: "0.3.0", code_generation_off: true, note_tool: true });
});

test("the plugin on with setup's entries: both are listed, and the double install's to-do stays", async () => {
  const b = box();
  const entry = join(b.root, "main.js");
  writeFileSync(entry, "");
  withPlugin(b, { hooks: { PreToolUse: [{ matcher: "Bash|PowerShell|Monitor", hooks: [{ type: "command", command: process.execPath, args: ["--disallow-code-generation-from-strings", entry, "hook", "claude-code"] }] }] } });
  writeFileSync(join(b.home, ".claude.json"), JSON.stringify({ mcpServers: { repomagpie: { command: process.execPath, args: ["--disallow-code-generation-from-strings", entry, "mcp"] } } }));
  const out = (await magpie(b, ["doctor"], { env: b.env })).out;
  const hook = block(out, "Claude Code hook")?.split("\n") ?? [];
  assert.equal(hook[2], "  from the plugin repomagpie@repomagpie 0.3.0");
  assert.match(hook[3], /^ {2}~[\\/]\.claude[\\/]settings\.json: .* hook claude-code {2}\(exec form, node started directly, code generation off\)$/);
  const mcp = block(out, "MCP server in each agent")?.split("\n") ?? [];
  const row = mcp.findIndex((line) => line.startsWith("  Claude Code   "));
  assert.match(mcp[row], /^ {2}Claude Code {3}registered: .*main\.js, .*code generation off$/);
  assert.equal(mcp[row + 1], `${" ".repeat(16)}also ${FROM_PLUGIN}`);
  assert.match(out, /^ {2}- RepoMagpie is set up twice in Claude Code: by its plugin \(repomagpie@repomagpie, /m);
});

test("the plugin off: the hook and Claude Code's MCP lines are as before, and provides is null", async () => {
  const b = box();
  withPlugin(b, {}, false);
  const out = (await magpie(b, ["doctor"], { env: b.env })).out;
  assert.equal(block(out, "Claude Code hook"), ["Claude Code hook", "  Claude Code version unknown (exec form needs 2.1.139 or later)", "  none"].join("\n"));
  assert.match(block(out, "MCP server in each agent") ?? "", /^ {2}Claude Code {3}found ~[\\/]\.claude only; no repomagpie entry in ~[\\/]\.claude\.json$/m);
  assert.ok(!out.includes("from the plugin"));
  assert.equal(JSON.parse((await magpie(b, ["doctor", "--json"], { env: b.env })).out).claude_plugin.provides, null);
});

test("GitHub connected: one line naming where the token comes from, never the token", async () => {
  const { render } = await import("./doctor.ts");
  const report = { version: "0.2.0", node: { path: "/n", version: "24" }, platform: "linux" as const, commands: [], skills: [], claude_code: CLAUDE_CODE, claude_plugin: NO_PLUGIN, hook: [], reminder: [], agent_hooks: [], agents: [], backups: [], journals: [], git_repository: false, problems: [] };
  assert.match(render({ ...report, github: { connected: true, source: "gh" } }, "/home/me"), /^GitHub: using your GitHub CLI login\n\nEverything is wired\.$/m);
  assert.match(render({ ...report, github: { connected: true, source: "GH_TOKEN" } }, "/home/me"), /^GitHub: using GH_TOKEN\n\n/m);
});

test("hooks in other agents: one line per agent, with the form, the flags and Codex's trust", async () => {
  const { render } = await import("./doctor.ts");
  const hook = (id: string, name: string, by: "command" | "folder" | null, entries: unknown[], off: string | null = null) =>
    ({ id, name, installed: by !== null, found: by && { by, path: `/home/me/.${id}` }, file: `/home/me/.${id}/hooks.json`, entries, off });
  const entry = { form: "setup", command: "x", node: "/n", entry: "/e", node_found: true, entry_found: true, flags: [], trust: null };
  const out = render({ version: "0.2.0", node: { path: "/n", version: "24" }, platform: "linux", commands: [], skills: [], claude_code: CLAUDE_CODE, claude_plugin: NO_PLUGIN, hook: [], reminder: [], agents: [], backups: [], journals: [], git_repository: false, problems: [], github: { connected: false, source: null },
    agent_hooks: [
      hook("codex", "Codex CLI", "command", [{ ...entry, trust: "not trusted" }]),
      hook("cursor", "Cursor", "command", [{ ...entry, flags: ["--inform-only"], entry_found: false }]),
      hook("gemini", "Gemini CLI", "folder", [], "Gemini CLI's hooks are turned off (hooksConfig.enabled is false in x); setup doesn't turn them on"),
      hook("antigravity", "Antigravity CLI", null, []),
      hook("copilot", "Copilot CLI", "command", [{ ...entry, form: "name", node_found: true }]),
    ] as DoctorJson["agent_hooks"] }, "/home/me");
  assert.ok(out.includes([
    "Hooks in other agents",
    "  Codex CLI        ~/.codex/hooks.json: node started directly, not trusted",
    "  Cursor           ~/.cursor/hooks.json: node started directly, a path is missing, --inform-only",
    "  Gemini CLI       none (found ~/.gemini only)  (Gemini CLI's hooks are turned off (hooksConfig.enabled is false in x))",
    "  Antigravity CLI  not installed",
    "  Copilot CLI      ~/.copilot/hooks.json: repomagpie through the shell",
    "",
  ].join("\n")), out);
});

test("backups from setup: each with its date, one word on tokens and deleting; still everything wired", async () => {
  const { render } = await import("./doctor.ts");
  const backups = [
    { path: "/home/me/.claude.json.repomagpie-backup-20261015-010147Z", date: "2026-10-15T01:01:47Z" },
    { path: "/home/me/.cursor/mcp.json.repomagpie-backup-20261015-020000Z", date: "2026-10-15T02:00:00Z" },
  ];
  const out = render({ version: "0.2.0", node: { path: "/n", version: "24" }, platform: "linux", commands: [], skills: [], claude_code: CLAUDE_CODE, claude_plugin: NO_PLUGIN, hook: [], reminder: [], agent_hooks: [], agents: [], backups, journals: [], git_repository: false, problems: [], github: { connected: false, source: null } }, "/home/me");
  assert.ok(out.includes([
    "Backups from setup",
    "  ~/.claude.json.repomagpie-backup-20261015-010147Z  2026-10-15 01:01 UTC",
    "  ~/.cursor/mcp.json.repomagpie-backup-20261015-020000Z  2026-10-15 02:00 UTC",
    "  Each is a whole copy of the file: those of ~/.claude.json can hold sign-in tokens and MCP servers' secrets. repomagpie setup --delete-backups deletes them, after asking; with --keep-latest it keeps the newest of each file.",
    "",
  ].join("\n")), out);
  assert.ok(out.endsWith("Everything is wired.\n"));
});
