// Turning a project's block mode on or off (decision 0069), for repomagpie init --block-mode and
// the app's Project view: block_mode in the project journal's settings.json. Only in a project
// journal that exists: block mode is a rule about its notes. Its own module, so the hook, which
// only reads the setting (project-settings.ts), never loads save.ts. Never prints.
import { existsSync } from "node:fs";
import type { Place } from "./journals.ts";
import type { Outcome } from "./outcome.ts";
import { readProjectSettings, writeBlockMode } from "./project-settings.ts";
import type { ProjectInfoJson } from "./repository.ts";
import { locateJournal } from "./save.ts";

export interface BlockModeJson {
  project_journal: string | null;
  file: string | null; // the settings file
  block_mode: boolean;
  error?: string;
}

// The Project view's document (GET /api/project): git's part (repository.ts), then block mode.
export interface ProjectJson extends ProjectInfoJson {
  block_mode: boolean | null; // null without a project journal
  settings_error: string | null; // why settings.json can't be read; block mode is then off
}

// Block mode as the Project view shows it: null before the project journal exists.
export function blockModeState(place: Place): Pick<ProjectJson, "block_mode" | "settings_error"> {
  const journal = projectJournal(place);
  if ("error" in journal) return { block_mode: null, settings_error: null };
  const read = readProjectSettings(journal.path);
  return { block_mode: read.block_mode, settings_error: read.state === "unreadable" ? read.reason : null };
}

export const NO_PROJECT_JOURNAL = "No project journal here yet. Turn on shared notes first: repomagpie ui → Project, or repomagpie note <name> \"<Verdict>\" --to project.";

// The project journal and its settings file, or why there is none to set.
function projectJournal(place: Place): { path: string } | { error: string } {
  const journal = locateJournal("project", place);
  if (journal.error) return { error: journal.error };
  return existsSync(journal.path) ? { path: journal.path } : { error: NO_PROJECT_JOURNAL };
}

export function setBlockMode(place: Place, on: boolean): { outcome: Outcome; document: BlockModeJson } {
  const journal = projectJournal(place);
  if ("error" in journal) return { outcome: "usage", document: { project_journal: null, file: null, block_mode: false, error: journal.error } };
  try {
    const written = writeBlockMode(journal.path, on);
    return { outcome: "ok", document: { project_journal: journal.path, file: written.path, block_mode: on } };
  } catch (error) {
    const read = readProjectSettings(journal.path);
    return { outcome: "failed", document: { project_journal: journal.path, file: read.path, block_mode: read.block_mode, error: (error as Error).message } };
  }
}
