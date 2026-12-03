// The shared JSON documents (spec §2, "Shared JSON documents"; decision 0023): Settings, Tag list,
// Note list, Graph, Note and Note preview, and the edit of one note. The local app's API returns them as
// they are. Notes are found only by their id, or by a file name equal to one in the journal's
// notes/ listing: no request text is ever joined to a path. Never prints.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import { noteDomains } from "./domains.ts";
import { editNote, noteVersion } from "./edit.ts";
import { githubAuth, type GitHubAuth } from "./github-auth.ts";
import type { GitHubSource } from "./github-connection.ts";
import { graphData, type GraphData } from "./graph.ts";
import { manifestTypes, type PackageType, type SubjectType } from "./identity.ts";
import { appendTags, createJournal, findManifests, gitRoot, journalTagList, listNotes, readTagList, STARTER_TAGS, type Place } from "./journals.ts";
import { linkEntries, linkIndex, type Backlink, type Link, type LinkEntries } from "./links.ts";
import { readableId, readNote, starredOf, stripComments } from "./note.ts";
import { assertWritable, isRecord, isTextOrNull, isTexts, journalPathProblem, noteEntries, noteSignature } from "./note-cache.ts";
import type { Outcome } from "./outcome.ts";
import { knownTags, locateJournal, resolveInput, saveItem, type Context, type Journal } from "./save.ts";
import { rankTopics } from "./topic-tags.ts";
import { packageVersion } from "./version.ts";

type Scope = Journal["scope"];
type Result<T> = { outcome: Outcome; document: T };

const SCOPES: readonly string[] = ["personal", "project"];

// --- Settings ---

export interface SettingsJson {
  version: string;
  home: string; // the home directory, so the app can show paths under it with ~
  journals: { personal: { path: string; exists: boolean }; project: { path: string; exists: boolean } | null };
  github_token_set: boolean; // a token from any source (decision 0053)
  github_source: GitHubSource | null; // where it came from; never the token
  manifest_types: PackageType[]; // the package types the project's nearest manifests imply (decision 0058); [] for none
}

export function settingsDocument(place: Place & { github?: () => GitHubAuth }): SettingsJson {
  const personal = locateJournal("personal", place);
  const github = githubAuth(place);
  const project = locateJournal("project", place);
  return {
    version: packageVersion(),
    home: place.home,
    journals: {
      personal: { path: personal.path, exists: existsSync(personal.path) },
      project: project.error ? null : { path: project.path, exists: existsSync(project.path) },
    },
    github_token_set: Boolean(github.token),
    github_source: github.source,
    manifest_types: manifestTypes(findManifests(place.cwd)),
  };
}

// --- Starting the project journal ---

export interface StartProjectJson {
  path: string | null;
  created: boolean; // false when it was already there
  error?: string;
}

// "Turn on shared notes" (the app's Project view): what `note --to project` creates on its
// first write (.magpie/, notes/, tags.md, .gitignore), without a note. Only in a git repository, and
// only at or under its root (decision 0051); never through a link.
export function startProjectJournal(place: Place): Result<StartProjectJson> {
  const root = gitRoot(place.cwd, place.home);
  const fail = (error: string, path: string | null = null): Result<StartProjectJson> => ({ outcome: "failed", document: { path, created: false, error } });
  if (!root) return fail("This folder isn't in a git repository, so there is no project to share a journal with. Start repomagpie ui inside a git project.");
  const journal = locateJournal("project", place);
  if (journal.error) return fail(journal.error, journal.path);
  if (!isInside(journal.path, root)) return fail(`${journal.path} is outside this repository (${root}), so it can't be its journal.`, journal.path);
  try {
    return { outcome: "ok", document: { path: journal.path, created: createJournal(journal.path, "project") } };
  } catch (error) {
    return fail(`Couldn't create ${journal.path}: ${(error as Error).message}`, journal.path);
  }
}

const isInside = (path: string, root: string) => {
  const rel = relative(root, path);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
};

// --- Tag list ---

export interface TagListJson {
  journal: Scope;
  tags: string[];
  exists: boolean; // whether the journal has its tags.md
  error?: string;
}

export function tagListDocument(scope: Scope, place: Place): Result<TagListJson> {
  const journal = locateJournal(scope, place);
  if (journal.error) return { outcome: "failed", document: { journal: scope, tags: [], exists: false, error: journal.error } };
  return { outcome: "ok", document: { journal: scope, tags: journalTagList(journal.path), exists: existsSync(join(journal.path, "tags.md")) } };
}

