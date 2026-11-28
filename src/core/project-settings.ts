// The project journal's settings file (decision 0069): .magpie/settings.json, committed with the
// notes, so a setting applies to the whole team after a pull. Its one field, block_mode, makes the
// hook stop, instead of ask, before an install of a package the project journal says to avoid. A
// missing file, or one without the field, is block mode off; so is a file that can't be read, which
// doctor names. The file is the repository's text (decision 0032): never read through a link, and
// at most 64 KB. Never prints.
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseJson, writeAtomically } from "./config-write.ts";
import { assertWritable, journalPathProblem } from "./note-cache.ts";

export const SETTINGS_FILE = "settings.json";
const SIZE_LIMIT = 64 * 1024; // the file holds one boolean

export type SettingsRead =
  | { state: "missing"; path: string; block_mode: false }
  | { state: "ok"; path: string; block_mode: boolean; settings: Record<string, unknown> }
  | { state: "unreadable"; path: string; block_mode: false; reason: string };

export function readProjectSettings(journal: string): SettingsRead {
  const path = join(journal, SETTINGS_FILE);
  const unreadable = (reason: string): SettingsRead => ({ state: "unreadable", path, block_mode: false, reason });
  let stats;
  try {
    stats = lstatSync(path);
  } catch {
    return { state: "missing", path, block_mode: false };
  }
  const problem = journalPathProblem(journal, path, false);
  if (problem) return unreadable(problem.message);
  if (!stats.isFile()) return unreadable(`${path} isn't a file`);
  if (stats.size > SIZE_LIMIT) return unreadable(`${path} is over 64 KB`);
  let value: unknown;
  try {
    value = parseJson(readFileSync(path, "utf8"));
  } catch (error) {
    return unreadable(`${path} isn't valid JSON (${(error as Error).message.split("\n")[0]})`);
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return unreadable(`${path} isn't a JSON object`);
  const settings = value as Record<string, unknown>;
  if (settings.block_mode !== undefined && typeof settings.block_mode !== "boolean") return unreadable(`block_mode in ${path} must be true or false`);
  return { state: "ok", path, block_mode: settings.block_mode === true, settings };
}

// Turns block mode on or off: the file whole or not at all, never through a link. Other fields in
// it are kept. A file that can't be read is left as it is: the error says why.
export function writeBlockMode(journal: string, on: boolean): SettingsRead {
  const read = readProjectSettings(journal);
  if (read.state === "unreadable") throw new Error(`Won't change ${read.path}: ${read.reason}. Fix or delete it first.`);
  assertWritable(journal, read.path, false);
  const settings = { ...(read.state === "ok" ? read.settings : {}), block_mode: on };
  writeAtomically(read.path, `${JSON.stringify(settings, null, 2)}\n`);
  return { state: "ok", path: read.path, block_mode: on, settings };
}
