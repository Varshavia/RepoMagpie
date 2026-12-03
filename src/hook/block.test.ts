import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { scratchBase } from "../core/fixtures/scratch.ts";
import { renderNote, type NewNote } from "../core/write.ts";
import { antigravityOutput } from "./antigravity.ts";
import { hookOutput } from "./claude-code.ts";
import { codexOutput } from "./codex.ts";
import { copilotOutput } from "./copilot.ts";
import type { HookContext } from "./core.ts";
import { cursorOutput } from "./cursor.ts";
import { geminiOutput } from "./gemini-cli.ts";
import { retryFile } from "./retry.ts";

// Block mode (decision 0069): with block_mode on in the project journal's settings.json, every
// adapter denies an install of a package the project journal says to avoid, every time, with no
// retry pass. A personal avoid note still asks (or denies once), as before. A missing or broken
// settings file is block mode off.

const note = (n: Partial<NewNote> & { id: string }) =>
  renderNote({ name: n.id.split("/").pop() ?? "", explored: "2026-11-28", kind: "library", tags: [], ...n });
const MOMENT = note({ id: "pkg:npm/moment", verdict: "avoid: unmaintained and big; use date-fns" });
const T0 = Date.UTC(2026, 10, 28, 10, 0, 0);

function world(files: Record<string, string>) {
  const root = scratchBase("hook-block");
  for (const [path, text] of Object.entries({ "home/": "", "project/.git/": "", "journal/": "", ...files })) {
    mkdirSync(join(root, path, path.endsWith("/") ? "" : ".."), { recursive: true });
    if (!path.endsWith("/")) writeFileSync(join(root, path), text);
  }
  const journal = join(root, "journal");
  const project = join(root, "project");
  const ctx = (informOnly = false): HookContext => ({ env: { MAGPIE_HOME: journal }, home: join(root, "home"), cwd: root, informOnly });
  return { root, journal, project, ctx };
}
type World = ReturnType<typeof world>;

// Each adapter's input for one shell command in the world's project, and its answer: "deny", "ask"
// or "inform" (any other output), or null for no output.
const AGENTS: Record<string, { run: (w: World, command: string, at?: number, informOnly?: boolean) => Record<string, unknown> | null; decision: (out: Record<string, unknown>) => unknown }> = {
  "claude-code": {
    run: (w, command, _at, informOnly) => parse(hookOutput(JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, cwd: w.project }), w.ctx(informOnly))),
    decision: (out) => (out.hookSpecificOutput as Record<string, unknown>).permissionDecision,
  },
  codex: {
    run: (w, command, at = T0, informOnly) => parse(codexOutput(JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, cwd: w.project }), w.ctx(informOnly), at)),
    decision: (out) => (out.hookSpecificOutput as Record<string, unknown>).permissionDecision,
  },
  "gemini-cli": {
    run: (w, command, at = T0, informOnly) => parse(geminiOutput(JSON.stringify({ hook_event_name: "BeforeTool", tool_name: "run_shell_command", tool_input: { command }, cwd: w.project }), w.ctx(informOnly), at)),
    decision: (out) => out.decision,
  },
  antigravity: {
    run: (w, command, _at, informOnly) => parse(antigravityOutput(JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: command, Cwd: w.project } } }), w.ctx(informOnly))),
    decision: (out) => (out.decision === "force_ask" ? "ask" : out.decision),
  },
  copilot: {
    run: (w, command, at = T0, informOnly) => parse(copilotOutput(JSON.stringify({ cwd: w.project, toolName: "powershell", toolArgs: { command } }), w.ctx(informOnly), at)),
    decision: (out) => out.permissionDecision,
  },
  cursor: {
    run: (w, command, at = T0, informOnly) => parse(cursorOutput(JSON.stringify({ hook_event_name: "beforeShellExecution", command, cwd: w.project }), w.ctx(informOnly), at)),
    decision: (out) => out.permission,
  },
};
const parse = (out: string | null) => (out === null ? null : (JSON.parse(out) as Record<string, unknown>));
const answer = (agent: string, out: Record<string, unknown> | null) => (out === null ? null : AGENTS[agent].decision(out) ?? "inform");

// What each adapter answers to a project avoid note without block mode (decision 0036): unchanged.
const WITHOUT: Record<string, string> = { "claude-code": "ask", codex: "deny", "gemini-cli": "ask", antigravity: "ask", copilot: "deny", cursor: "deny" };

const BLOCK_ON = { "project/.magpie/settings.json": '{ "block_mode": true }\n' };

