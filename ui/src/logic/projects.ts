// The project switcher's words (decision 0070, docs/ui.md §7): each recent project's name and what
// is under it, and the line about unsaved changes a switch discards.
import type { RecentProject } from "../../../src/core/recent-projects.ts";

// The repository's name once the Project view has read it from git; before, the folder's name.
export function projectName(project: RecentProject): string {
  return project.name ?? project.path.split(/[\\/]/).filter(Boolean).pop() ?? project.path;
}

// After the name: "Current", "not found", the host, "no remote", or nothing before git was read.
export function projectState(project: RecentProject & { found: boolean; current: boolean }): string {
  if (!project.found) return "not found";
  if (project.current) return "Current";
  return project.name === null ? "" : project.host ?? "no remote";
}

// The unsaved forms of the project's notes, which a switch discards (their keys start with the journal).
export const projectDrafts = (keys: Iterable<string>): number => [...keys].filter((key) => key.startsWith("project ")).length;

export function unsavedLine(count: number): string | null {
  if (!count) return null;
  return `Switching discards your unsaved changes to ${count === 1 ? "1 shared note" : `${count} shared notes`}.`;
}
