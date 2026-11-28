// repomagpie check (spec §2, decision 0069): one line per package a manifest adds that the project
// journal says to avoid, then the count. Exit 0: none; 1: at least one; 2: a usage or read error.
// Under GitHub Actions, also an ::error line for each, so it shows on the pull request's diff.
import { runCheck, type CheckFinding, type CheckJson } from "../core/check.ts";
import { exitCode } from "../core/outcome.ts";
import { quote } from "../core/text.ts";
import { contextOf, plainIo, type GlobalOptions } from "./context.ts";
import type { Io } from "./program.ts";

export interface CheckOptions extends GlobalOptions {
  base?: string;
}

export async function checkCommand(options: CheckOptions, terminal: Io): Promise<number> {
  const io = plainIo(terminal);
  const run = runCheck(contextOf(io, options), options.base);
  const doc = run.document;
  if (options.json) {
    io.out(`${JSON.stringify(doc)}\n`);
    return exitCode(run.outcome);
  }
  if (doc.error) {
    io.err(`repomagpie check: ${doc.error}\n`);
    return exitCode(run.outcome);
  }
  for (const finding of doc.findings) io.out(`${finding.name} in ${finding.manifest}: ${why(finding)}\n`);
  io.out(`${summary(doc)}\n`);
  if (io.env.GITHUB_ACTIONS === "true") {
    for (const finding of doc.findings) io.out(`::error file=${property(finding.manifest)},title=RepoMagpie::${data(`${finding.name}: ${why(finding)}`)}\n`);
  }
  return exitCode(run.outcome);
}

// The team's own words, quoted: note text is data (decision 0032).
function why(f: CheckFinding): string {
  const words = [f.verdict === null ? null : `Verdict: ${quote(f.verdict)}`, f.avoid_when.length ? `Avoid when: ${quote(f.avoid_when.join("; "))}` : null];
  return `the project journal says to avoid it. ${words.filter(Boolean).join(". ")}`;
}

function summary(doc: CheckJson): string {
  const where = doc.base === null ? "in the manifests" : `added since ${doc.base}`;
  if (!doc.checked) return `No package ${where}.`;
  const n = doc.findings.length;
  return `${n ? n : "No"} ${n === 1 ? "package" : "packages"} the project journal says to avoid, of ${doc.checked} ${where}.`;
}

// A workflow command's escapes (GitHub's toolkit, command.ts): % and line breaks in the message; in
// a property also : and , so note text can't end it early or start another command.
const data = (text: string) => text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const property = (text: string) => data(text).replace(/:/g, "%3A").replace(/,/g, "%2C");
