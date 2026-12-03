// The local app's API endpoints (docs/ui.md §6). Each one parses its request, calls src/core and
// returns core's document with the status for its outcome; no logic of its own (decision 0023).
// Security checks happen before a request gets here (server.ts).
import { runAdopt } from "../core/adopt.ts";
import { deleteNote, emptyDelete, restoreNote } from "../core/delete.ts";
import {
  addTags,
  createTagList,
  emptyGraph,
  emptyNote,
  emptyPreview,
  graphDocument,
  locateNote,
  noteDocument,
  noteListDocument,
  patchNote,
  previewNote,
  settingsDocument,
  startProjectJournal,
  tagListDocument,
  tagListPath,
  type NoteAddress,
} from "../core/documents.ts";
import { emptyDiscover, runDiscover, SORTS, type DiscoverInput, type Sort } from "../core/discover.ts";
import { canonicalDomain, DOMAIN_IDS, domainsProblem } from "../core/domains.ts";
import type { SubjectType } from "../core/identity.ts";
import { KINDS } from "../core/note.ts";
import type { Outcome } from "../core/outcome.ts";
import { runRecall } from "../core/recall.ts";
import { currentProject, forgetProject, nameProject, openProject, projectsDocument, recordProject } from "../core/recent-projects.ts";
import { projectInfo } from "../core/repository.ts";
import { blockModeState, setBlockMode, type ProjectJson } from "../core/block-mode.ts";
import { importFailure, locateJournal, runImport, runNote, type Context } from "../core/save.ts";
import { runSearch, searchForAgent } from "../core/search.ts";
import { DEFAULT_LIMIT, emptyStars, MAX_PAGES, runStars, type StarList, type StarSelection } from "../core/stars.ts";
import { runSuggest, suggestForAgent } from "../core/suggest.ts";
import { tagsFromTopics } from "../core/tags-from-topics.ts";
import { itemsProblem } from "../core/write.ts";

export interface ApiRequest {
  query: URLSearchParams;
  body: Record<string, unknown>; // {} for a GET
}

export interface ApiReply {
  status: number;
  document: unknown;
}

export type Handler = (request: ApiRequest) => ApiReply | Promise<ApiReply>;

const STATUS: Record<Outcome, number> = { ok: 200, usage: 400, failed: 422, "not-found": 404, conflict: 409 };
const SCOPES = ["personal", "project"] as const;
const TYPES = ["npm", "pypi", "cargo", "huggingface", "huggingface-dataset"] as const;
type Scope = (typeof SCOPES)[number];

const reply = ({ outcome, document }: { outcome: Outcome; document: unknown }): ApiReply => ({ status: STATUS[outcome], document });
const bad = (document: object, error: string): ApiReply => ({ status: 400, document: { ...document, error } });

const JOURNAL = "journal must be personal or project.";
const TYPE = "type must be npm, pypi, cargo, huggingface or huggingface-dataset.";
const DEFAULT_SELECTION: StarSelection = { limit: DEFAULT_LIMIT, languages: [], topics: [], since: null, own: false };
const scope = (value: unknown): Scope | null => (SCOPES as readonly unknown[]).includes(value) ? (value as Scope) : null;
const type = (value: unknown): SubjectType | undefined | null =>
  value === undefined || value === null ? undefined : (TYPES as readonly unknown[]).includes(value) ? (value as SubjectType) : null;
const optionalText = (value: unknown): string | undefined | null => (value === undefined || value === null ? undefined : typeof value === "string" ? value : null);
const optionalTags = (value: unknown): string[] | undefined | null =>
  value === undefined || value === null ? undefined : Array.isArray(value) && value.every((tag) => typeof tag === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(tag)) ? value : null;

