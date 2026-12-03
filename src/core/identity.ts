// Identity of a note's subject: inputs to Package URLs (PURLs) and PURLs to file names.
// Spec sections 4 and 5, note schema "File location and name", decision 0017.
import { PackageURL } from "packageurl-js";

export type PackageType = "npm" | "pypi" | "cargo";
// A Hugging Face model or dataset (decision 0073): never a bare name's guess, only given.
export type HubType = "huggingface" | "huggingface-dataset";
export const HUB_TYPES: readonly HubType[] = ["huggingface", "huggingface-dataset"];
// The types a bare name can be given (--type, the MCP `type`, the app's field).
export type SubjectType = PackageType | HubType;
export const isHubType = (type: string | undefined): type is HubType => (HUB_TYPES as readonly (string | undefined)[]).includes(type);
export type Manifest = "package.json" | "pyproject.toml" | "Cargo.toml";

export type Resolution =
  | { kind: "ok"; purl: string; skillPath?: string }
  | { kind: "ambiguous"; candidates: PackageType[] } // a bare name that needs --type or a prompt
  | { kind: "rejected"; reason: string };

// The package type each manifest implies.
const MANIFEST_TYPES: Record<Manifest, PackageType> = {
  "package.json": "npm",
  "pyproject.toml": "pypi",
  "Cargo.toml": "cargo",
};

// The package types the given manifests imply, each once.
export function manifestTypes(manifests: Manifest[]): PackageType[] {
  return [...new Set(manifests.map((m) => MANIFEST_TYPES[m]))];
}

// PURL types v0.1 supports.
const SUPPORTED_TYPES = new Set(["github", "npm", "pypi", "cargo", "huggingface"]);

const UNSUPPORTED =
  "Not a supported input. v0.1 takes a GitHub repository or skill URL, an npm, PyPI or crates.io package URL, a Hugging Face model or dataset URL, a PURL, or a package name.";
const SPACES = "Hugging Face Spaces are apps, not models or datasets you build on; RepoMagpie doesn't note them.";