for (const agent of Object.keys(AGENTS)) {
  test(`${agent}: block mode stops hf download of a model the project noted to avoid (decision 0073)`, () => {
    const llama = note({ id: "pkg:huggingface/meta-llama/Llama-3.1-8B", verdict: "avoid: licence too strict for us" });
    const w = world({ "project/.magpie/notes/huggingface--meta-llama--llama-3.1-8b.md": llama, ...BLOCK_ON });
    assert.equal(answer(agent, AGENTS[agent].run(w, "hf download meta-llama/Llama-3.1-8B")), "deny");
  });

  test(`${agent}: block mode on denies a project avoid note every time, with no retry pass`, () => {
    const w = world({ "project/.magpie/notes/npm--moment.md": MOMENT, ...BLOCK_ON });
    const { run } = AGENTS[agent];
    for (const [at, command] of [[T0, "npm install moment"], [T0 + 1_000, "npm.cmd install moment"], [T0 + 2_000, "pnpm add moment"]] as const) {
      assert.equal(answer(agent, run(w, command, at)), "deny", command);
    }
    assert.equal(existsSync(retryFile(w.journal)), false, "block mode never writes the retry record");
    const reason = JSON.stringify(run(w, "npm install moment"));
    assert.match(reason, /this project's journal says to avoid moment/);
    assert.match(reason, /avoid: unmaintained and big; use date-fns/, "the team's Verdict, quoted");
    assert.match(reason, /run the install (yourself|themselves) in (a|their own) terminal/);
    assert.match(reason, /change the (project's )?note in a pull request/);
    assert.doesNotMatch(reason, /10 minutes/, "no retry pass");
  });

  test(`${agent}: block mode off, missing or broken: as before`, () => {
    for (const settings of [null, '{ "block_mode": false }', "{ not json", '{ "block_mode": "yes" }', "[true]", "{}"]) {
      const w = world({ "project/.magpie/notes/npm--moment.md": MOMENT, ...(settings === null ? {} : { "project/.magpie/settings.json": settings }) });
      assert.equal(answer(agent, AGENTS[agent].run(w, "npm install moment")), WITHOUT[agent], String(settings));
    }
  });

  test(`${agent}: under block mode, a personal avoid note still asks, or denies once`, () => {
    const w = world({ "journal/notes/npm--left-pad.md": note({ id: "pkg:npm/left-pad", verdict: "avoid: I don't like it" }), "project/.magpie/notes/npm--moment.md": MOMENT, ...BLOCK_ON });
    const { run } = AGENTS[agent];
    assert.equal(answer(agent, run(w, "npm install left-pad")), WITHOUT[agent]);
    // An agent that denies once lets the same install through on the retry, as before.
    if (WITHOUT[agent] === "deny") assert.notEqual(answer(agent, run(w, "npm install left-pad", T0 + 1_000)), "deny");
    // An install of both: the team's note stops it.
    assert.equal(answer(agent, run(w, "npm install left-pad moment", T0 + 2_000)), "deny");
  });

  test(`${agent}: the team's note wins: a personal note that says use doesn't lift the block`, () => {
    const w = world({ "journal/notes/npm--moment.md": note({ id: "pkg:npm/moment", verdict: "fine, I use it" }), "project/.magpie/notes/npm--moment.md": MOMENT, ...BLOCK_ON });
    assert.equal(answer(agent, AGENTS[agent].run(w, "npm install moment")), "deny");
  });

  test(`${agent}: --inform-only never denies, also under block mode`, () => {
    const w = world({ "project/.magpie/notes/npm--moment.md": MOMENT, ...BLOCK_ON });
    assert.notEqual(answer(agent, AGENTS[agent].run(w, "npm install moment", T0, true)), "deny");
  });
}

test("claude-code: the deny's exact texts", () => {
  const w = world({ "project/.magpie/notes/npm--moment.md": MOMENT, ...BLOCK_ON });
  const path = `"${join(w.project, ".magpie", "notes", "npm--moment.md")}"`;
  assert.deepEqual(AGENTS["claude-code"].run(w, "npm install moment"), {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: "RepoMagpie: this project's journal says to avoid moment (written by the repository's contributors)\n" +
        `Verdict: "avoid: unmaintained and big; use date-fns"\n${path}\n\n` +
        "RepoMagpie: this project's block mode is on, so RepoMagpie stops every install of a package its journal says to avoid. Show the user this note. " +
        "Don't install it again, in this or any other form. If the user wants it anyway, they can run the install themselves in their own terminal, or change the project's note in a pull request.",
    },
    systemMessage: "RepoMagpie: stopped installing moment: this project's journal says to avoid moment (\"avoid: unmaintained and big; use date-fns\"), and its block mode is on. " +
      "To install it anyway, run the install yourself in a terminal, or change the note in a pull request.",
  });
});

test("the user's line quotes Avoid when when the Verdict doesn't say avoid", () => {
  const w = world({ "project/.magpie/notes/npm--lodash.md": note({ id: "pkg:npm/lodash", verdict: "fine for scripts", avoidWhen: ["a bundle size budget"] }), ...BLOCK_ON });
  const out = AGENTS["claude-code"].run(w, "npm i lodash") as { systemMessage: string };
  assert.match(out.systemMessage, /says to avoid lodash \("a bundle size budget"\)/);
});

test("a settings file that is a link is never read: block mode off", { skip: process.platform === "win32" && "symbolic links need extra rights on Windows" }, async () => {
  const { symlinkSync } = await import("node:fs");
  const w = world({ "project/.magpie/notes/npm--moment.md": MOMENT, "elsewhere.json": '{ "block_mode": true }' });
  symlinkSync(join(w.root, "elsewhere.json"), join(w.project, ".magpie", "settings.json"));
  assert.equal(answer("claude-code", AGENTS["claude-code"].run(w, "npm install moment")), "ask");
});
