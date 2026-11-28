// What every adapter says when a project's block mode stops an install (decision 0069): the deny
// reason for the agent and the line for the user. Block mode never hands out the retry pass of
// decision 0036. The way past is explicit and the user's: run the install in their own terminal, or
// change the team's note in a pull request. Nothing here tells the agent a way around the stop.
import { verdictSaysAvoid, type RecallMatch } from "../core/recall.ts";
import { CAPS, clean, cut, quote } from "../core/text.ts";
import { packageName, reasonBlocks, shortList, type Limits, type Recalled } from "./core.ts";

const WORDS_CAP = 150; // one note's words in the user's line

// For the agent: the notes as in a prompt, then the hook's own words, which always fit.
export function blockReason(r: Recalled, limits: Limits): string {
  const several = r.blocked.length > 1;
  const it = several ? "them" : "it";
  const advice = `RepoMagpie: this project's block mode is on, so RepoMagpie stops every install of a package its journal says to avoid. Show the user ${several ? "these notes" : "this note"}. ` +
    `Don't install ${it} again, in this or any other form. If the user wants ${it} anyway, they can run the install themselves in their own terminal, or change the project's note in a pull request.`;
  const tail = [r.unchecked, advice].filter(Boolean).join("\n\n");
  return `${reasonBlocks(r, { pack: limits.pack, cap: limits.cap - tail.length - 2 })}\n\n${tail}`;
}

// For the user: what was stopped, the team's words, and how to go ahead on purpose.
export function blockedLine(r: Recalled): string {
  const names = shortList(r.blocked.map((m) => cut(clean(m.query), CAPS.name)));
  const why = shortList(r.blocked.map((m) => `${packageName(m)} (${words(m)})`), "; ");
  const it = r.blocked.length > 1 ? "them" : "it";
  return `RepoMagpie: stopped installing ${names}: this project's journal says to avoid ${why}, and its block mode is on. ` +
    `To install ${it} anyway, run the install yourself in a terminal, or change the note in a pull request.`;
}

// The team's words, quoted: the Verdict when it says avoid, else Avoid when, which then does.
const words = (m: RecallMatch) =>
  quote(cut(clean(verdictSaysAvoid(m.verdict) || !m.avoid_when.length ? m.verdict ?? "" : m.avoid_when.join("; ")), WORDS_CAP));
