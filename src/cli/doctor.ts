// repomagpie doctor (decision 0035): the human output of core's runDoctor. Read-only, and exits 0
// whatever it finds, so its output can always go into a bug report.
import type { PluginProvides } from "../core/claude-plugin.ts";
import { runDoctor, type AgentHookEntry, type AgentReport, type DoctorJson } from "../core/doctor.ts";
import type { Platform } from "../core/agents.ts";
import { CONNECT_STEPS, connectionText } from "../core/github-connection.ts";
import { clean, cleanAll } from "../core/text.ts";
import { packageVersion } from "../core/version.ts";
import { contextOf, type GlobalOptions } from "./context.ts";
import type { Io } from "./program.ts";

export async function doctorCommand(options: GlobalOptions, io: Io): Promise<number> {
  const { fetch: _fetch, today: _today, ...place } = contextOf(io, options);
  const report = runDoctor({ ...place, platform: process.platform as Platform, version: packageVersion(), node: { path: process.execPath, version: process.versions.node } });
  // Strings from config files and journals get markers for hidden characters, in --json too (decision 0032, rule 1).
  if (options.json) io.out(`${JSON.stringify(cleanAll(report))}\n`);
  else io.out(render(report, io.home));
  return 0;
}

// Sections in the order they are wired: the commands, the skill, the Claude Code plugin and hook, the other
// agents' hooks, each agent's MCP server, the journals; then what to do. Every line is cleaned (paths and commands come from other files).
export function render(r: DoctorJson, home: string): string {
  const tilde = (path: string) => (home && path.startsWith(home) ? `~${path.slice(home.length)}` : path);
  const lines = [`RepoMagpie ${r.version}, Node.js ${r.node.version} (${tilde(r.node.path)})`, ""];

  lines.push("Commands on PATH (the first one runs)");
  for (const { name, found } of r.commands) {
    if (!found.length) lines.push(`  ${name.padEnd(10)}  not found`);
    for (const [i, c] of found.entries()) {
      const what = c.ours ? `RepoMagpie ${c.version}` : c.package ? `another program: ${c.package} ${c.version}` : "another program";
      lines.push(`  ${(i ? "" : name).padEnd(10)}  ${tilde(c.path)}  ${what}`);
    }
  }

  lines.push("", "Skill");
  if (!r.skills.length) lines.push("  not installed");
  for (const s of r.skills) lines.push(`  ${tilde(s.path)}  ${s.version ? `version ${s.version}` : "version unknown"}${s.link ? `  (a link to ${tilde(s.link)})` : ""}`);

  // Decision 0063: where it is turned on or off, what is installed, and whether Claude Code runs it.
  const p = r.claude_plugin;
  lines.push("", "Claude Code plugin");
  if (!p.settings.length && !p.installed.length) lines.push("  none");
  for (const s of p.settings) lines.push(`  ${tilde(s.file)}: ${s.id} ${s.enabled ? "on" : "off"}`);
  // A cached version no settings file read here names: Claude Code's uninstall leaves the folder
  // (manual check, 2026-11-13), and a project-scope install for another folder looks the same.
  const named = new Set(p.settings.map((s) => s.id));
  for (const i of p.installed) {
    const where = `${i.id} ${i.version} (${tilde(i.path)})`;
    lines.push(named.has(i.id) ? `  installed: ${where}` : `  cached copy: ${where}, left by an uninstall or installed for another project`);
  }
  if (p.enabled) lines.push(p.active ? `  Claude Code runs ${p.enabled.id}` : `  ${p.enabled.id} is on but not installed here, so Claude Code doesn't run it`);
  else if (p.settings.length) lines.push("  off");

  lines.push("", "Claude Code hook");
  lines.push(`  Claude Code ${r.claude_code.version ?? "version unknown"} (exec form needs ${r.claude_code.exec_form_minimum} or later)`);
  // The plugin's hook is in no settings file; it runs beside any entry listed below.
  if (p.provides && p.enabled) lines.push(`  from the plugin ${p.enabled.id}${p.provides.version ? ` ${p.provides.version}` : ""}`);
  else if (!r.hook.some((h) => h.entries.length)) lines.push("  none");
  for (const h of r.hook) {
    for (const e of h.entries) {
      const shown = [e.command, ...(e.args ?? [])].map((part) => tilde(part)).join(" ");
      const note = e.form === "old" ? "  (shell form, the old name)" : e.form === "exec" ? `  (exec form, node started directly${e.node_found && e.entry_found ? "" : "; a path is missing"}${e.code_generation_off ? ", code generation off" : ""})` : "  (shell form)";
      lines.push(`  ${tilde(h.file)}: ${shown}${note}`);
    }
    if (h.error) lines.push(`  ${tilde(h.file)}: can't be read: ${h.error}`);
  }

  // Opt-in (decision 0042): off is information, not a to-do.
  lines.push("", "Claude Code Stop reminder");
  if (!r.reminder.length) lines.push("  off (repomagpie setup --capture-reminder turns it on)");
  for (const e of r.reminder) lines.push(`  on: ${[e.command, ...(e.args ?? [])].map((part) => tilde(part)).join(" ")}${e.form === "exec" && !(e.node_found && e.entry_found) ? "  (a path is missing)" : ""}`);

  lines.push("", "Hooks in other agents");
  for (const h of r.agent_hooks) {
    const off = h.off ? `  (${h.off.split(";")[0]})` : "";
    if (h.error) lines.push(`  ${h.name.padEnd(15)}  can't read ${tilde(h.file)}: ${h.error}`);
    else if (!h.entries.length) lines.push(`  ${h.name.padEnd(15)}  ${!h.found ? "not installed" : h.found.by === "folder" ? `none (found ${tilde(h.found.path)} only)` : "none"}${off}`);
    for (const e of h.entries) lines.push(`  ${h.name.padEnd(15)}  ${tilde(h.file)}: ${agentHookLine(e)}${off}`);
  }

  lines.push("", "MCP server in each agent");
  for (const a of r.agents) {
    // Claude Code's server from the plugin: the agent's row when setup left no entry there, a second
    // row under setup's entry when it did (the double install's to-do says so).
    const plugin = a.id === "claude-code" && p.provides ? pluginServerLine(p.provides) : null;
    if (plugin && !a.mcp && !a.error) lines.push(`  ${a.name.padEnd(12)}  ${plugin}`);
    else lines.push(`  ${a.name.padEnd(12)}  ${agentLine(a, tilde)}`, ...(plugin ? [`  ${"".padEnd(12)}  also ${plugin}`] : []));
  }

  // Information, not a to-do: the first backup is the file as it was before setup, so only the user
  // decides when to delete them.
  lines.push("", "Backups from setup");
  if (!r.backups.length) lines.push("  none");
  for (const b of r.backups) lines.push(`  ${tilde(b.path)}  ${b.date.slice(0, 10)} ${b.date.slice(11, 16)} UTC`);
  if (r.backups.length) lines.push(`  Each is a whole copy of the file: those of ~${r.platform === "win32" ? "\\" : "/"}.claude.json can hold sign-in tokens and MCP servers' secrets. repomagpie setup --delete-backups deletes them, after asking; with --keep-latest it keeps the newest of each file.`);

  lines.push("", "Journals");
  for (const j of r.journals) {
    const block = j.block_mode === undefined ? "" : `; block mode ${j.block_mode ? `on${informOnlyNote(r, j.inform_only_hooks ?? [])}` : j.settings_error ? "off (its settings can't be read)" : "off"}`;
    const state = j.exists ? `${j.notes} ${j.notes === 1 ? "note" : "notes"}${j.skipped.length ? `, ${j.skipped.length} skipped` : ""}${j.unreadable.length ? `, ${j.unreadable.length} unreadable` : ""}${block}` : "doesn't exist yet";
    lines.push(`  ${j.scope.padEnd(8)}  ${tilde(j.path)}  ${state}`);
    for (const s of j.skipped) lines.push(`            skipped: ${s}`);
    for (const u of j.unreadable) lines.push(`            unreadable: ${u}`);
    for (const u of j.unknown_domains) lines.push(`            unknown domain: ${u.file}: ${u.values.join(", ")}`);
  }
  // Information, not a to-do: a project journal is a choice to share notes through git.
  if (!r.journals.some((j) => j.scope === "project")) lines.push(`  project   none here; ${r.git_repository ? "turn on shared notes in repomagpie ui (Project) or with repomagpie note <x> --to project" : "outside a git repository, use --project <path>"}`);

  // Information, not a to-do: the same line as on Discover and Import.
  lines.push("", connectionText(r.github.source));
  if (!r.github.connected) lines.push(...CONNECT_STEPS.slice(0, 2).map((step) => `  ${step}`));

  lines.push("");
  if (r.problems.length) lines.push("To do", ...r.problems.map((p) => `  - ${p}`));
  else lines.push("Everything is wired.");
  return `${lines.map((line) => clean(line)).join("\n")}\n`;
}