// "Create tag list" in the app: the starter list, written to a journal without tags.md, only on the
// user's click (spec §3, schema rule 5). An existing tags.md is never overwritten.
export function createTagList(scope: Scope, place: Place): Result<TagListJson> {
  const journal = locateJournal(scope, place);
  if (journal.error) return tagListDocument(scope, place);
  try {
    assertWritable(journal.path, join(journal.path, "tags.md"));
    mkdirSync(journal.path, { recursive: true });
    writeFileSync(join(journal.path, "tags.md"), STARTER_TAGS, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      return { outcome: "failed", document: { journal: scope, tags: [], exists: false, error: `Couldn't write tags.md: ${(error as Error).message}` } };
    }
  }
  return tagListDocument(scope, place);
}

// "From GitHub topics" in the app: a clicked topic becomes a tag, and a tag the journal's tags.md
// doesn't list is appended to it as ``- `<tag>` ``. An explicit human action (schema rule 5); the rest
// of the file stays byte for byte. A journal without tags.md gets "Create tag list" first.
export function addTags(scope: Scope, tags: unknown, place: Place): Result<TagListJson> {
  const journal = locateJournal(scope, place);
  if (journal.error) return tagListDocument(scope, place);
  const usage = (error: string): Result<TagListJson> => ({ outcome: "usage", document: { ...tagListDocument(scope, place).document, error } });
  if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(tag))) {
    return usage("add must be a list of lowercase kebab-case tags, such as [\"browser-automation\"].");
  }
  if (!existsSync(join(journal.path, "tags.md"))) return { outcome: "not-found", document: { journal: scope, tags: [], exists: false, error: "This journal has no tags.md yet. Create the tag list first." } };
  try {
    appendTags(journal.path, tags as string[]);
  } catch (error) {
    return { outcome: "failed", document: { journal: scope, tags: readTagList(journal.path), exists: true, error: `Couldn't write tags.md: ${(error as Error).message}` } };
  }
  return tagListDocument(scope, place);
}

// --- Note list ---

export interface NoteSummary {
  id: string | null;
  file: string;
  name: string | null;
  kind: string | null;
  tags: string[];
  domains: string[]; // the known domains the user confirmed (decision 0040)
  domains_suggested: string[]; // the known suggested ones, without the confirmed
  status: "inbox" | "reviewed";
  verdict: string;
  tried: boolean;
  rating: number | null;
  explored: string | null;
  starred: string | null; // the day it was starred on GitHub (decision 0068); with an inbox status, a starred note
  read_only: boolean;
}

export interface NoteListJson {
  journal: Scope;
  count: number;
  notes: NoteSummary[];
  skipped: string[]; // the files left out, and why: links and files over 256 KB (decision 0032)
  error?: string;
}

export interface NoteFilters {
  status?: "inbox" | "reviewed";
  kind?: string;
  tags?: string[]; // every tag must be present
  domain?: string; // confirmed or suggested
}

export function noteListDocument(scope: Scope, filters: NoteFilters, place: Place): Result<NoteListJson> {
  const journal = locateJournal(scope, place);
  if (journal.error) return { outcome: "failed", document: { journal: scope, count: 0, notes: [], skipped: [], error: journal.error } };
  const { notes: all, skipped } = summaries(journal.path);
  const notes = all
    .filter((n) => (!filters.status || n.status === filters.status) && (!filters.kind || n.kind === filters.kind) && (filters.tags ?? []).every((tag) => n.tags.includes(tag)) &&
      (!filters.domain || n.domains.includes(filters.domain) || n.domains_suggested.includes(filters.domain)))
    .sort((a, b) => compare((a.name ?? a.file).toLowerCase(), (b.name ?? b.file).toLowerCase()) || compare(a.file, b.file));
  return { outcome: "ok", document: { journal: scope, count: notes.length, notes, skipped } };
}

// Every note's summary. The note-list cache (spec §7) keeps one per file with its modification time
// and size; only new and changed files are read again, so a saved note doesn't cost a full re-read.
const NOTE_LIST_CACHE = "note-list.json";
const NOTE_LIST_VERSION = 5; // 2: nested and unterminated comments stripped from the Verdict; 3: domains; 4: frontend replaces styling (decision 0055); 5: starred (decision 0068)

