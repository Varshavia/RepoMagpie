// Hugging Face Hub metadata for a model or dataset note (decision 0073): read-only GET requests
// through an injected fetch, so tests run on recorded responses. No printing. HF_TOKEN, when given,
// is sent only in the Authorization header to huggingface.co and never appears in a message.
import { PackageURL } from "packageurl-js";
import { readmeOpening, readmeStart, type Fetch, type FetchProblem, type RepoMetadata } from "./github.ts";
import { clean } from "./text.ts";
import { packageVersion } from "./version.ts";

const HUB = "https://huggingface.co";

// What a Hugging Face note keeps beyond a repository's fields: the four tool-owned fields.
export interface HubFields {
  task: string | null;
  downloads: number | null;
  likes: number | null;
  modified: string | null; // YYYY-MM-DD
}

export type HubResult = { ok: true; purl: string; metadata: RepoMetadata; warnings: string[] } | { ok: false; problem: FetchProblem };

interface Options {
  fetch: Fetch;
  token?: string;
  timeoutMs?: number;
  now?: () => number;
}

// Metadata for pkg:huggingface/<owner>/<name>, with ?type=dataset for a dataset. `purl` in the result
// is the Hub's canonical id (gpt2 → openai-community/gpt2). Fails only when the repository itself
// can't be read; a card that can't be read is a warning, and "What it does" stays empty.
export async function fetchHub(purl: string, options: Options): Promise<HubResult> {
  const p = PackageURL.fromString(purl);
  const dataset = p.qualifiers?.type === "dataset";
  const id = p.namespace ? `${p.namespace}/${p.name}` : p.name;
  const what = `${dataset ? "dataset" : "model"} ${id}`;
  const path = (repo: string) => repo.split("/").map(encodeURIComponent).join("/");
  const api = await get(`/api/${dataset ? "datasets" : "models"}/${path(id)}`, what, options);
  if (!api.ok) return api;

  const info = JSON.parse(api.text) as {
    id?: unknown;
    sha?: unknown;
    lastModified?: unknown;
    gated?: unknown;
    downloads?: unknown;
    likes?: unknown;
    pipeline_tag?: unknown;
    tags?: unknown;
    cardData?: { license?: unknown; language?: unknown; task_categories?: unknown } | null;
  };
  // The repository's owner wrote these (decision 0032, rule 8): cleaned before any reaches a note.
  const text = (value: unknown) => (typeof value === "string" ? clean(value).trim() : "");
  const texts = (value: unknown) => (Array.isArray(value) ? value : typeof value === "string" ? [value] : []).map(text).filter(Boolean);
  const count = (value: unknown) => (Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : null);

  // The Hub's id, when it is one we can key a note by; otherwise the one asked for.
  const canonical = text(info.id).split("/");
  const named = canonical.length <= 2 && canonical.every((part) => /^[A-Za-z0-9._-]{1,96}$/.test(part)) ? canonical : null;
  const [owner, name] = named ? (named.length === 2 ? named : [undefined, named[0]]) : [p.namespace ?? undefined, p.name];
  const finalId = owner ? `${owner}/${name}` : name;
  const finalPurl = new PackageURL("huggingface", owner, name, undefined, dataset ? { type: "dataset" } : undefined, undefined).toString();

  const tags = texts(info.tags);
  const languages = new Set(texts(info.cardData?.language).map((l) => l.toLowerCase()));
  const taskCategories = [...texts(info.cardData?.task_categories), ...tags.filter((t) => t.startsWith("task_categories:")).map((t) => t.slice("task_categories:".length))];
  const topics = [...new Set([...tags.filter((t) => !t.includes(":") && !NOISE.has(t) && !languages.has(t.toLowerCase())), ...(dataset ? taskCategories : [])]
    .map((t) => t.toLowerCase().replace(/[\s_]+/g, "-"))
    .filter((t) => t.length <= 50 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(t)))].slice(0, TOPIC_LIMIT);
  const licenses = [...new Set([...texts(info.cardData?.license), ...tags.filter((t) => t.startsWith("license:")).map((t) => t.slice("license:".length))].map((l) => l.toLowerCase()))];
  const modified = text(info.lastModified).match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;

  const metadata: RepoMetadata = {
    name: finalId,
    url: `${HUB}/${dataset ? "datasets/" : ""}${finalId}`,
    description: null,
    language: null,
    license: licenseOf(licenses),
    topics,
    skills: [],
    skillFolders: null,
    template: false,
    packages: null,
    plugin: false,
    bin: false,
    keywords: [],
    readme: null,
    action: false,
    rootFolders: null,
    hub: {
      task: text(info.pipeline_tag) || taskCategories[0] || null,
      downloads: count(info.downloads),
      likes: count(info.likes),
      modified,
    },
  };

  // The card, at the commit the Hub named: its start, for "What it does" and the domains.
  const warnings: string[] = [];
  const sha = /^[0-9a-f]{40}$/i.test(text(info.sha)) ? text(info.sha) : "main";
  const card = await get(`/${dataset ? "datasets/" : ""}${path(finalId)}/resolve/${sha}/README.md`, what, options, true);
  if (card.ok) {
    // The card's front matter goes; \s also matches a byte-order mark before it.
    metadata.readme = readmeStart(card.text.replace(/^\s?---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, "")) || null;
    metadata.description = metadata.readme ? cardSentence(metadata.readme) : null;
  } else {
    // A repository without a card answers 404: nothing to say. A gated one the token can't open says so.
    const gated = typeof info.gated === "string" || info.gated === true;
    const refused = card.problem.kind === "auth" || card.problem.kind === "not-found";
    const why = gated && refused ? `it is gated, and ${options.token ? "your HF_TOKEN hasn't been given access" : "it needs HF_TOKEN with access"}.` : card.problem.message;
    if (!refused || gated) warnings.push(`Couldn't read the ${dataset ? "dataset" : "model"} card: ${why} "What it does" was left empty.`);
  }
  return { ok: true, purl: finalPurl, metadata, warnings };
}

