# 0073 — Hugging Face models and datasets

**Status:** accepted (2026-12-03, from the maintainer's brief for `feat/hugging-face`; the dataset form chosen by the maintainer). Adds a subject type to [0017](0017-package-identity-purl.md)'s identities. [0058](0058-the-type-of-a-bare-name.md)'s order is unchanged: its step 1, the type given, takes two more values.

## Context
People try models and datasets the way they try libraries: a model that was too slow, a dataset with a bad licence, an embedding model that worked well. RepoMagpie knew only GitHub repositories and npm, PyPI and Cargo packages, so those Verdicts had nowhere to go, and an agent couldn't check them before it picked a model.

The PURL spec has a `huggingface` type, for models only (`types/huggingface-definition.json`, checked 2026-12-03): the namespace is the user or organisation, the name is the repository, both case-sensitive; the version is a commit hash. `packageurl-js` 2.0.1 knows the type. Datasets aren't in the spec. purl-spec pull request #534, "Refine Hugging Face PURL", is open with a change request outstanding. It adds an optional `type` qualifier: `model` (the default), `dataset` or `space`. A reviewer asked whether `type` is the right name for it.

The Hub answers metadata without a token for public and gated repositories (`/api/models/<id>`, `/api/datasets/<id>`). It answers 401, not 404, to an anonymous request for a repository that doesn't exist or is private. It returns the canonical id in the body: `gpt2` answers as `openai-community/gpt2`, `meta-llama/llama-3.1-8b` as `meta-llama/Llama-3.1-8B`. Its rate limit is a 429 with a `RateLimit` header (`"api";r=0;t=55`); anonymous requests get 500 API calls per 5 minutes per IP address (huggingface.co/docs/hub/rate-limits, September 2025).

## Decision
1. **Identity.**
   - A model is `pkg:huggingface/<owner>/<name>`, as the spec writes it.
   - A dataset is `pkg:huggingface/<owner>/<name>?type=dataset`. The qualifier's name follows purl-spec #534. If #534 settles on another name, RepoMagpie renames it once: one migration of the ids in existing notes, in the release that follows.
   - Case is kept as the Hub writes it. Without a version, like every id (0017).
   - Any other qualifier is dropped; `type=model` is the default and isn't written.
2. **File names.** A model's is `huggingface--<owner>--<name>.md`. A dataset's is `huggingface-dataset--<owner>--<name>.md`, so a model and a dataset with the same id don't share a file. Two ids that differ only in case get the name-clash error Cargo names get.
3. **The type names** are `huggingface` (a model) and `huggingface-dataset`. They are the values of `note --type`, the MCP `note` tool's `type`, and the app's type field. They are also what the CLI's type column, recall and the app's lists show.
4. **Inputs.**
   - `https://huggingface.co/<owner>/<name>` is a model and `https://huggingface.co/datasets/<owner>/<name>` a dataset, with or without `www.`, also on `hf.co`. Paths below the repository (`/tree/main`, `/blob/main/README.md`) are the repository.
   - A URL with one part (`https://huggingface.co/meta-llama`) is a user or organisation page, and one under the Hub's own pages (`/docs/…`, `/blog/…`) isn't a repository: both are rejected.
   - A bare `owner/name` needs `--type huggingface` or `--type huggingface-dataset`. Without one it is rejected, as before: RepoMagpie never guesses the Hub from a bare name. The help says so.
   - A bare name without an owner (`--type huggingface gpt2`) is taken as written.
5. **The canonical id.** When the Hub answers, the note's id is the id it returns, so `gpt2` becomes `pkg:huggingface/openai-community/gpt2`, and a lowercase URL finds the note made from the Hub's own spelling. When it doesn't answer, the id is the one typed.
6. **Spaces are out.** A Space is an app you open, not something you build on. `https://huggingface.co/spaces/…` is rejected with a message that says so, and so is a `type=space` PURL.
7. **Metadata, on capture and on a note's refresh only** (`repomagpie note` again, the app's Add). Never from the hook, never from the MCP server.
   - One request: `/api/models/<id>` or `/api/datasets/<id>`. A second for the card (`README.md` at the Hub's commit): its first sentence becomes "What it does", as a README's does for a repository. A card that can't be read (a gated model without access) is a warning; the note is saved without it.
   - `name` and `url` from the Hub's id.
   - `license`: the card's licence, as its SPDX identifier when it has one (`apache-2.0` → `Apache-2.0`). A licence the Hub defines without one (`llama3.1`, `openrail`) is written as the Hub writes it. `other` or none is `unknown` ([0020](0020-unknown-license.md)).
   - `topics`: the Hub's plain tags, and a dataset's `task_categories:` values. Tags with any other prefix (`license:`, `region:`, `arxiv:`, `base_model:`) the Hub's deployment flags (`endpoints_compatible`, `text-generation-inference`) and its weight formats (`tf`, `jax`, `rust`, `safetensors`: `rust` means Rust weights, and as a tag it would find gpt2 in a search for Rust) are left out, and so are the card's language codes. Topics become tags as GitHub's do ([0030](0030-github-topics-become-tags.md)).
   - Four new tool-owned fields, for Hugging Face notes only, refreshed with the others:
     - `task`: a model's pipeline task, or a dataset's first task category;
     - `downloads`: the Hub's count for the last 30 days;
     - `likes`;
     - `modified`: the date of the last change, YYYY-MM-DD.
   - `kind` is drafted `other`: the type already says model or dataset, and no kind's question fits. `domains_suggested` always starts with `ai`, unless you confirmed it.
   - `language` and `packages` stay empty.
8. **The token.**
   - `HF_TOKEN`, from the environment only, for gated or private repositories. Public ones need none.
   - The same rules as the GitHub token ([0053](0053-the-github-token-from-the-github-cli.md), rule 3): read once, kept in memory, sent only in the `Authorization` header of requests to `huggingface.co`, never written to disk, a cache, a log, a message, a JSON document or the page. RepoMagpie sends only GET requests.
   - No other source: not `huggingface-cli login`'s token file, not `HUGGING_FACE_HUB_TOKEN`.
9. **Errors**, worded like GitHub's:
   - a 401 without a token: no such repository, or it is private or gated, so set `HF_TOKEN`;
   - a 401 with a token: the token was refused or can't see it;
   - a 403: no access to a gated repository;
   - a 404: no such repository;
   - a 429: the rate limit is used up, until when, and that `HF_TOKEN` raises it;
   - offline and timeout as GitHub's.

   A repository the Hub doesn't have fails the note; any other problem saves it without metadata, with a warning.
10. **The MCP server** takes a Hugging Face URL too, as well as the PURL or `owner/name` with `type`, and saves the note without metadata: resolving the URL needs no network, so [0034](0034-the-mcp-server.md)'s "no network requests" holds. A GitHub URL stays refused there. `repomagpie note <url>` in a terminal fills the metadata in later.
11. **The hook** treats `hf download <id>` and `huggingface-cli download <id>` as installs, with `--repo-type dataset` (or `hf://datasets/<id>`) as a dataset. `--repo-type space` isn't checked. A model you noted to avoid asks first, or is stopped under block mode ([0069](0069-the-teams-avoid-rule-enforced.md)), like a package. Code that loads a model (`from_pretrained("…")`) runs no command, so no hook sees it: the skill asks the agent to recall first.
12. **Recall** matches a Hugging Face note by its type and id, ignoring case, and a URL or PURL query exactly. A bare `owner/name` query finds it as a name-only match, and so does a dataset download of a model's id (or the other way round): name-only matches inform and never ask, as an npm name does for a PyPI note.

## Consequences
- A model and a dataset are separate notes, with separate file names, even with the same id.
- A dataset's id carries the only qualifier in a note id. Tools that read ids as plain PURLs see a valid PURL either way.
- If purl-spec #534 merges with another qualifier name, the rename is one migration (rule 1).
- The four new fields change with every refresh: a note on a popular model changes on each `repomagpie note`.
- The MCP server's Hugging Face notes have no metadata until a terminal or the app refreshes them.
- Not on this branch, and follow-ups in the roadmap: Discover for the Hub, importing Hugging Face likes, reading model ids from a project's code for `suggest`.