function summaries(journal: string): { notes: NoteSummary[]; skipped: string[] } {
  const { files, data, skipped } = noteEntries(journal, NOTE_LIST_CACHE, NOTE_LIST_VERSION, (file, parse) => summary(file, parse()), isSummary);
  return { notes: files.map((file) => data[file]), skipped };
}

// Whether a cached value has a summary's shape (a damaged cache is read again from the note).
function isSummary(s: unknown): boolean {
  return isRecord(s) && isTextOrNull(s.id) && typeof s.file === "string" && isTextOrNull(s.name) && isTextOrNull(s.kind) && isTexts(s.tags) && isTexts(s.domains) && isTexts(s.domains_suggested) &&
    (s.status === "inbox" || s.status === "reviewed") && typeof s.verdict === "string" && typeof s.tried === "boolean" &&
    (s.rating === null || Number.isInteger(s.rating)) && isTextOrNull(s.explored) && isTextOrNull(s.starred) && typeof s.read_only === "boolean";
}

function summary(file: string, note: ReturnType<typeof readNote>): NoteSummary {
  const fm = note.frontmatter;
  const id = readableId(note);
  const domains = noteDomains(fm);
  return {
    id,
    file,
    name: typeof fm.name === "string" ? fm.name : null,
    kind: typeof fm.kind === "string" ? fm.kind : null,
    tags: textList(fm.tags),
    domains: domains.domains,
    domains_suggested: domains.suggested,
    status: note.status,
    verdict: note.verdict,
    tried: fm.tried === true,
    rating: Number.isInteger(fm.rating) ? (fm.rating as number) : null,
    explored: typeof fm.explored === "string" ? fm.explored : null,
    starred: starredOf(fm),
    read_only: id === null,
  };
}

// --- Graph ---

export interface GraphJson extends GraphData {
  journal: Scope;
  error?: string;
}

export function emptyGraph(scope: Scope): GraphJson {
  return { journal: scope, nodes: [], edges: [], counts: { notes: 0, tags: 0, edges_by_type: { tagged: 0, link: 0, alternative: 0, similar: 0 } } };
}

// One journal's graph (decision 0028); missing notes as ghost nodes only when asked.
export function graphDocument(scope: Scope, options: { ghosts: boolean }, place: Place): Result<GraphJson> {
  const journal = locateJournal(scope, place);
  if (journal.error) return { outcome: "failed", document: { ...emptyGraph(scope), error: journal.error } };
  return { outcome: "ok", document: { journal: scope, ...graphData(journal.path, options) } };
}

// --- Note ---

export interface NoteJson {
  id: string | null;
  journal: Scope;
  file: string | null;
  path: string | null;
  version: string | null;
  read_only: boolean;
  status: "inbox" | "reviewed" | null;
  verdict: string | null;
  frontmatter: Record<string, unknown>;
  sections: { name: string | null; heading: string; body: string; draft: boolean }[];
  skills: { name: string; text: string }[];
  links: Link[]; // the note's own links, resolved within its journal
  backlinks: Backlink[]; // the other notes in its journal that link to it
  also_in: { journal: Scope; id: string } | null; // a note with the same id in the other journal
  warnings: string[];
  error?: string;
}

// How the app addresses a note: by its id, or (for a read-only note) by its file name.
export type NoteAddress = { id: string } | { file: string };

// The note's path, when the address names a note in the journal's notes/ listing.
export function locateNote(scope: Scope, address: NoteAddress, place: Place): { journal: Journal; path: string | null } {
  const journal = locateJournal(scope, place);
  return { journal, path: journal.error ? null : notePath(journal.path, address) };
}

function notePath(journal: string, address: NoteAddress, entries?: LinkEntries): string | null {
  if ("id" in address) return noteById(journal, address.id, entries ?? linkEntries(journal));
  const file = noteFiles(journal).find((name) => name === address.file);
  return file ? join(journal, "notes", file) : null;
}

// A note by id, without reading every note: the link cache names the file (files added or changed
// since it was written are read again), and the file is then checked, since a file can change
// without its size or modification time changing. A miss, or a file that no longer has that id,
// falls back to reading every note (at 2,000 notes: about 430 ms, against a few ms).
function noteById(journal: string, id: string, { files, data }: LinkEntries): string | null {
  const file = files.find((name) => data[name].id === id);
  if (file) {
    const path = join(journal, "notes", file);
    try {
      if (readNote(readFileSync(path, "utf8")).frontmatter.id === id) return path;
    } catch {
      // Gone or unreadable since: read every note.
    }
  }
  return listNotes(journal).find((entry) => entry.id === id)?.path ?? null;
}

