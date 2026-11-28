// The Project view's words for the repository (docs/ui.md §7): the button that turns shared notes
// on, and the identity line. RepoMagpie never creates a project: the repository exists, and shared
// notes are a .magpie/ folder in it.
import type { ProjectInfoJson, Repository } from "../../../src/core/repository.ts";

// "for owner/repo" with a remote; "for this repository" without one, or before git has answered.
export function turnOnLabel(repository: Repository | null): string {
  return `Turn on shared notes for ${repository?.host ? repository.name : "this repository"}`;
}

// Under the turn-on sentence when the branch tracks a remote one (docs/teams.md): a teammate's
// .magpie/ there would collide with this one on the next pull. Read from local git; nothing fetched.
export function pullFirstLine(info: ProjectInfoJson | null): string | null {
  return info?.upstream ? "If a teammate may have turned them on already, pull first." : null;
}

// After the name: the host, or that there is no remote.
export const hostLabel = (repository: Repository) => repository.host ?? "no remote";

// Under the block mode switch (decision 0069): what it does now, or why it is off when the settings
// file can't be read.
export function blockModeHelp(on: boolean, settingsError: string | null): string {
  if (settingsError) return "Off: .magpie/settings.json can't be read. Fix it, or delete it and turn block mode on here.";
  return on
    ? "On: when an agent installs a package this journal says to avoid, RepoMagpie stops it instead of asking. Where an agent has no hook, nothing stops it; repomagpie check catches it in CI."
    : "Off: RepoMagpie asks before an agent installs a package this journal says to avoid. Turn it on to stop the install instead.";
}

// After a change, until the next one.
export const blockModeSaved = (on: boolean) => `Block mode is ${on ? "on" : "off"}. Commit .magpie/settings.json so it applies to your team.`;