// The endpoints by path, then method. `open` opens a file in the default app (POST /api/open).
// `switched` runs after the app opened another project: the server watches its journal instead.
export function endpoints(context: Context, open: (path: string) => Promise<void>, switched: () => void = () => {}): Record<string, Record<string, Handler>> {
  let searching: Promise<unknown> = Promise.resolve();
  let stars: { user: string | null; list: StarList } | null = null; // the starred list read last, for the import that follows
  const personal = () => locateJournal("personal", context).path; // where the recent projects are kept
  return {
    "/api/settings": {
      GET: () => ({ status: 200, document: settingsDocument(context) }),
    },

    // The project switcher (decision 0070): the recent projects, and opening one. A switch changes
    // the folder every endpoint reads, as if repomagpie ui had been started in the repository's root.
    "/api/projects": {
      GET: () => ({ status: 200, document: projectsDocument(context) }),
    },
    "/api/projects/open": {
      POST: ({ body }) => {
        const opened = openProject(body.path, context);
        if ("error" in opened) return { status: opened.status, document: { ...projectsDocument(context), error: opened.error } };
        context.cwd = opened.root;
        context.projectFlag = undefined;
        recordProject(personal(), opened.root, context.cwd);
        switched();
        return { status: 200, document: projectsDocument(context) };
      },
    },
    // "Forget": the entry leaves the list; the folder is never touched.
    "/api/projects/forget": {
      POST: ({ body }) => {
        if (typeof body.path !== "string" || !body.path || body.path.length > 4096) return bad(projectsDocument(context), "path must be a project's folder, as the list gives it.");
        forgetProject(personal(), body.path, context.cwd);
        return { status: 200, document: projectsDocument(context) };
      },
    },

    // "Turn on shared notes": .magpie/ at the git root, as note --to project creates it.
    "/api/project/start": {
      POST: () => reply(startProjectJournal(context)),
    },

    // The Project view's repository and sharing line: local git, asked only when that view opens;
    // then block mode, from the project journal's settings.json (decision 0069).
    // The name and host git gave are kept in the project's recent entry, for the switcher's list.
    "/api/project": {
      GET: async () => {
        const info = await projectInfo(context);
        const root = currentProject(context);
        if (info.repository && root) nameProject(personal(), root, context.cwd, info.repository);
        return { status: 200, document: { ...info, ...blockModeState(context) } satisfies ProjectJson };
      },
    },

    // The Project view's block mode switch: block_mode in settings.json, like init --block-mode.
    "/api/project/block-mode": {
      POST: ({ body }) =>
        typeof body.on === "boolean" ? reply(setBlockMode(context, body.on)) : bad({ project_journal: null, file: null, block_mode: false }, "on must be true or false."),
    },

    "/api/tags": {
      GET: ({ query }) => {
        const journal = scope(query.get("journal"));
        return journal ? reply(tagListDocument(journal, context)) : bad({ journal: null, tags: [], exists: false }, JOURNAL);
      },
      // "Create tag list": the starter list, for a journal without tags.md; never overwrites one.
      // With "add": appends the tags tags.md doesn't list yet ("From GitHub topics").
      POST: ({ body }) => {
        const journal = scope(body.journal);
        if (!journal) return bad({ journal: null, tags: [], exists: false }, JOURNAL);
        return reply(body.add === undefined ? createTagList(journal, context) : addTags(journal, body.add, context));
      },
    },

    // "Add GitHub topics as tags" (decision 0030): first with dry_run true (what it will do), then false.
    "/api/tags/from-topics": {
      POST: ({ body }) => {
        const journal = scope(body.journal);
        const empty = { journal, notes: [], skipped: [], tags_md_added: [] };
        if (!journal) return bad(empty, JOURNAL);
        if (typeof body.dry_run !== "boolean") return bad(empty, "dry_run must be true or false.");
        return reply(tagsFromTopics({ journal, dryRun: body.dry_run }, context));
      },
    },

    "/api/notes": {
      GET: ({ query }) => {
        const journal = scope(query.get("journal"));
        const empty = { journal, count: 0, notes: [], skipped: [] };
        if (!journal) return bad(empty, JOURNAL);
        const status = query.get("status") ?? undefined;
        if (status !== undefined && status !== "inbox" && status !== "reviewed") return bad(empty, "status must be inbox or reviewed.");
        const kind = query.get("kind") ?? undefined;
        if (kind !== undefined && !KINDS.includes(kind)) return bad(empty, `kind must be one of: ${KINDS.join(", ")}.`);
        // An old domain name (a saved link) reads as its new one (decision 0055).
        const asked = query.get("domain") ?? undefined;
        const domain = asked === undefined ? undefined : canonicalDomain(asked);
        if (domain === null) return bad(empty, `domain must be one of: ${DOMAIN_IDS.join(", ")}.`);
        return reply(noteListDocument(journal, { status, kind, tags: query.getAll("tag"), domain }, context));
      },
    },

    "/api/graph": {
      GET: ({ query }) => {
        const journal = scope(query.get("journal"));
        if (!journal) return bad({ ...emptyGraph("personal"), journal: null }, JOURNAL);
        const ghosts = query.get("ghosts");
        if (ghosts !== null && ghosts !== "1" && ghosts !== "0") return bad(emptyGraph(journal), "ghosts must be 1 or 0.");
        return reply(graphDocument(journal, { ghosts: ghosts === "1" }, context));
      },
    },

    "/api/note": {
      GET: ({ query }) => {
        const journal = scope(query.get("journal"));
        if (!journal) return bad({ ...emptyNote("personal"), journal: null }, JOURNAL);
        const address = addressOf(query.get("id"), query.get("file"));
        return address ? reply(noteDocument(journal, address, context)) : bad(emptyNote(journal), "Give either id or file.");
      },
      PATCH: ({ body }) => reply(patchNote(body, context)),
      POST: async ({ body }) => {
        const to = body.to === undefined ? "personal" : scope(body.to);
        const empty = { id: null, journal: to, path: null, created: false, status: null, warnings: [] };
        if (!to) return bad(empty, JOURNAL);
        if (typeof body.target !== "string") return bad(empty, "target must be a package name, a PURL or a URL.");
        const text = optionalText(body.text);
        if (text === null) return bad(empty, "text must be your Verdict, in one line.");
        const packageType = type(body.type);
        if (packageType === null) return bad(empty, TYPE);
        const tags = optionalTags(body.tags);
        if (tags === null) return bad(empty, "tags must be a list of lowercase kebab-case tags, such as [\"browser-automation\"].");
        const items = itemsProblem("use_when", body.use_when) ?? itemsProblem("avoid_when", body.avoid_when);
        if (items) return bad(empty, items);
        const domainProblem = domainsProblem("domains", body.domains === null ? undefined : body.domains);
        if (domainProblem) return bad(empty, domainProblem);
        const useWhen = body.use_when as string[] | undefined;
        const avoidWhen = body.avoid_when as string[] | undefined;
        const domains = (body.domains ?? undefined) as string[] | undefined;
        return reply(await runNote({ target: body.target, text, type: packageType, to, tags, useWhen, avoidWhen, domains }, context, undefined, "app"));
      },
    },

    // Delete note (decision 0037): first with dry_run true (what the confirm dialog shows), then the
    // move to the trash. The version the app read is required; a changed note gets 409.
    "/api/note/delete": {
      POST: ({ body }) => {
        const journal = scope(body.journal);
        if (!journal) return bad({ ...emptyDelete("personal"), journal: null }, JOURNAL);
        const address = addressOf(body.id, body.file);
        if (!address) return bad(emptyDelete(journal), "Give either id or file.");
        if (typeof body.version !== "string") return bad(emptyDelete(journal), "version must be the version the note was read with.");
        if (body.dry_run !== undefined && typeof body.dry_run !== "boolean") return bad(emptyDelete(journal), "dry_run must be true or false.");
        return reply(deleteNote({ journal, address, version: body.version, dryRun: body.dry_run === true }, context));
      },
    },

    // Undo of a delete: `trash` is the file's name in the journal's .trash/ (the Delete document's
    // trash path, without its folder), matched against the trash's listing.
    "/api/note/restore": {
      POST: ({ body }) => {
        const journal = scope(body.journal);
        const empty = { journal, trash: null, path: null, id: null, name: null, restored: false };
        if (!journal) return bad(empty, JOURNAL);
        if (typeof body.trash !== "string") return bad(empty, "trash must be the file's name in the journal's trash.");
        return reply(restoreNote({ journal, trash: body.trash }, context));
      },
    },

    "/api/note/preview": {
      POST: async ({ body }) => {
        const to = body.to === undefined ? "personal" : scope(body.to);
        if (!to) return bad({ ...emptyPreview("personal"), journal: null }, JOURNAL);
        if (typeof body.target !== "string") return bad(emptyPreview(to), "target must be a package name, a PURL or a URL.");
        const packageType = type(body.type);
        if (packageType === null) return bad(emptyPreview(to), TYPE);
        return reply(await previewNote({ target: body.target, type: packageType, to }, context));
      },
    },

    "/api/search": {
      GET: ({ query }) => {
        const q = query.get("q") ?? "";
        const empty = { query: q, results: [] };
        const kind = query.get("kind") ?? undefined;
        if (kind !== undefined && !KINDS.includes(kind)) return bad(empty, `kind must be one of: ${KINDS.join(", ")}.`);
        const journal = query.has("journal") ? scope(query.get("journal")) : undefined;
        if (journal === null) return bad(empty, JOURNAL);
        const limit = query.has("limit") ? Number(query.get("limit")) : 10;
        if (!Number.isInteger(limit) || limit < 1) return bad(empty, "limit must be a whole number of 1 or more.");
        const match = query.get("match") ?? "boost";
        if (match !== "boost" && match !== "filter") return bad(empty, "match must be boost or filter.");
        const run = runSearch({ query: q, tags: query.getAll("tag"), domains: query.getAll("domain"), match, kind, journal, limit }, context);
        return reply({ ...run, document: searchForAgent(run.document) });
      },
    },

    "/api/import": {
      POST: async ({ body }) => {
        const to = body.to === undefined ? "personal" : scope(body.to);
        if (!to) return bad(importFailure(""), JOURNAL);
        if (typeof body.text !== "string") return bad(importFailure(""), "text must be the lines to import.");
        if (body.dry_run !== undefined && typeof body.dry_run !== "boolean") return bad(importFailure(""), "dry_run must be true or false.");
        return reply(await runImport({ text: body.text, to, dryRun: body.dry_run === true }, context));
      },
    },

    "/api/open": {
      POST: async ({ body }) => {
        const journal = scope(body.journal);
        if (!journal) return bad({ opened: false, path: null }, JOURNAL);
        let path: string | null;
        if (body.tag_list !== undefined) {
          if (body.tag_list !== true || body.id !== undefined || body.file !== undefined) return bad({ opened: false, path: null }, "Give either id, file or tag_list: true.");
          path = tagListPath(journal, context);
          if (!path) return { status: 404, document: { opened: false, path: null, error: "This journal has no tags.md yet." } };
        } else {
          const address = addressOf(body.id, body.file);
          if (!address) return bad({ opened: false, path: null }, "Give either id or file.");
          path = locateNote(journal, address, context).path;
          if (!path) return { status: 404, document: { opened: false, path: null, error: "No note with that id or file name in this journal." } };
        }
        try {
          await open(path);
        } catch (error) {
          return { status: 422, document: { opened: false, path, error: `Couldn't open the note: ${(error as Error).message}` } };
        }
        return { status: 200, document: { opened: true, path } };
      },
    },

    "/api/suggest": {
      GET: ({ query }) => {
        const description = query.get("description") ?? undefined;
        const empty = { source: description === undefined ? "manifests" : "description", keywords: [], candidates: [], in_use_avoid: [] };
        const journal = query.has("journal") ? scope(query.get("journal")) : undefined;
        if (journal === null) return bad(empty, JOURNAL);
        const limit = query.has("limit") ? Number(query.get("limit")) : 20;
        if (!Number.isInteger(limit) || limit < 1) return bad(empty, "limit must be a whole number of 1 or more.");
        const run = runSuggest({ description, journal, limit }, context);
        return reply({ ...run, document: suggestForAgent(run.document) });
      },
    },

    "/api/adopt": {
      POST: async ({ body }) => {
        const empty = { id: null, from: null, to: null, install: null, install_choices: [] };
        if (typeof body.target !== "string") return bad(empty, "target must be a package name or a PURL.");
        const packageType = type(body.type);
        // adopt copies a note found by a package name: a Hugging Face model or dataset is found by its PURL.
        if (packageType === null || packageType === "huggingface" || packageType === "huggingface-dataset") return bad(empty, "type must be npm, pypi or cargo.");
        return reply(await runAdopt({ target: body.target, type: packageType }, context, undefined, "app"));
      },
    },

    // Discover (decision 0045): GitHub's search, made by this server, never by the browser. One search
    // at a time: a second waits for the first, then usually finds its answer in the cache.
    "/api/discover": {
      GET: ({ query }) => {
        const flag = (name: string) => (query.has(name) ? query.get(name) : null);
        const whole = (name: string) => {
          const value = flag(name);
          return value === null ? undefined : /^\d{1,9}$/.test(value) ? Number(value) : NaN;
        };
        const sort = flag("sort") ?? undefined;
        const archived = flag("include_archived");
        const lists = flag("include_lists");
        const input: DiscoverInput = {
          text: query.get("q") ?? "",
          domain: flag("domain") ?? undefined,
          kind: flag("kind") ?? undefined,
          topics: query.getAll("topic"),
          language: flag("language") ?? undefined,
          minStars: whole("min_stars"),
          updatedWithin: whole("updated_within"),
          includeArchived: archived === "true",
          includeLists: lists === "true",
          sort: sort as Sort | undefined,
          limit: whole("limit"),
          page: whole("page"),
        };
        for (const name of ["min_stars", "updated_within", "limit", "page"] as const) {
          if (Number.isNaN(whole(name))) return bad(emptyDiscover(), `${name} must be a whole number.`);
        }
        if (archived !== null && archived !== "true" && archived !== "false") return bad(emptyDiscover(), "include_archived must be true or false.");
        if (lists !== null && lists !== "true" && lists !== "false") return bad(emptyDiscover(), "include_lists must be true or false.");
        if (sort !== undefined && !SORTS.includes(sort as Sort)) return bad(emptyDiscover(), `sort must be one of: ${SORTS.join(", ")}.`);
        const run = searching.then(() => runDiscover(input, context));
        searching = run.catch(() => undefined);
        return run.then(reply);
      },
    },

    // "Import my GitHub stars" (decision 0068): GET reads the starred list (GitHub's requests made here,
    // never by the browser) and returns every star with the default selection; POST imports the checked
    // ones by name, from the list read last. Nothing is written by GET.
    "/api/stars": {
      GET: async ({ query }) => {
        const to = query.has("to") ? scope(query.get("to")) : "personal";
        const user = query.get("user") || null;
        if (!to) return bad(emptyStars("personal", user, DEFAULT_SELECTION), JOURNAL);
        const run = await runStars({ user, to, selection: DEFAULT_SELECTION, write: false, all: true }, context);
        if (run.list) stars = { user, list: run.list };
        return reply(run);
      },
      POST: async ({ body }) => {
        const to = body.to === undefined ? "personal" : scope(body.to);
        const user = body.user === undefined || body.user === null ? null : typeof body.user === "string" ? body.user : undefined;
        if (!to) return bad(emptyStars("personal", null, DEFAULT_SELECTION), JOURNAL);
        if (user === undefined) return bad(emptyStars(to, null, DEFAULT_SELECTION), "user must be a GitHub login, or null for your own stars.");
        const names = body.names;
        if (!Array.isArray(names) || !names.length || names.length > MAX_PAGES * 100 || !names.every((n) => typeof n === "string" && n.length <= 141)) {
          return bad(emptyStars(to, user, DEFAULT_SELECTION), "names must be the starred repositories to import, as owner/repo.");
        }
        const given = stars && stars.user === user ? stars.list : undefined;
        const run = await runStars({ user, to, selection: DEFAULT_SELECTION, names: names as string[], write: true }, context, given);
        if (run.list) stars = { user, list: run.list };
        return reply({ ...run, document: { ...run.document, warnings: [...run.notices, ...run.document.warnings] } });
      },
    },

    "/api/recall": {
      GET: ({ query }) => {
        const packages = query.getAll("package");
        if (!packages.length) return bad({ matches: [] }, "Give at least one package.");
        const packageType = type(query.get("type"));
        if (packageType === null) return bad({ matches: [] }, TYPE);
        return { status: 200, document: runRecall(packages, packageType, context).document };
      },
    },
  };
}

// Exactly one of id and file, each a string.
function addressOf(id: unknown, file: unknown): NoteAddress | null {
  if (typeof id === "string" && (file === undefined || file === null)) return { id };
  if (typeof file === "string" && (id === undefined || id === null)) return { file };
  return null;
}