// Block mode on, but this machine's hook runs with --inform-only (decision 0069): it won't stop.
// When only some of the agents with a hook here inform only, name them.
function informOnlyNote(r: DoctorJson, ids: string[]): string {
  if (!ids.length) return "";
  const hooked = [...(r.hook.some((f) => f.entries.length) || r.claude_plugin.active ? ["claude-code"] : []), ...r.agent_hooks.filter((h) => h.entries.length).map((h) => h.id)];
  if (hooked.every((id) => ids.includes(id))) return "; this machine's hook only informs, so it won't stop";
  const names = ids.map((id) => r.agent_hooks.find((h) => h.id === id)?.name ?? "Claude Code");
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `; this machine's ${list} hook only informs, so it won't stop there`;
}

function agentHookLine(e: AgentHookEntry): string {
  const parts = [e.form === "setup" ? `node started directly${e.node_found && e.entry_found ? "" : ", a path is missing"}`
    : e.form === "name" ? `repomagpie through the shell${e.node_found ? "" : ", not found"}` : "runs RepoMagpie another way"];
  if (e.flags.length) parts.push(e.flags.join(" "));
  if (e.trust) parts.push(e.trust);
  return parts.join(", ");
}

// The note tool's switch is off by default (decision 0065); unknown when the files can't tell.
function pluginServerLine(p: PluginProvides): string {
  const parts = ["from the plugin"];
  if (p.version) parts.push(`version ${p.version}`);
  if (p.code_generation_off !== null) parts.push(p.code_generation_off ? "code generation off" : "code generation NOT off");
  parts.push(p.note_tool === null ? "note tool: set in /plugin" : p.note_tool ? "note tool on" : "note tool off (turn it on in /plugin, repomagpie, Configure options)");
  return parts.join(", ");
}