// Resolves what the user typed to a PURL without a version.
// `manifests` are the manifest files found nearest to the working directory; the caller finds them.
export function resolveTarget(input: string, options: { manifests?: Manifest[]; type?: SubjectType } = {}): Resolution {
  const text = input.trim();
  if (text.startsWith("pkg:")) return fromPurl(text);
  if (/^https?:\/\//i.test(text)) return fromUrl(text);
  if (isHubType(options.type)) {
    // owner/name, or a name alone (gpt2): the Hub's own rules for each part.
    const parts = text.split("/");
    if (parts.length > 2 || !parts.every((part) => HUB_PART.test(part))) return { kind: "rejected", reason: UNSUPPORTED };
    return { kind: "ok", purl: hubPurl(options.type === "huggingface-dataset", parts.length === 2 ? parts[0] : undefined, parts.at(-1) as string) };
  }
  // No v0.1 registry allows \, : or % in a name, or a leading dot, so paths are never names.
  if (!/^(@[^\s/@\\:%]+\/)?[^\s/@.\\:%][^\s/\\:%]*$/.test(text)) return { kind: "rejected", reason: UNSUPPORTED };

  const candidates = [...new Set((options.manifests ?? []).map((m) => MANIFEST_TYPES[m]))];
  const type = (options.type as PackageType | undefined) ?? (candidates.length === 1 ? candidates[0] : undefined);
  if (!type) return { kind: "ambiguous", candidates };
  const name = normalizePackage(text, type);
  return name ? { kind: "ok", purl: packagePurl(type, name) } : { kind: "rejected", reason: UNSUPPORTED };
}

// Drops the version and extras from a package as written in an install command (spec section 5).
// A Hugging Face id has no version to drop: it is compared as written.
export function normalizePackage(spec: string, type: SubjectType): string {
  const text = spec.trim();
  if (isHubType(type)) return text;
  if (type === "pypi") return text.match(/^[A-Za-z0-9._-]+/)?.[0] ?? "";
  const at = text.indexOf("@", text.startsWith("@") ? 1 : 0); // npm scopes start with "@"
  return at === -1 ? text : text.slice(0, at);
}

// A PURL as people read it, percent-encoding decoded: pkg:npm/%40playwright/cli → pkg:npm/@playwright/cli.
// For display only; the id stays encoded wherever it is stored, copied or sent (--json, the API).
export function readablePurl(purl: string): string {
  try {
    return decodeURIComponent(purl);
  } catch {
    return purl;
  }
}

// The note's file name: type, namespace without a leading "@", and name, joined with "--" (note schema).
// A Hugging Face dataset's type part is huggingface-dataset, so it never shares a model's file (decision 0073).
export function fileNameFor(purl: string): string {
  const p = PackageURL.fromString(purl);
  const type = p.type === "huggingface" && p.qualifiers?.type === "dataset" ? "huggingface-dataset" : p.type;
  const parts = [type, p.namespace?.replace(/^@/, ""), p.name].filter((part) => part);
  return `${parts.join("--").toLowerCase().replace(/[^a-z0-9._-]/g, "-")}.md`;
}

// Cargo names are case-sensitive (npm and PyPI PURLs are lowercased), but file names are lowercase, so two subjects can map
// to one file. v0.1 rejects the second: returns an error message, or null when there is no clash.
// `existing` is the id of the note already at that file name, if any.
export function fileNameClash(purl: string, existing: string | undefined): string | null {
  if (existing === undefined || existing === purl) return null;
  return `${purl} and ${existing} map to the same file, ${fileNameFor(purl)}. v0.1 can't keep notes for both; edit the existing note instead.`;
}

function packagePurl(type: PackageType, name: string): string {
  const slash = type === "npm" && name.startsWith("@") ? name.indexOf("/") : -1;
  const namespace = slash === -1 ? undefined : name.slice(0, slash);
  return new PackageURL(type, namespace, slash === -1 ? name : name.slice(slash + 1), undefined, undefined, undefined).toString();
}

function fromPurl(text: string): Resolution {
  let p: PackageURL;
  try {
    p = PackageURL.fromString(text);
  } catch {
    return { kind: "rejected", reason: `Not a valid PURL: ${text}` };
  }
  if (!SUPPORTED_TYPES.has(p.type)) return { kind: "rejected", reason: UNSUPPORTED };
  if (p.type === "huggingface") {
    // Only type=dataset is kept; type=model is the default, and other qualifiers are dropped (decision 0073).
    const kind = p.qualifiers?.type ?? "model";
    if (kind === "space") return { kind: "rejected", reason: SPACES };
    if (kind !== "model" && kind !== "dataset") return { kind: "rejected", reason: UNSUPPORTED };
    if (![p.namespace ?? "x", p.name].every((part) => HUB_PART.test(part))) return { kind: "rejected", reason: UNSUPPORTED };
    return { kind: "ok", purl: hubPurl(kind === "dataset", p.namespace ?? undefined, p.name) };
  }
  return { kind: "ok", purl: new PackageURL(p.type, p.namespace, p.name, undefined, p.qualifiers, p.subpath).toString() };
}

// One part of a Hub repository id (an owner or a name): letters, digits, ".", "_" and "-", at most
// 96, not starting or ending with "." or "-", without "--" or "..".
const HUB_PART = /^(?![.-])(?!.*(?:--|\.\.))[A-Za-z0-9._-]{1,96}(?<![.-])$/;

function hubPurl(dataset: boolean, owner: string | undefined, name: string): string {
  return new PackageURL("huggingface", owner, name, undefined, dataset ? { type: "dataset" } : undefined, undefined).toString();
}

// The Hub's own pages: a URL under one of them isn't a repository.
const HUB_PAGES = new Set(["docs", "blog", "papers", "collections", "organizations", "settings", "api", "learn", "tasks", "posts",
  "models", "join", "login", "pricing", "enterprise", "new", "new-dataset", "new-space", "changelog", "chat", "search"]);

function fromUrl(text: string): Resolution {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { kind: "rejected", reason: UNSUPPORTED };
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const parts = url.pathname.split("/").filter((part) => part).map(decodeURIComponent);

  if (host === "github.com" && parts.length >= 2) {
    const purl = new PackageURL("github", parts[0], parts[1].replace(/\.git$/, ""), undefined, undefined, undefined).toString();
    if (parts.length === 2) return { kind: "ok", purl };
    // A skill: .../tree/<ref>/<path> (a folder) or .../blob/<ref>/<path>/SKILL.md (the file). Any
    // other file (.../blob/<ref>/README.md) is the repository.
    if ((parts[2] === "tree" || parts[2] === "blob") && parts.length >= 4) {
      const path = parts.slice(4);
      if (parts[2] === "blob" && path.at(-1) !== "SKILL.md") return { kind: "ok", purl };
      if (path.at(-1) === "SKILL.md") path.pop();
      return path.length ? { kind: "ok", purl, skillPath: path.join("/") } : { kind: "ok", purl };
    }
  }
  if (host === "npmjs.com" && parts[0] === "package" && parts[1]) {
    return { kind: "ok", purl: packagePurl("npm", parts[1].startsWith("@") ? `${parts[1]}/${parts[2] ?? ""}` : parts[1]) };
  }
  if (host === "pypi.org" && parts[0] === "project" && parts[1]) return { kind: "ok", purl: packagePurl("pypi", parts[1]) };
  if (host === "crates.io" && parts[0] === "crates" && parts[1]) return { kind: "ok", purl: packagePurl("cargo", parts[1]) };
  if (host === "huggingface.co" || host === "hf.co") {
    if (parts[0] === "spaces") return { kind: "rejected", reason: SPACES };
    const dataset = parts[0] === "datasets";
    const [owner, name] = dataset ? parts.slice(1) : parts;
    if (owner && name && (dataset || !HUB_PAGES.has(owner)) && HUB_PART.test(owner) && HUB_PART.test(name)) {
      return { kind: "ok", purl: hubPurl(dataset, owner, name) };
    }
  }
  return { kind: "rejected", reason: UNSUPPORTED };
}