// The journal's tags.md, when it exists ("Edit tag list" in the app opens it).
export function tagListPath(scope: Scope, place: Place): string | null {
  const journal = locateJournal(scope, place);
  if (journal.error) return null;
  const path = join(journal.path, "tags.md");
  return existsSync(path) && !journalPathProblem(journal.path, path, false) ? path : null;
}

// One read of the link cache finds the note and gives its links and backlinks.
export function noteDocument(scope: Scope, address: NoteAddress, place: Place): Result<NoteJson> {
  const journal = locateJournal(scope, place);
  if (journal.error) return { outcome: "failed", document: { ...emptyNote(scope), error: journal.error } };
  const entries = linkEntries(journal.path);
  const path = notePath(journal.path, address, entries);
  if (!path || journalPathProblem(journal.path, path)) return { outcome: "not-found", document: { ...emptyNote(scope), error: "No note with that id or file name in this journal." } };
  return { outcome: "ok", document: noteJson(scope, path, readFileSync(path), place, entries) };
}

export function emptyNote(scope: Scope): NoteJson {
  return { id: null, journal: scope, file: null, path: null, version: null, read_only: false, status: null, verdict: null, frontmatter: {}, sections: [], skills: [], links: [], backlinks: [], also_in: null, warnings: [] };
}

// The same subject in the other journal, by id, from that journal's link cache (one stat per note,
// no note read): the note view names it, and Copy to this project opens it instead of copying.
function alsoIn(scope: Scope, id: string | null, place: Place): NoteJson["also_in"] {
  if (id === null) return null;
  const other: Scope = scope === "personal" ? "project" : "personal";
  const journal = locateJournal(other, place);
  if (journal.error || !existsSync(join(journal.path, "notes"))) return null;
  const { files, data } = linkEntries(journal.path);
  return files.some((file) => data[file].id === id) ? { journal: other, id } : null;
}

// `entries`: the link cache as already read for this request; after an edit, it is read again.
function noteJson(scope: Scope, path: string, bytes: Buffer, place: Place, entries?: LinkEntries): NoteJson {
  const note = readNote(bytes.toString("utf8"));
  const id = readableId(note);
  const warnings = [...note.warnings];
  if (!note.hasFrontmatter) warnings.push("The note has no frontmatter.");
  else if (id === null && !note.warnings.length) warnings.push("The note has no id.");
  if (id === null) warnings[warnings.length - 1] += " It is read-only here; open it in an editor to fix it.";
  const skills = (note.sections.find((s) => s.name === "Notable skills")?.body ?? "").split("\n").flatMap((line) => {
    const match = line.match(/^\s*[-*]\s+`([^`]+)`\s*(?:—|--?)\s*(.*)$/);
    return match ? [{ name: match[1], text: match[2].trim() }] : [];
  });
  // The path is <journal>/notes/<file>; a note that can't be read is not in the index.
  const index = linkIndex(dirname(dirname(path)), entries);
  const file = basename(path);
  return {
    id,
    journal: scope,
    file,
    path,
    version: noteVersion(bytes),
    read_only: id === null,
    status: note.status,
    verdict: note.verdict,
    frontmatter: note.frontmatter,
    sections: note.sections.map(({ name, heading, body, draft }) => ({ name, heading, body, draft })),
    skills,
    links: index.outgoing[file] ?? [],
    backlinks: index.incoming[file] ?? [],
    also_in: alsoIn(scope, id, place),
    warnings,
  };
}

// --- Editing one note (PATCH; decision 0023) ---

const CONFLICT = "This note changed on disk since you opened it. Reload to see the new version.";

// {journal, id, version, verdict?, sections?, fields?, accept_drafts?}. The version must be the
// file's current one, or nothing is written ("conflict", with the current note).
export function patchNote(request: Record<string, unknown>, place: Place): Result<NoteJson> {
  const { journal: scope, id, version, ...edits } = request;
  const scopeName: Scope = scope === "project" ? "project" : "personal";
  const usage = (error: string): Result<NoteJson> => ({ outcome: "usage", document: { ...emptyNote(scopeName), error } });
  if (typeof scope !== "string" || !SCOPES.includes(scope)) return usage("journal must be personal or project.");
  if (typeof id !== "string") return usage("id must be the note's PURL.");
  if (typeof version !== "string") return usage("version must be the version the note was read with.");

  const read = noteDocument(scopeName, { id }, place);
  if (read.outcome !== "ok" || !read.document.path) return read;
  const path = read.document.path;
  const current = read.document;
  if (current.version !== version) return { outcome: "conflict", document: { ...current, error: CONFLICT } };
  const edit = editNote(readFileSync(path, "utf8"), edits);
  if (!edit.ok) return { outcome: "usage", document: { ...current, error: edit.error } };
  if (!edit.changed) return read;

  const now = readFileSync(path);
  if (noteVersion(now) !== version) return { outcome: "conflict", document: { ...noteJson(scopeName, path, now, place), error: CONFLICT } };
  try {
    assertWritable(dirname(dirname(path)), path); // the journal is the folder above notes/
    writeFileSync(path, edit.text);
  } catch (error) {
    return { outcome: "failed", document: { ...current, error: `Couldn't write ${path}: ${(error as Error).message}` } };
  }
  return { outcome: "ok", document: noteJson(scopeName, path, Buffer.from(edit.text), place) };
}