function agentLine(a: AgentReport, tilde: (path: string) => string): string {
  if (a.error) return `can't read ${tilde(a.config)}: ${a.error}`;
  // Found by its folder only: setup doesn't choose it, so it isn't called installed.
  const state = a.found?.by === "folder" ? `found ${tilde(a.found.path)} only` : "installed";
  // Antigravity lists the servers from its own cache (docs/agents.md).
  if (!a.mcp && a.installed && a.id === "antigravity") return `${state}; no repomagpie entry in ${tilde(a.config)} (a removed entry can stay listed until ~/.gemini/antigravity-cli/mcp/ is cleared)`;
  if (!a.mcp) return a.installed ? `${state}; no repomagpie entry in ${tilde(a.config)}` : "not installed";
  const m = a.mcp;
  const parts = [`${tilde(m.command ?? "(no command)")}${m.node_found ? "" : " (missing)"}`];
  if (m.entry) parts.push(`${tilde(m.entry)}${m.entry_found ? "" : " (missing)"}`);
  if (m.version) parts.push(`version ${m.version}`);
  parts.push(m.code_generation_off ? "code generation off" : "code generation NOT off");
  if (m.allow_write) parts.push("note tool on");
  return `${a.installed ? "" : "not installed, but "}registered: ${parts.join(", ")}`;
}