// A card's first sentence, for "What it does": the text under its first Summary, Description or
// Overview heading when it has one, else from the start. Cards open with lists of links and
// "Homepage: <url>" lines, so list items and lines with a bare URL are skipped.
export function cardSentence(card: string): string | null {
  const lines = card.split("\n");
  const prose = (part: string[]) => readmeOpening(part.filter((line) => !/^([-*+]|\d+\.)\s/.test(line) && !/https?:\/\//.test(line)).join("\n")).sentence;
  const at = lines.findIndex((line) => /^#{1,6}\s.*\b(summary|description|overview)\b/i.test(line));
  return (at === -1 ? null : prose(lines.slice(at + 1))) ?? prose(lines);
}

const TOPIC_LIMIT = 20;
// The Hub's deployment flags say where a model runs, and its weight formats what files it ships, not
// what it is: "rust" means Rust weights, so as a tag it would find gpt2 in a search for Rust.
const NOISE = new Set(["endpoints_compatible", "autotrain_compatible", "text-generation-inference", "custom_code", "has_space", "inference_endpoints",
  "tf", "jax", "flax", "tflite", "rust", "coreml", "safetensors"]);

// The Hub's licence ids that have an SPDX identifier, written as SPDX writes them. Creative Commons
// ids (cc-by-nc-sa-4.0) are SPDX's in upper case, so a rule covers them.
const SPDX: Record<string, string> = {
  "apache-2.0": "Apache-2.0", mit: "MIT", "afl-3.0": "AFL-3.0", "artistic-2.0": "Artistic-2.0", "bsl-1.0": "BSL-1.0",
  "bsd-2-clause": "BSD-2-Clause", "bsd-3-clause": "BSD-3-Clause", "bsd-3-clause-clear": "BSD-3-Clause-Clear", "c-uda": "C-UDA-1.0",
  "cc0-1.0": "CC0-1.0", "cdla-sharing-1.0": "CDLA-Sharing-1.0", "cdla-permissive-1.0": "CDLA-Permissive-1.0", "cdla-permissive-2.0": "CDLA-Permissive-2.0",
  wtfpl: "WTFPL", "ecl-2.0": "ECL-2.0", "epl-1.0": "EPL-1.0", "epl-2.0": "EPL-2.0", "etalab-2.0": "etalab-2.0", "eupl-1.1": "EUPL-1.1", "eupl-1.2": "EUPL-1.2",
  "agpl-3.0": "AGPL-3.0", "gpl-2.0": "GPL-2.0", "gpl-3.0": "GPL-3.0", "lgpl-2.1": "LGPL-2.1", "lgpl-3.0": "LGPL-3.0", isc: "ISC", "lppl-1.3c": "LPPL-1.3c",
  "ms-pl": "MS-PL", "mpl-2.0": "MPL-2.0", "odc-by": "ODC-By-1.0", odbl: "ODbL-1.0", "osl-3.0": "OSL-3.0", postgresql: "PostgreSQL", "ofl-1.1": "OFL-1.1",
  ncsa: "NCSA", unlicense: "Unlicense", zlib: "Zlib", pddl: "PDDL-1.0",
};

// One licence: its SPDX identifier, or the Hub's own id (llama3.1, openrail); `other` or none is
// unknown, more than one is mixed (decision 0020).
export function licenseOf(licenses: string[]): string {
  const known = licenses.filter((l) => l !== "other" && l !== "unknown" && /^[a-z0-9][a-z0-9.+-]{0,63}$/.test(l));
  if (known.length > 1) return "mixed";
  const [license] = known;
  if (!license) return "unknown";
  if (/^cc-by(-nc)?(-nd|-sa)?-\d\.\d$/.test(license)) return license.toUpperCase();
  return SPDX[license] ?? license;
}

type Got = { ok: true; text: string } | { ok: false; problem: FetchProblem };

// One read-only GET to huggingface.co, with the timeout, the User-Agent and the token. `what` names
// the model or dataset in a message.
async function get(path: string, what: string, options: Options, raw = false): Promise<Got> {
  const { fetch, token, timeoutMs = 10_000, now = Date.now } = options;
  const headers: Record<string, string> = { Accept: raw ? "text/plain" : "application/json", "User-Agent": `repomagpie/${packageVersion()}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("Hugging Face didn't answer in time.", "TimeoutError")), timeoutMs);
  try {
    const response = await fetch(HUB + path, { method: "GET", headers, signal: controller.signal });
    if (response.ok) return { ok: true, text: await response.text() };
    return { ok: false, problem: statusProblem(response, what, Boolean(token), now()) };
  } catch (error) {
    const { name, cause } = error as Error & { cause?: { code?: string } };
    if (name === "TimeoutError" || name === "AbortError") {
      return { ok: false, problem: { kind: "timeout", message: `Hugging Face didn't answer within ${timeoutMs / 1000} seconds.` } };
    }
    const code = cause?.code ? ` (${cause.code})` : "";
    return { ok: false, problem: { kind: "offline", message: `Can't reach Hugging Face${code}. Check your connection.` } };
  } finally {
    clearTimeout(timer);
  }
}

// The Hub answers 401, not 404, to an anonymous request for a repository that doesn't exist or is
// private (checked 2026-12-03). Its rate limit is a 429 whose RateLimit header says how many seconds
// are left in the window (`"api";r=0;t=55`, huggingface.co/docs/hub/rate-limits).
function statusProblem(response: Response, what: string, hasToken: boolean, now: number): FetchProblem {
  const { status, headers } = response;
  if (status === 429) {
    const window = Number(headers.get("ratelimit")?.match(/(?:^|;)\s*t=(\d+)/)?.[1]);
    const retry = Number(headers.get("retry-after"));
    const seconds = retry > 0 ? retry : window > 0 ? window : null;
    const at = seconds === null ? null : now + seconds * 1000;
    const when = seconds === null ? "try again in a few minutes" : seconds <= 120 ? `try again in ${seconds} second${seconds === 1 ? "" : "s"}` : `until ${new Date(at as number).toISOString().slice(11, 16)} UTC`;
    return {
      kind: "rate-limit",
      message: `Hugging Face's rate limit is used up${when.startsWith("until") ? " " : "; "}${when}.${hasToken ? "" : " Set HF_TOKEN to raise it."}`,
      ...(at ? { reset: new Date(at).toISOString() } : {}),
    };
  }
  if (status === 401 && !hasToken) return { kind: "not-found", message: `Hugging Face has no ${what}, or it is private or gated. Set HF_TOKEN to a token that can see it.` };
  if (status === 401) return { kind: "auth", message: `Hugging Face rejected the request (401): HF_TOKEN may be invalid or expired, or it can't see ${what}.` };
  if (status === 403) return { kind: "auth", message: `Hugging Face refused access to ${what} (403): it is gated, and ${hasToken ? "your HF_TOKEN hasn't been given access" : "it needs HF_TOKEN with access"}.` };
  if (status === 404) return { kind: "not-found", message: `Hugging Face has no ${what}${hasToken ? ", or your HF_TOKEN can't see it" : ""}.` };
  return { kind: "http", message: `Hugging Face answered ${status}.` };
}