// --- Note preview ---

export interface NotePreviewJson {
  id: string | null;
  journal: Scope;
  path: string | null;
  exists: boolean;
  verdict: string | null;
  name: string | null;
  url: string | null;
  what_it_does: string | null;
  language: string | null;
  license: string | null;
  topics: string[];
  topic_tags: string[]; // the topics that could become tags, ranked (decision 0030): "From GitHub topics"
  kind: string | null;
  tags: string[];
  packages: string[];
  skills: string[];
  warnings: string[];
  error?: string;
}

export function emptyPreview(scope: Scope): NotePreviewJson {
  return { id: null, journal: scope, path: null, exists: false, verdict: null, name: null, url: null, what_it_does: null, language: null, license: null, topics: [], topic_tags: [], kind: null, tags: [], packages: [], skills: [], warnings: [] };
}

// What magpie note <target> would write, without writing: a dry run of the same save, read back.
export async function previewNote(request: { target: string; type?: SubjectType; to: Scope }, context: Context): Promise<Result<NotePreviewJson>> {
  const journal = locateJournal(request.to, context);
  const fail = (outcome: Outcome, error: string, id: string | null = null): Result<NotePreviewJson> =>
    ({ outcome, document: { ...emptyPreview(request.to), id, warnings: journal.warnings, error } });
  if (journal.error) return fail("failed", journal.error);
  const resolved = await resolveInput(request.target, request.type, context, { surface: "app" }); // only the app previews
  if (!resolved.ok) return fail("usage", resolved.error);

  const notes = listNotes(journal.path);
  const tagList = journalTagList(journal.path);
  const saved = await saveItem(journal, notes, { purl: resolved.purl, skillPath: resolved.skillPath, source: request.target }, context, true, [...tagList]);
  if (saved.text === null) return fail("failed", saved.error ?? "The note can't be previewed.", saved.id);
  const note = readNote(saved.text);
  const fm = note.frontmatter;
  const topicTags = rankTopics(textList(fm.topics), saved.id, knownTags(notes, tagList, saved.path));
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  const whatItDoes = stripComments(note.sections.find((s) => s.name === "What it does")?.body ?? "").trim();
  const exists = saved.result !== "created";
  return {
    outcome: "ok",
    document: {
      id: saved.id,
      journal: request.to,
      path: saved.path,
      exists,
      verdict: exists ? note.verdict : null,
      name: text(fm.name),
      url: text(fm.url),
      what_it_does: whatItDoes || null,
      language: text(fm.language),
      license: text(fm.license),
      topics: textList(fm.topics),
      topic_tags: topicTags,
      kind: text(fm.kind),
      tags: textList(fm.tags),
      packages: textList(fm.packages),
      skills: (note.sections.find((s) => s.name === "Notable skills")?.body ?? "").split("\n").flatMap((line) => line.match(/^\s*[-*]\s+`([^`]+)`/)?.[1] ?? []),
      warnings: [...journal.warnings, ...saved.warnings],
    },
  };
}

// --- helpers ---

// The .md files in <journal>/notes/ that may be read, sorted (noteSignature: no links, nothing over
// the size limit); none when the folder doesn't exist.
function noteFiles(journal: string): string[] {
  return noteSignature(journal).files;
}

// A note is editable only with readable frontmatter that has an id (decision 0023).
function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
